import { headers } from 'next/headers';
import { stripe } from '@/lib/stripe';
import { supabaseAdmin } from '@/lib/supabase';
import type Stripe from 'stripe';

// Route handlers parse JSON by default, which breaks Stripe signature
// verification — must read the raw body (TRD §4.2).
export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature = (await headers()).get('stripe-signature');

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature!, process.env.STRIPE_WEBHOOK_SECRET!);
  } catch (err) {
    console.error('[stripe-webhook] signature verification failed', err);
    return new Response('invalid signature', { status: 400 });
  }

  // Idempotency guard (TRD §4.1) — insert-or-skip on event.id.
  const { data: inserted, error: idemErr } = await supabaseAdmin
    .from('processed_webhook_events')
    .insert({ event_id: event.id })
    .select('event_id')
    .maybeSingle();

  if (idemErr) {
    // Unique violation means we've already processed this event — that's fine.
    const isUniqueViolation = 'code' in idemErr && (idemErr as { code?: string }).code === '23505';
    if (!isUniqueViolation) {
      console.error('[stripe-webhook] idempotency check failed', idemErr);
      return new Response('server error', { status: 500 });
    }
    return new Response('already processed', { status: 200 });
  }
  if (!inserted) return new Response('already processed', { status: 200 });

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        const clerkUserId = session.metadata?.clerk_user_id;
        const customerId = typeof session.customer === 'string' ? session.customer : session.customer?.id;
        const subscriptionId =
          typeof session.subscription === 'string' ? session.subscription : session.subscription?.id;
        if (!clerkUserId || !subscriptionId) break;

        const { data: user } = await supabaseAdmin
          .from('users')
          .select('id')
          .eq('clerk_user_id', clerkUserId)
          .single();
        if (!user) break;

        // Single transaction for the subscription upsert + plan flip (TRD §4.3).
        // Supabase JS has no multi-statement transaction API, so this is
        // expressed as a Postgres function to keep it atomic.
        await supabaseAdmin.rpc('apply_checkout_completed', {
          p_user_id: user.id,
          p_stripe_subscription_id: subscriptionId,
          p_stripe_customer_id: customerId ?? null,
        });
        break;
      }

      case 'invoice.paid': {
        const invoice = event.data.object as Stripe.Invoice;
        const subscriptionId =
          typeof invoice.subscription === 'string' ? invoice.subscription : invoice.subscription?.id;
        if (!subscriptionId) break;
        await supabaseAdmin
          .from('subscriptions')
          .update({ status: 'active', updated_at: new Date().toISOString() })
          .eq('stripe_subscription_id', subscriptionId);
        break;
      }

      case 'customer.subscription.updated': {
        const sub = event.data.object as Stripe.Subscription;
        const status = sub.status; // active | past_due | unpaid | canceled | ...
        await supabaseAdmin
          .from('subscriptions')
          .update({ status, updated_at: new Date().toISOString() })
          .eq('stripe_subscription_id', sub.id);

        const newPlan = status === 'active' ? 'pro' : 'free';
        const { data: subRow } = await supabaseAdmin
          .from('subscriptions')
          .select('user_id')
          .eq('stripe_subscription_id', sub.id)
          .maybeSingle();
        if (subRow) {
          await supabaseAdmin.from('users').update({ plan: newPlan }).eq('id', subRow.user_id);
        }
        break;
      }

      case 'customer.subscription.deleted': {
        const sub = event.data.object as Stripe.Subscription;
        await supabaseAdmin
          .from('subscriptions')
          .update({ status: 'canceled', updated_at: new Date().toISOString() })
          .eq('stripe_subscription_id', sub.id);

        const { data: subRow } = await supabaseAdmin
          .from('subscriptions')
          .select('user_id')
          .eq('stripe_subscription_id', sub.id)
          .maybeSingle();
        if (subRow) {
          await supabaseAdmin.from('users').update({ plan: 'free' }).eq('id', subRow.user_id);
        }
        break;
      }

      default:
        break; // unhandled event types are ignored, not errors
    }
  } catch (err) {
    console.error(`[stripe-webhook] handler failed for ${event.type}`, err);
    return new Response('handler error', { status: 500 });
  }

  return new Response('ok', { status: 200 });
}

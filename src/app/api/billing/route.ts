import { auth, currentUser } from '@clerk/nextjs/server';
import { z } from 'zod';
import { getOrCreateUser, supabaseAdmin } from '@/lib/supabase';
import { stripe } from '@/lib/stripe';
import { checkRateLimit } from '@/lib/rate-limit';

const BodySchema = z.object({
  mode: z.enum(['checkout', 'portal']),
});

export async function POST(req: Request) {
  const { userId } = await auth();
  if (!userId) return new Response('unauthorized', { status: 401 });

  const clerkUser = await currentUser();
  const email = clerkUser?.emailAddresses?.[0]?.emailAddress ?? '';
  const user = await getOrCreateUser(userId, email);

  // A legitimate user rarely opens Checkout/Portal more than a couple times
  // in a row; this bounds runaway client-side retry loops and scripted abuse
  // that would otherwise spam Stripe customer/session creation.
  const allowed = await checkRateLimit(user.id, 'billing', 10, 60);
  if (!allowed) {
    return Response.json({ error: 'rate_limited', message: 'Too many requests — try again shortly.' }, { status: 429 });
  }

  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'invalid_body' }, { status: 400 });

  const appUrl = process.env.NEXT_PUBLIC_APP_URL!;

  if (parsed.data.mode === 'portal') {
    if (!user.stripe_customer_id) {
      return Response.json({ error: 'no_customer' }, { status: 400 });
    }
    const session = await stripe.billingPortal.sessions.create({
      customer: user.stripe_customer_id,
      return_url: `${appUrl}/billing`,
    });
    return Response.json({ url: session.url });
  }

  // mode === 'checkout'
  let customerId = user.stripe_customer_id ?? undefined;
  if (!customerId) {
    const customer = await stripe.customers.create({ email: user.email, metadata: { clerk_user_id: userId } });
    customerId = customer.id;
    await supabaseAdmin.from('users').update({ stripe_customer_id: customerId }).eq('id', user.id);
  }

  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    customer: customerId,
    line_items: [{ price: process.env.STRIPE_PRICE_ID_PRO!, quantity: 1 }],
    success_url: `${appUrl}/dashboard?upgrade=success`,
    cancel_url: `${appUrl}/pricing`,
    metadata: { clerk_user_id: userId },
  });

  return Response.json({ url: session.url });
}

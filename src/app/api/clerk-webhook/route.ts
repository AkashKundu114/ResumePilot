import { Webhook } from 'svix';
import { headers } from 'next/headers';
import { supabaseAdmin } from '@/lib/supabase';

// Minimal shape of what we actually read from a Clerk `user.created` event —
// narrower than pulling in Clerk's full webhook event union just for two
// fields, and it keeps this route honest about what it depends on.
interface ClerkUserCreatedEvent {
  type: string;
  data: {
    id: string;
    email_addresses?: Array<{ email_address: string }>;
  };
}

// Verifies the Svix signature Clerk attaches to every webhook delivery.
// (Not called out explicitly in TRD §7, but the same "never trust an
// unverified webhook" principle applies here as it does to Stripe.)
export async function POST(req: Request) {
  const secret = process.env.CLERK_WEBHOOK_SECRET!;
  const payload = await req.text();
  const headerList = await headers();

  const svixHeaders = {
    'svix-id': headerList.get('svix-id') ?? '',
    'svix-timestamp': headerList.get('svix-timestamp') ?? '',
    'svix-signature': headerList.get('svix-signature') ?? '',
  };

  let event: ClerkUserCreatedEvent;
  try {
    event = new Webhook(secret).verify(payload, svixHeaders) as ClerkUserCreatedEvent;
  } catch (err) {
    console.error('[clerk-webhook] signature verification failed', err);
    return new Response('invalid signature', { status: 400 });
  }

  if (event.type === 'user.created') {
    const { id, email_addresses } = event.data;
    const email = email_addresses?.[0]?.email_address ?? '';

    const { error } = await supabaseAdmin
      .from('users')
      .upsert({ clerk_user_id: id, email }, { onConflict: 'clerk_user_id', ignoreDuplicates: true });

    if (error) {
      console.error('[clerk-webhook] failed to provision user', error);
      return new Response('db error', { status: 500 });
    }
  }

  if (event.type === 'user.updated') {
    const { id, email_addresses } = event.data;
    const email = email_addresses?.[0]?.email_address;
    if (email) {
      const { error } = await supabaseAdmin
        .from('users')
        .update({ email, updated_at: new Date().toISOString() })
        .eq('clerk_user_id', id);

      if (error) {
        console.error('[clerk-webhook] failed to sync updated user', error);
        return new Response('db error', { status: 500 });
      }
    }
  }

  return new Response('ok', { status: 200 });
}

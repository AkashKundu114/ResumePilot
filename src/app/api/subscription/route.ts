import { auth, currentUser } from '@clerk/nextjs/server';
import { getOrCreateUser, supabaseAdmin } from '@/lib/supabase';

export async function GET() {
  const { userId } = await auth();
  if (!userId) return new Response('unauthorized', { status: 401 });

  // Pass the real email, not '' — if the Clerk webhook hasn't landed yet and
  // this fallback path is what actually creates the row (lib/supabase.ts),
  // an empty string here would leave the user's email permanently blank:
  // the webhook's upsert uses ignoreDuplicates, so it will never backfill it.
  const clerkUser = await currentUser();
  const email = clerkUser?.emailAddresses?.[0]?.emailAddress ?? '';
  const user = await getOrCreateUser(userId, email);

  const { data: sub } = await supabaseAdmin
    .from('subscriptions')
    .select('status, updated_at')
    .eq('user_id', user.id)
    .maybeSingle();

  return Response.json({
    plan: user.plan,
    subscription_status: sub?.status ?? null,
  });
}

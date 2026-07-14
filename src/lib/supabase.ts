import 'server-only';
import { createClient } from '@supabase/supabase-js';

// Service-role client. Only ever imported from server code (API routes).
// The client bundle never gets this key — Next.js will fail the build if a
// 'server-only' module is pulled into a client component's dependency graph.
export const supabaseAdmin = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false } }
);

export type Plan = 'free' | 'pro';

export interface UserRow {
  id: string;
  clerk_user_id: string;
  email: string;
  plan: Plan;
  stripe_customer_id: string | null;
  created_at: string;
  updated_at: string;
}

/** Resolve (or lazily create, as a defensive fallback) the internal user row
 *  for a given Clerk user id. Provisioning normally happens via the Clerk
 *  webhook (TRD §7); this fallback only fires if a request somehow arrives
 *  before that webhook has landed. */
export async function getOrCreateUser(clerkUserId: string, email: string): Promise<UserRow> {
  const { data: existing, error: selErr } = await supabaseAdmin
    .from('users')
    .select('*')
    .eq('clerk_user_id', clerkUserId)
    .maybeSingle();

  if (selErr) throw selErr;
  if (existing) return existing as UserRow;

  const { data: created, error: insErr } = await supabaseAdmin
    .from('users')
    .insert({ clerk_user_id: clerkUserId, email })
    .select('*')
    .single();

  if (insErr) throw insErr;
  return created as UserRow;
}

-- Defense-in-depth: every table is currently accessed exclusively through
-- the service-role key from server-side API routes (ARCHITECTURE.md §2),
-- which bypasses Row Level Security entirely — so RLS is NOT what's
-- protecting user data today. Enabling it anyway costs nothing and closes
-- the blast radius if:
--   (a) the service-role key ever leaks, or
--   (b) a future code path (e.g. a Supabase client-side query, an admin
--       tool, a different service) starts talking to Postgres directly
--       using the anon/authenticated key instead of the service role.
--
-- Run this after schema.sql. It has no effect on the app's current behavior.

alter table users enable row level security;
alter table reviews enable row level security;
alter table usage enable row level security;
alter table subscriptions enable row level security;
alter table rate_limits enable row level security;
alter table processed_webhook_events enable row level security;

-- No policies are defined for the anon/authenticated roles, which means:
-- with RLS enabled and zero policies, ALL access via those roles is denied
-- by default. Only the service-role key (which bypasses RLS by design)
-- can read/write. This is intentional — the app has no client-side
-- Supabase queries today, so there is nothing to grant a policy to yet.
--
-- If a client-side Supabase client is ever introduced (e.g. for realtime
-- subscriptions), add narrow, explicit policies then — for example:
--
--   create policy "users can read own reviews"
--     on reviews for select
--     using (user_id = (select id from users where clerk_user_id = auth.jwt() ->> 'sub'));
--
-- Do not add broad policies "just in case" — an unused, overly permissive
-- policy is a worse security posture than no policy at all.

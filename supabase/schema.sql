-- ResumePilot schema — matches TRD.md §2, with one hardening change (see §3 below).

create extension if not exists pgcrypto;

-- users
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  clerk_user_id text unique not null,
  email text not null,
  plan text not null default 'free',              -- denormalized from subscriptions
  stripe_customer_id text,
  created_at timestamp not null default now(),
  updated_at timestamp not null default now()
);

-- reviews
create table if not exists reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  resume_text text not null,
  job_description text not null,
  match_score integer,
  ats_score integer,
  feedback jsonb,
  created_at timestamp not null default now()
);
create index if not exists idx_reviews_user_id on reviews(user_id);
create index if not exists idx_reviews_created_at on reviews(user_id, created_at desc);

-- usage
create table if not exists usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  review_count integer not null default 0,
  date date not null default current_date,
  unique (user_id, date)
);
create index if not exists idx_usage_user_id on usage(user_id);

-- subscriptions
create table if not exists subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  stripe_subscription_id text unique not null,
  status text not null,                            -- active, past_due, unpaid, canceled
  updated_at timestamp not null default now()
);
create index if not exists idx_subscriptions_user_id on subscriptions(user_id);

-- processed_webhook_events (idempotency guard)
create table if not exists processed_webhook_events (
  event_id text primary key,
  processed_at timestamp not null default now()
);

-- ---------------------------------------------------------------------------
-- §3 hardening: TRD's plain upsert can overshoot the free-tier cap by exactly
-- one request under concurrency (documented and accepted there, but easy to
-- close). This function does the increment and the free-tier cap check in one
-- atomic statement, using a row lock, so a request is rejected *before* it
-- writes an over-limit count rather than after.
--
-- Usage from the API route:
--   select * from increment_usage_if_allowed($1, $2);   -- (user_id, is_pro)
--   -- returns: allowed boolean, review_count integer
-- ---------------------------------------------------------------------------
-- Applies checkout.session.completed atomically: upserts the subscriptions
-- row and flips users.plan to 'pro' in a single transaction (TRD §4.3).
create or replace function apply_checkout_completed(
  p_user_id uuid,
  p_stripe_subscription_id text,
  p_stripe_customer_id text
) returns void as $$
begin
  insert into subscriptions (user_id, stripe_subscription_id, status)
  values (p_user_id, p_stripe_subscription_id, 'active')
  on conflict (stripe_subscription_id)
  do update set status = 'active', updated_at = now();

  update users
  set plan = 'pro',
      stripe_customer_id = coalesce(p_stripe_customer_id, stripe_customer_id),
      updated_at = now()
  where id = p_user_id;
end;
$$ language plpgsql;

-- Compensating rollback: called when a Gemini call fails after
-- increment_usage_if_allowed already counted the attempt (see
-- src/app/api/review/route.ts). Never lets the count go below 0.
create or replace function decrement_usage(p_user_id uuid) returns void as $$
begin
  update usage
  set review_count = greatest(review_count - 1, 0)
  where user_id = p_user_id and date = current_date;
end;
$$ language plpgsql;

-- ---------------------------------------------------------------------------
-- Abuse-protection rate limiting, distinct from the free-tier usage cap above.
-- The usage cap is a product decision (3 reviews/day); this guards against
-- bursts against any single account regardless of plan (e.g. scripted
-- resume uploads, or repeated Stripe checkout-session creation). Fixed
-- window rather than sliding — simpler, and precision at the window edge
-- doesn't matter for abuse protection the way it matters for billing.
-- ---------------------------------------------------------------------------
create table if not exists rate_limits (
  user_id uuid not null references users(id) on delete cascade,
  bucket text not null,
  window_start timestamp not null,
  count integer not null default 0,
  primary key (user_id, bucket, window_start)
);

create or replace function check_rate_limit(
  p_user_id uuid,
  p_bucket text,
  p_limit integer,
  p_window_minutes integer default 60
) returns boolean as $$
declare
  v_window_start timestamp;
  v_count integer;
begin
  v_window_start := to_timestamp(
    floor(extract(epoch from now()) / (p_window_minutes * 60)) * (p_window_minutes * 60)
  );

  insert into rate_limits (user_id, bucket, window_start, count)
  values (p_user_id, p_bucket, v_window_start, 1)
  on conflict (user_id, bucket, window_start)
  do update set count = rate_limits.count + 1
  returning count into v_count;

  return v_count <= p_limit;
end;
$$ language plpgsql;

create or replace function increment_usage_if_allowed(
  p_user_id uuid,
  p_is_pro boolean,
  p_daily_limit integer default 3
) returns table(allowed boolean, review_count integer) as $$
declare
  v_count integer;
begin
  -- Lock (or create) today's row first so concurrent callers serialize here.
  insert into usage (user_id, date, review_count)
  values (p_user_id, current_date, 0)
  on conflict (user_id, date) do nothing;

  select u.review_count into v_count
  from usage u
  where u.user_id = p_user_id and u.date = current_date
  for update;

  if p_is_pro or v_count < p_daily_limit then
    update usage set review_count = review_count + 1
    where user_id = p_user_id and date = current_date
    returning usage.review_count into v_count;
    return query select true, v_count;
  else
    return query select false, v_count;
  end if;
end;
$$ language plpgsql;

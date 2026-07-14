# ResumePilot

Upload a resume PDF, paste a job description, get a match score, ATS score, and
actionable feedback. Free/Pro tiers, Stripe billing, Clerk auth, Gemini 2.5 Flash.

Built from `PRD.md` / `TRD.md` / `ARCHITECTURE.md` / `APP_FLOW.md`, with five
deviations from those docs called out below because they closed real gaps.

## Stack

Next.js 15 (App Router) · Tailwind · Clerk · Supabase Postgres · Stripe · Gemini 2.5 Flash · Vercel

## Setup

```bash
npm install
cp .env.example .env.local   # fill in all keys
```

1. **Supabase**: create a project, run `supabase/schema.sql` in the SQL editor.
   Confirm encryption-at-rest is on (default) before storing real resume text.
2. **Clerk**: create an app, add a webhook for `user.created` pointing at
   `<your-domain>/api/clerk-webhook`, copy the signing secret.
3. **Stripe** (test mode): create a `$9/month` recurring Price, copy its ID into
   `STRIPE_PRICE_ID_PRO`. Register a webhook endpoint at
   `<your-domain>/api/stripe/webhook` for `checkout.session.completed`,
   `invoice.paid`, `customer.subscription.updated`, `customer.subscription.deleted`.
   For local dev: `stripe listen --forward-to localhost:3000/api/stripe/webhook`.
4. **Gemini**: get a free-tier API key from Google AI Studio.

```bash
npm run dev
```

## Deviations from the planning docs (and why)

1. **Usage cap enforced inside a single atomic Postgres function**
   (`increment_usage_if_allowed` in `supabase/schema.sql`) instead of the plain
   upsert-then-check in TRD §3. The TRD's version accepts an off-by-one
   overshoot under concurrency; this version takes a row lock and rejects the
   request before writing an over-limit count, closing that gap for free.

2. **Gemini failure after usage-increment is rolled back explicitly**
   (`decrement_usage`), rather than TRD §5.3's "increment only after success."
   That ordering isn't compatible with the atomic check-and-increment above —
   you can't check-and-increment atomically *and* wait for a multi-second
   Gemini call to know whether to increment. Trade-off: a narrow window where
   two failed-then-retried requests could still race past the cap by one; same
   order of risk TRD already accepted, just relocated.

3. **`/api/report/[reviewId]` checks review ownership, not just plan.**
   TRD §8 only specifies "Pro only." Without an ownership check, any Pro user
   could download another user's report by guessing a UUID. Returns 404 (not
   403) on mismatch to avoid confirming the ID exists.

4. **Clerk webhook signature is verified with `svix`**, matching the same
   "never trust an unverified webhook" principle TRD applies to Stripe but
   doesn't spell out for Clerk.

5. **PDF report generation uses `pdf-lib`** (pure JS, no native bindings) —
   consistent with the serverless-compatibility constraint TRD §6 already
   states for the *parsing* library, extended to the report *generation* path.

## What's built vs. stubbed

**Fully implemented:** all 8 API routes, DB schema + the hardened usage
function, Stripe webhook with idempotency + all 4 events, Clerk webhook,
PDF upload/parse, Gemini structured-output call with retry + timeout,
free/Pro response gating, PDF report generation, all 8 pages from the page map.

## Second pass: hardening, polish, and a working toolchain

The build above was solid — closed several real gaps the planning docs left
open (see "Deviations" below). This pass found and fixed what was still
broken or missing, verified with an actual `npm install && npm run lint &&
npm run typecheck && npm run test && npm run build`, not just a read-through.

**Bugs that would have broken the app or its tooling, found by actually running it:**
- `npm install` failed outright — `@clerk/nextjs@^6.9.0`'s peer range requires
  Next `^15.2.3` / React `~19.2.3`, but the repo pinned Next `15.1.0` and React
  `19.0.0`. Bumped both.
- `npm run lint` failed immediately — ESLint 9 is flat-config-only and the repo
  had no `eslint.config.js`. Added one (`eslint.config.mjs`) via
  `@eslint/eslintrc`'s compat layer, then fixed everything it found: several
  `any` types replaced with real types (`Stripe.Event` error narrowing, a
  minimal Clerk webhook event type, the Gemini `ResponseSchema` type instead
  of a cast), two unescaped-apostrophe JSX errors, an unused prop.
- `tsc --noEmit` failed on two real bugs: `stripe.ts` pinned an `apiVersion`
  string the installed `stripe@17.7.0` types no longer accept (would have
  broken any fresh `npm install`), and `review/route.ts` called `.catch()` on
  a Supabase `PostgrestFilterBuilder`, which isn't a real Promise and has no
  `.catch()` — this would have thrown `TypeError: ... .catch is not a
  function` at runtime the first time a Gemini call failed and the usage
  rollback path actually ran.
- `getOrCreateUser(userId, '')` was called with an empty string in `/api/history`,
  `/api/subscription`, `/api/report/[reviewId]`, and the server-rendered
  history page. If that fallback path ever fires before the Clerk webhook
  lands (its whole reason to exist), it would have created the user row with
  a permanently blank email — the webhook's upsert uses `ignoreDuplicates`,
  so it never backfills it. Now resolves the real email via `currentUser()`
  first, same as `/api/review` and `/api/billing` already did.
- "Run another review" reset the form but not `uploadError`/`genericError` —
  a stale error from a previous attempt could linger on screen after a
  successful run.

**Gaps the original README explicitly flagged as follow-ups, now closed:**
- Rate limiting on `/api/upload-resume` (20/hour) and `/api/billing` (10/hour),
  separate from the daily review cap — see `check_rate_limit` in schema.sql
  and `src/lib/rate-limit.ts`. Fails open on infra errors by design.
- Automated tests — `src/lib/schemas.test.ts` covers `toPlanView` (the
  function responsible for not leaking `ats_score` to free users) and
  `ReviewResultSchema` validation, run via `npm run test` (Vitest).
- CI — `.github/workflows/ci.yml` runs lint, typecheck, test, and build on
  every PR.

**Defense-in-depth, not required for current behavior but cheap to add:**
- `supabase/rls.sql` — enables Row Level Security on every table with no
  policies, so if the service-role key ever leaks or a client-side Supabase
  call is ever introduced, the default is deny, not the current implicit
  "whatever the service role can reach."

**Visual/product polish ("iconic" pass):**
- The signature visual element is now a `ScoreRing` (`src/components/ui/score-ring.tsx`)
  — an animated radial gauge standing in for the flat score text, reused on the
  landing hero, dashboard results, favicon, and OG image. Chosen because it's
  literally what the product does (scans a resume, returns a reading), not a
  generic dashboard-template accent.
- `JetBrains Mono` was referenced by name in `globals.css` but never actually
  loaded anywhere, so `.mono-score` was silently falling back to the browser
  default the whole time. Now loaded properly via `next/font/google`, alongside
  Inter for body text.
- Added `error.tsx`, `not-found.tsx`, `robots.ts`, `sitemap.ts`, `icon.tsx`,
  and `opengraph-image.tsx` — none existed, so an unhandled error or a shared
  link fell back entirely to Next.js/browser defaults.
- Extracted `Button`/`LinkButton` (`src/components/ui/button.tsx`) and
  consolidated the duplicated inline `ReviewView` type into `src/types/index.ts`
  — `src/components/` and `src/types/` existed as empty directories in the
  original zip.
- Removed an unused `brand` blue color palette left over in `tailwind.config.ts`
  that nothing in the actual (teal/amber) design ever referenced.
- Small accessibility pass: visible focus rings on interactive elements,
  `role="alert"` on error text, `aria-live` on the upload-in-progress state,
  `prefers-reduced-motion` respected (global transition kill-switch in
  `globals.css`, and the `ScoreRing` skips its easing animation and jumps
  straight to the final value).

## Project layout

```
src/
  app/
    page.tsx                 landing
    pricing/                 pricing
    sign-in/, sign-up/       Clerk-hosted auth
    dashboard/               upload -> JD -> analyze -> score (client component)
    history/                 Pro-gated review list
    billing/                 plan status + Stripe Portal
    settings/                account info + sign out
    api/                     all 8 route handlers
    error.tsx, not-found.tsx route-level error/404 states
    icon.tsx, opengraph-image.tsx  dynamic favicon + social card (score-ring motif)
    robots.ts, sitemap.ts    SEO file conventions
  components/ui/
    button.tsx                shared Button/LinkButton
    score-ring.tsx             signature radial score gauge
  lib/
    supabase.ts               service-role client, getOrCreateUser
    gemini.ts                 structured-output call, timeout + retry
    stripe.ts                 Stripe client
    schemas.ts                 Zod schema shared by Gemini call + response validation
    rate-limit.ts              abuse-protection rate limiter
    utils.ts                   cn() classname helper
  types/index.ts               shared ReviewView/Plan/SubscriptionInfo types
  middleware.ts                Clerk route protection
supabase/
  schema.sql                   tables + usage/rate-limit hardening functions
  rls.sql                      defense-in-depth RLS policies (see file for why)
.github/workflows/ci.yml       lint + typecheck + test + build on every PR
```

# ResumePilot — Architecture

**Companion to:** PRD.md, TRD.md, APP_FLOW.md

---

## 1. System Overview

```
                         ┌─────────────────────┐
                         │      Vercel Edge     │
                         │   Next.js 15 (App    │
                         │   Router) — Frontend │
                         │   + API Routes        │
                         └──────────┬───────────┘
                                    │
        ┌───────────────┬──────────┼───────────────┬───────────────┐
        │               │          │               │               │
        ▼               ▼          ▼               ▼               ▼
   ┌─────────┐    ┌───────────┐ ┌─────────┐  ┌───────────┐  ┌────────────┐
   │  Clerk  │    │  Supabase │ │ Gemini  │  │  Stripe   │  │ PDF Parser │
   │  (Auth) │    │ PostgreSQL│ │2.5 Flash│  │ Checkout/ │  │ (in-route, │
   │         │    │           │ │(AI calls│  │ Webhooks  │  │  serverless│
   └────┬────┘    └───────────┘ └─────────┘  └─────┬─────┘  │  compatible)│
        │                                            │        └────────────┘
        │ user.created webhook                       │ checkout.session.completed
        ▼                                             invoice.paid
   ┌─────────────────┐                                customer.subscription.*
   │ /api/clerk-      │                              ▼
   │ webhook          │                        ┌──────────────────┐
   │ (provision user) │                        │ /api/stripe/      │
   └─────────────────┘                        │ webhook            │
                                                │ (idempotent,      │
                                                │  signature-verified)│
                                                └──────────────────┘
```

## 2. Component Responsibilities

### Frontend (Next.js 15 App Router + Tailwind + shadcn/ui)
- Renders landing, pricing, dashboard, history, billing, settings pages.
- Handles file upload UI, JD paste form, score/feedback display.
- Never makes plan-gating decisions itself — it renders based on what the API returns (e.g., if `/api/review` strips `ats_score` for free users, the frontend simply doesn't have it to show, rather than hiding a field it received).

### API Routes (Next.js Route Handlers, same deploy as frontend)
- `/api/upload-resume` — server-side PDF text extraction.
- `/api/review` — orchestrates usage-check → Gemini call → persistence.
- `/api/history` — paginated review fetch, Pro-gated at the route level.
- `/api/subscription` — read-only plan/status lookup.
- `/api/billing` — creates Stripe Checkout/Portal sessions.
- `/api/stripe/webhook` — Stripe event ingestion, idempotent.
- `/api/report/[reviewId]` — Pro-only PDF report generation.
- `/api/clerk-webhook` — provisions a `users` row on `user.created`.

### Supabase PostgreSQL
- System of record for users, reviews, usage counters, subscriptions, and processed webhook event IDs.
- All writes happen from server-side API routes using the Supabase service role key — the client never talks to Supabase directly, keeping row-level security simple (or unnecessary) since all access is mediated by the API layer.

### Clerk
- Owns authentication/session state.
- Fires `user.created` webhook to provision the corresponding internal `users` row, decoupling identity from application data.

### Stripe
- Owns billing state (subscriptions, invoices, payment methods).
- `subscriptions.status` in our DB is a cache of Stripe's state, updated only via verified webhook events — never written optimistically from the client after a Checkout redirect (the webhook is the only source of truth, since a client-side "success" redirect can fire before the webhook lands, or not at all if the user closes the tab).

### Gemini 2.5 Flash
- Stateless per-request AI call. No conversation history retained between reviews (each review is a fresh prompt with just the given resume + JD).
- Structured JSON output enforced via response schema, not prompt text alone.

## 3. Data Flow: A Single Review

1. User uploads PDF client-side → `POST /api/upload-resume` → server extracts text, returns `resume_text` to client (not yet persisted).
2. User pastes JD, clicks "Analyze."
3. `POST /api/review` with `{ resume_text, job_description }`:
   a. Resolve `user_id` from Clerk session (server-side only).
   b. Atomic usage upsert (§3 of TRD) — reject with upgrade prompt if free-tier limit exceeded, before calling Gemini.
   c. Call Gemini with structured-output schema.
   d. On success, insert into `reviews`, strip `ats_score`/extra detail if `plan === 'free'`, return response to client.
   e. On failure, return error state; usage counter is not incremented for failed attempts (see TRD §5.3).
4. Client renders score + feedback from the API response directly (no independent plan logic client-side).

## 4. Data Flow: Subscription Upgrade

1. User clicks "Upgrade" on Pricing or the free-limit modal → `POST /api/billing` → creates a Stripe Checkout session → redirect to Stripe-hosted checkout.
2. User completes payment with test card `4242 4242 4242 4242`.
3. Stripe fires `checkout.session.completed` → `/api/stripe/webhook`:
   - Verify signature on raw body.
   - Check `processed_webhook_events` for idempotency.
   - In a single transaction: upsert `subscriptions` row, set `users.plan = 'pro'`.
4. Stripe redirects user back to the app (success URL). The app does **not** unlock Pro based on this redirect — it re-fetches `/api/subscription`, which reads the now-updated `users.plan` from the DB. This avoids a race where the redirect happens before the webhook has been processed (handled by polling/refetching on the success page, or optimistic UI with a "finalizing your upgrade" state if the webhook hasn't landed yet).

## 5. Deployment Topology

- Single Vercel project serves both frontend and API routes (Next.js monolith — no separate backend service for v1).
- Supabase is a separate managed Postgres instance, connected via connection string / service role key stored in Vercel environment variables.
- Stripe webhook endpoint URL is registered in the Stripe Dashboard pointing at the deployed `/api/stripe/webhook` URL; local development uses the Stripe CLI (`stripe listen --forward-to`) for webhook testing.

## 6. Environment Variables (non-exhaustive, for reference)

```
CLERK_SECRET_KEY
CLERK_PUBLISHABLE_KEY
CLERK_WEBHOOK_SECRET
SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY
STRIPE_SECRET_KEY
STRIPE_WEBHOOK_SECRET
STRIPE_PRICE_ID_PRO
GEMINI_API_KEY
```

All secrets live server-side only (Vercel environment variables), never exposed via `NEXT_PUBLIC_*` prefixes except Clerk's publishable key, which is designed to be public.

## 7. Why This Architecture (tradeoffs)

- **Monolith over microservices:** at this scale, a single Next.js deploy is simpler to build, debug, and demo. Splitting AI calls or PDF parsing into separate services would add operational overhead with no benefit until there's real scale/traffic to justify it.
- **DB as source of truth for plan, Stripe as source of truth for billing state:** avoids the frontend ever needing to talk to Stripe directly or trust client-side payment confirmation.
- **Denormalized `users.plan`:** trades a small amount of data-consistency risk (mitigated by transactional webhook updates) for simpler, faster read-path plan checks on every review request.

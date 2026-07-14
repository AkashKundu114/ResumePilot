# ResumePilot — Implementation Plan

**Companion to:** PRD.md, TRD.md, ARCHITECTURE.md, APP_FLOW.md

---

## Phase 0 — Project Setup
- [ ] Init Next.js 15 (App Router) + Tailwind + shadcn/ui.
- [ ] Set up Supabase project, run schema migration (TRD §2), confirm encryption at rest is enabled.
- [ ] Set up Clerk project, configure sign-in/sign-up pages, add `user.created` webhook endpoint.
- [ ] Set up Stripe account (test mode), create Pro product/price, note `STRIPE_PRICE_ID_PRO`.
- [ ] Configure all env vars (ARCHITECTURE §6) in Vercel + local `.env.local`.
- [ ] Deploy skeleton to Vercel to confirm the pipeline works end-to-end early.

## Phase 1 — Auth & User Provisioning
- [ ] Wire up Clerk sign-up/login pages.
- [ ] `/api/clerk-webhook` — verify Clerk webhook signature, insert `users` row on `user.created`.
- [ ] Confirm a fresh sign-up produces exactly one `users` row (test for duplicate-webhook-delivery safety too — make the insert idempotent on `clerk_user_id`).

## Phase 2 — Resume Upload & Parsing
- [ ] Build upload UI (drag-drop + file picker, client-side size/type pre-check).
- [ ] `/api/upload-resume` — server-side MIME/size validation, PDF text extraction (choose a serverless-compatible parser, verify on a Vercel preview deploy, not just locally).
- [ ] Handle empty-extraction failure case (scanned-image PDFs) with a clear user-facing error.

## Phase 3 — Core Review Flow
- [ ] JD paste form with minimum-length validation.
- [ ] `usage` table atomic upsert logic (TRD §3) — write a quick concurrent-request test to confirm the race condition is actually closed.
- [ ] Gemini integration with structured-output schema (TRD §5.1) — confirm JSON parses reliably across a batch of test resumes/JDs, not just one happy-path sample.
- [ ] `/api/review` — full orchestration: usage check → Gemini call → persist → plan-based response shaping (strip `ats_score`/detail for free).
- [ ] Score + feedback UI matching the dashboard mockup (match score, strengths, missing skills, suggestions).
- [ ] Free-limit upgrade modal (APP_FLOW §3), preserving form input on block.

## Phase 4 — Stripe Billing
- [ ] `/api/billing` — Checkout session creation (subscribe) and Billing Portal session creation (manage/cancel).
- [ ] `/api/stripe/webhook` — raw body handling, signature verification, `processed_webhook_events` idempotency guard.
- [ ] Handle `checkout.session.completed`, `invoice.paid`, `customer.subscription.updated` (including `past_due`/`unpaid` downgrade path), `customer.subscription.deleted`.
- [ ] Local testing via `stripe listen --forward-to localhost:3000/api/stripe/webhook`.
- [ ] Success-page polling for `/api/subscription` to avoid trusting the Checkout redirect alone (APP_FLOW §4).

## Phase 5 — Pro Features
- [ ] ATS score panel (Pro-only UI, gated on API response shape, not a client-side plan flag alone).
- [ ] `/api/report/[reviewId]` — PDF report generation for a given review (Pro-only, server-side plan check).
- [ ] Review history page — free (locked/blurred list) vs. Pro (full, filterable) states.
- [ ] Billing page — current plan, renewal date, "Manage Billing" → Portal redirect.

## Phase 6 — Polish & Demo Readiness
- [ ] Landing + Pricing page copy/design pass.
- [ ] Empty states, loading states, and error states audited across all pages (especially the Gemini-timeout and PDF-parse-failure paths).
- [ ] Full run-through of the demo script (APP_FLOW §9) end-to-end on a deployed preview, including the Stripe test card flow.
- [ ] Security checklist review (TRD §9) before considering v1 "done."

## Suggested Sequencing Rationale

Auth and provisioning first (Phase 1) because every other feature depends on a `users` row existing. Upload/parsing (Phase 2) and core review (Phase 3) next, since that's the product's actual value — get to a working free-tier loop before touching billing at all. Billing (Phase 4) only after the free flow is solid, since Stripe testing is easier to reason about once you're not simultaneously debugging the AI pipeline. Pro features (Phase 5) layer on top of an already-working plan-check pattern established in Phase 3/4. Polish (Phase 6) last, once the demo script has real functionality to walk through.

## Deferred to v2 (explicitly out of scope for this build)

- Annual billing / discount tiers.
- Team/recruiter accounts.
- Non-English resume support.
- In-app resume rewriting/export.
- Notification preferences in Settings.
- ATS score sub-breakdowns (formatting vs. keyword gaps).

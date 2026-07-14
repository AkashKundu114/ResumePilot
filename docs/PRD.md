# ResumePilot — Product Requirements Document (PRD)

**Version:** 1.0
**Status:** Draft for build
**Owner:** Akash

---

## 1. Summary

ResumePilot lets a job seeker upload a resume PDF and paste a target job description, then returns an AI-generated match score, ATS compatibility score, and actionable feedback (missing skills, strengths, improvement suggestions). The product monetizes via a free/Pro tier split, with Pro unlocking unlimited reviews, deeper ATS analysis, downloadable reports, and review history.

**Tagline:** "Optimize your resume for any job in minutes."

## 2. Problem Statement

Job seekers tailor resumes to job descriptions manually, with no objective signal on how well their resume matches a posting or whether it will survive an Applicant Tracking System (ATS) keyword filter. Existing tools are either generic resume builders (no JD-matching) or expensive career-coaching services. ResumePilot targets the gap: fast, cheap, JD-specific feedback.

## 3. Target Users

- Active job seekers applying to multiple roles per week who want to tailor each application quickly.
- Career changers unsure which of their existing skills read as relevant to a new domain.
- Users applying to roles at companies known to use ATS filtering (most mid-to-large companies).

## 4. Goals / Non-Goals

**Goals (v1):**
- Deliver a working upload → analyze → score → feedback loop in under 30 seconds per review.
- Convert free users to Pro via a clear, well-timed upgrade prompt at the usage limit.
- Ship a demoable, portfolio-quality product with clean Stripe billing and auth.

**Non-goals (v1):**
- Resume *building* or editing (no in-app resume rewriting/export of a new resume).
- Multi-resume comparison against multiple JDs in one pass.
- Team/recruiter-facing features (bulk screening, applicant tracking).
- Non-English resume support.

## 5. Core User Flow

```
Landing Page → Sign Up / Login → Dashboard → Upload Resume PDF
→ Paste Job Description → AI Analysis → Score + Suggestions → Save Review History
```

## 6. Features by Plan

### Free Plan
- 3 reviews per day (resets daily, server-side enforced — see TRD for race-condition-safe counting).
- Match score (0–100).
- Top 5 missing skills.
- Basic feedback (strengths + improvement bullets, no ATS sub-score).
- Reviews are stored server-side but **Review History page is Pro-gated**. This is a deliberate upsell lever: free users can see "You have 12 past reviews — upgrade to view them" rather than reviews vanishing, which is a stronger conversion nudge than simply not saving them.

### Pro Plan — $9/month
- Unlimited reviews.
- ATS compatibility score (separate sub-score from match score).
- Detailed suggestions (expanded improvement section, not just bullets).
- Downloadable PDF report per review.
- Full review history with search/filter.

## 7. Key Product Decisions (resolved during planning)

| Decision point | Resolution |
|---|---|
| What happens on the 4th free review of the day? | Request is blocked server-side *before* calling Gemini (to avoid wasted API cost). UI shows an upgrade modal inline, not a generic error toast. The user's JD/resume text they had pasted is preserved in the form so they don't lose input if they upgrade mid-session. |
| Are free-tier reviews saved? | Yes, saved to `reviews` table regardless of plan. History *page* is Pro-gated, not the data itself. |
| Where is plan status the source of truth? | `subscriptions.status` from Stripe is canonical; `users.plan` is a denormalized read-optimization updated transactionally by the webhook handler (see TRD §4). |
| What happens on failed payment (not cancellation)? | `customer.subscription.updated` with status `past_due`/`unpaid` downgrades access, not just `customer.subscription.deleted`. Dunning emails are out of scope for v1 (Stripe's default retry emails are sufficient). |

## 8. Success Metrics (for demo / portfolio framing, not real traffic)

- End-to-end flow completes without manual intervention: signup → free review → hit limit → Stripe test upgrade → unlocked Pro feature → billing page → history page.
- Webhook correctly reflects subscription state changes within one request cycle (no polling needed).
- No plan-check logic is client-trust-only; every gated action is enforced server-side.

## 9. Out of Scope / Deferred

- Team accounts, seats, or org billing.
- Non-Stripe payment methods.
- Resume parsing accuracy tuning beyond what Gemini returns out of the box.
- Localization / multi-language resumes.
- Mobile app (web-responsive only).

## 10. Risks

| Risk | Mitigation |
|---|---|
| Gemini free-tier rate limits block real usage | Documented in TRD; plan migration path to paid tier before public launch. |
| Users upload malicious/huge PDFs | File size cap + MIME validation at upload (TRD §6). |
| Stripe webhook race conditions / duplicate events | Idempotent handler keyed on `event.id` (TRD §4). |
| Free-tier usage counter race condition under concurrent requests | Atomic upsert with unique constraint, not read-then-write (TRD §3). |

## 11. Open Questions for Future Versions

- Should Pro support annual billing at a discount?
- Should there be a "Team" tier for career coaches reviewing multiple clients' resumes?
- Should ATS score break down *why* (e.g., formatting issues vs. keyword gaps) in v2?

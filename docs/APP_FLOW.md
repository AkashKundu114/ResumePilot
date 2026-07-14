# ResumePilot — App Flow

**Companion to:** PRD.md, TRD.md, ARCHITECTURE.md

---

## 1. Page Map

```
/
├── Landing page
├── Pricing
├── Login / Sign up (Clerk-hosted or embedded components)
├── Dashboard
├── Review history        (Pro-gated)
├── Billing
└── Settings
```

## 2. Primary Flow: First-Time User → First Review

1. **Landing page** — value prop, CTA to sign up.
2. **Sign up** (Clerk) — on success, Clerk fires `user.created` webhook → `users` row provisioned server-side (see ARCHITECTURE §2).
3. **Dashboard** — empty state prompts upload.
4. **Upload Resume PDF**
   - Client-side: file picker, drag-drop, size/type pre-check (fast feedback before hitting the server).
   - `POST /api/upload-resume` → server validates MIME/size again (never trust client-side checks alone) → extracts text → returns `resume_text` to populate the form.
   - Failure state: "We couldn't read text from this PDF — try a different file" if extraction yields empty/garbage text.
5. **Paste Job Description** — plain textarea, client-side minimum-length validation (avoid submitting empty/too-short JD which produces low-quality Gemini output).
6. **Click "Analyze"** → `POST /api/review`:
   - Loading state shown (Gemini call typically a few seconds).
   - Server: usage check → Gemini call → persist → respond.
7. **Score + Suggestions rendered:**
   ```
   Match Score: 82%
   Strengths: ✓ Python ✓ FastAPI ✓ Docker
   Missing Skills: ✗ Kubernetes ✗ Redis
   Suggestions: • Add measurable impact • Improve ATS keywords
   ```
   - Free users see this exact view (no ATS sub-score, top-5 missing skills capped, basic suggestions).
   - Pro users additionally see an ATS Compatibility Score panel and expanded suggestions, plus a "Download PDF Report" button.
8. **Review saved automatically** to `reviews` table (both plans) — no separate "save" action required.

## 3. Free-Limit Flow

1. User has run 3 reviews today (tracked via `usage` table, TRD §3).
2. On the 4th attempt, `POST /api/review` returns a 403 with an "upgrade required" payload **before** any Gemini call is made.
3. Dashboard shows an **inline upgrade modal** (not a generic error toast):
   - "You've used your 3 free reviews today. Upgrade to Pro for unlimited reviews."
   - The resume/JD text the user had entered remains in the form (not cleared), so if they upgrade and return, they can immediately re-submit without re-pasting.
4. Modal CTA → Pricing page or directly triggers Checkout (`POST /api/billing`) depending on design preference; recommend direct Checkout trigger from the modal to minimize drop-off.

## 4. Upgrade Flow (Stripe)

```
Pricing page → Choose Pro → Stripe Checkout (test card 4242 4242 4242 4242)
→ checkout.session.completed fires → Webhook processes → DB updated
→ User redirected to success page → App re-fetches /api/subscription
→ Pro features unlock
```

- **Success page behavior:** on redirect back from Stripe, the app calls `/api/subscription` to check current plan. If the webhook hasn't landed yet (rare but possible race), show a brief "Finalizing your upgrade..." state and poll every 1–2s for a few seconds before falling back to "This is taking longer than expected — refresh in a moment."
- This avoids trusting the Checkout redirect itself as proof of payment (only the webhook is authoritative — see ARCHITECTURE §4).

## 5. Downgrade / Cancellation Flow

1. User cancels via Stripe Billing Portal (`/api/billing` can also generate a Portal session, not just Checkout).
2. Stripe fires `customer.subscription.deleted` (immediate cancellation) or `customer.subscription.updated` with a `cancel_at_period_end` flag (cancels at period end — access continues until then).
3. Webhook updates `subscriptions.status` and `users.plan` accordingly.
4. On next page load, Pro features gracefully hide (no jarring mid-session lockout unless the cancellation is immediate) — history remains visible as "read-only, upgrade to add more" rather than disappearing entirely.

## 6. Review History Flow (Pro)

1. Free user visits `/history` → sees list of past reviews with scores blurred/locked and an upgrade prompt overlay (reinforces the "we saved your data" upsell from PRD §6).
2. Pro user visits `/history` → full list, sortable/filterable by date or score, click-through to any past review's full detail, with a re-download option for the PDF report.

## 7. Billing Page Flow

1. Shows current plan, renewal date (if Pro), and a "Manage Billing" button.
2. "Manage Billing" → `POST /api/billing` (Portal mode) → redirect to Stripe-hosted Billing Portal for payment method updates, invoice history, and self-serve cancellation.

## 8. Settings Page

- Basic account info (email, from Clerk).
- Sign-out.
- (v1 scope is intentionally minimal — no notification preferences or advanced settings.)

## 9. Demo Script Mapping (for video walkthrough)

| Script step | Flow section |
|---|---|
| 1. Open landing page | §1 |
| 2. Sign up | §2 step 2 |
| 3. Upload resume | §2 step 4 |
| 4. Paste job description | §2 step 5 |
| 5. Generate review | §2 steps 6–8 |
| 6. Hit free limit | §3 |
| 7. Upgrade with Stripe test card | §4 |
| 8. Show unlocked features | §2 step 7 (Pro view) |
| 9. Open billing page | §7 |
| 10. Show review history | §6 (Pro view) |

import 'server-only';
import Stripe from 'stripe';

// Pinned explicitly rather than left to default so a future Stripe SDK
// upgrade can't silently change request/response shapes. If bumping the
// stripe package version ever changes what literal this needs to be,
// `tsc --noEmit` will fail loudly here — that's intentional, not a bug to
// suppress with `as any`.
export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2025-02-24.acacia',
});

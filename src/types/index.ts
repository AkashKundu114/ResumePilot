export type Plan = 'free' | 'pro';

export type SubscriptionStatus = 'active' | 'past_due' | 'unpaid' | 'canceled' | null;

/** Shape returned by POST /api/review. `ats_score` is present only for Pro
 *  plans — src/lib/schemas.ts#toPlanView strips it server-side for free
 *  users, so its absence here is meaningful, not accidental. */
export interface ReviewView {
  review_id: string;
  created_at: string;
  match_score: number;
  ats_score?: number;
  strengths: string[];
  missing_skills: string[];
  improvements: string[];
}

export interface ReviewSummary {
  id: string;
  match_score: number;
  ats_score: number | null;
  created_at: string;
}

export interface SubscriptionInfo {
  plan: Plan;
  subscription_status: SubscriptionStatus;
}

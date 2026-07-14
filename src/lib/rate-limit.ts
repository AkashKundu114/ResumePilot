import 'server-only';
import { supabaseAdmin } from './supabase';

/**
 * Fixed-window rate limit, separate from the free-tier daily usage cap.
 * The usage cap is a product decision (3/day); this is abuse protection
 * (e.g. someone scripting hundreds of uploads or checkout-session creations
 * against a single account in a burst). Different concerns, different knobs.
 *
 * Fails OPEN on infra errors — a rate limiter that fails closed turns a
 * transient DB hiccup into a full outage, which is a worse failure mode than
 * occasionally missing a burst of abuse.
 */
export async function checkRateLimit(
  userId: string,
  bucket: string,
  limit: number,
  windowMinutes = 60
): Promise<boolean> {
  const { data, error } = await supabaseAdmin.rpc('check_rate_limit', {
    p_user_id: userId,
    p_bucket: bucket,
    p_limit: limit,
    p_window_minutes: windowMinutes,
  });

  if (error) {
    console.error(`[rate-limit] check failed for bucket "${bucket}", failing open`, error);
    return true;
  }

  return Boolean(data);
}

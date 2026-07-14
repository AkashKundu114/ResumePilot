import { auth, currentUser } from '@clerk/nextjs/server';
import { z } from 'zod';
import { getOrCreateUser, supabaseAdmin } from '@/lib/supabase';
import { reviewResume } from '@/lib/gemini';
import { toPlanView } from '@/lib/schemas';
import { checkRateLimit } from '@/lib/rate-limit';

const MAX_FIELD_LENGTH = 20_000;

const BodySchema = z.object({
  resume_text: z.string().min(40, 'resume_text too short').max(MAX_FIELD_LENGTH, 'resume_text too long'),
  job_description: z
    .string()
    .min(40, 'job_description too short')
    .max(MAX_FIELD_LENGTH, 'job_description too long'),
});

const FREE_DAILY_LIMIT = 3;

export async function POST(req: Request) {
  const { userId } = await auth();
  if (!userId) return new Response('unauthorized', { status: 401 });

  const clerkUser = await currentUser();
  const email = clerkUser?.emailAddresses?.[0]?.emailAddress ?? '';
  const user = await getOrCreateUser(userId, email);

  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json(
      {
        error: 'invalid_body',
        message: 'Resume and job description must each be between 40 and 20,000 characters.',
        details: parsed.error.flatten(),
      },
      { status: 400 }
    );
  }
  const { resume_text, job_description } = parsed.data;

  const isPro = user.plan === 'pro';

  const withinRate = await checkRateLimit(user.id, 'review', 15, 60);
  if (!withinRate) {
    return Response.json(
      { error: 'rate_limited', message: 'Too many review requests — try again in a few minutes.' },
      { status: 429 }
    );
  }

  // Atomic increment-and-check (see supabase/schema.sql: increment_usage_if_allowed).
  // This happens BEFORE any Gemini call, and the request is rejected without
  // ever incrementing over the cap — closes the off-by-one race the plain
  // upsert-then-check pattern in TRD §3 leaves open.
  const { data: usageRows, error: usageErr } = await supabaseAdmin.rpc(
    'increment_usage_if_allowed',
    { p_user_id: user.id, p_is_pro: isPro, p_daily_limit: FREE_DAILY_LIMIT }
  );

  if (usageErr) {
    console.error('[review] usage check failed', usageErr);
    return Response.json({ error: 'server_error' }, { status: 500 });
  }

  const usageResult = usageRows?.[0];
  if (!usageResult?.allowed) {
    return Response.json(
      {
        error: 'upgrade_required',
        message: "You've used your 3 free reviews today. Upgrade to Pro for unlimited reviews.",
      },
      { status: 403 }
    );
  }

  let result;
  try {
    result = await reviewResume(resume_text, job_description);
  } catch (err) {
    // Compensate: the usage row was already incremented above. Since we
    // increment BEFORE the Gemini call (required for the atomicity guarantee),
    // a failed call here must be rolled back explicitly rather than silently
    // accepted as in TRD §5.3's simpler "increment after success" approach —
    // that ordering isn't compatible with a single atomic check-and-increment.
    //
    // Note: supabaseAdmin.rpc(...) returns a PostgrestFilterBuilder, which is
    // thenable but not a real Promise — it has no .catch() method. Chaining
    // .catch() here type-checked as `any` originally but would have thrown
    // "rollback.catch is not a function" at runtime on the very first failed
    // Gemini call, right when the rollback path is supposed to run.
    try {
      const { error: rollbackErr } = await supabaseAdmin.rpc('decrement_usage', { p_user_id: user.id });
      if (rollbackErr) console.error('[review] usage rollback failed', rollbackErr);
    } catch (rollbackErr) {
      console.error('[review] usage rollback threw', rollbackErr);
    }
    console.error('[review] gemini call failed after retry', err);
    return Response.json(
      { error: 'ai_unavailable', message: 'Something went wrong generating your review. Please try again.' },
      { status: 502 }
    );
  }

  const { error: insertErr, data: saved } = await supabaseAdmin
    .from('reviews')
    .insert({
      user_id: user.id,
      resume_text,
      job_description,
      match_score: result.match_score,
      ats_score: result.ats_score,
      feedback: { strengths: result.strengths, missing_skills: result.missing_skills, improvements: result.improvements },
    })
    .select('id, created_at')
    .single();

  if (insertErr) {
    console.error('[review] failed to persist review', insertErr);
    return Response.json({ error: 'server_error' }, { status: 500 });
  }

  return Response.json({
    review_id: saved.id,
    created_at: saved.created_at,
    ...toPlanView(result, user.plan),
  });
}

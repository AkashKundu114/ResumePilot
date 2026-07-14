import { z } from 'zod';
import { SchemaType, type ResponseSchema } from '@google/generative-ai';

// Single source of truth for the review shape. Used to (a) build the Gemini
// structured-output schema and (b) validate the parsed response before it
// ever touches the DB or the client — an LLM response schema is a strong
// hint to the model, not a guarantee, so we still validate.
export const ReviewResultSchema = z.object({
  match_score: z.number().int().min(0).max(100),
  strengths: z.array(z.string()).max(20),
  missing_skills: z.array(z.string()).max(20),
  improvements: z.array(z.string()).max(20),
  ats_score: z.number().int().min(0).max(100),
});
export type ReviewResult = z.infer<typeof ReviewResultSchema>;

// Gemini responseSchema — typed against the SDK's actual ResponseSchema
// type (not `as any`) so a shape mismatch fails at compile time instead of
// silently producing malformed structured output at runtime.
export const geminiResponseSchema: ResponseSchema = {
  type: SchemaType.OBJECT,
  properties: {
    match_score: { type: SchemaType.INTEGER },
    strengths: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING } },
    missing_skills: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING } },
    improvements: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING } },
    ats_score: { type: SchemaType.INTEGER },
  },
  required: ['match_score', 'strengths', 'missing_skills', 'improvements', 'ats_score'],
};

/** Free-plan view: strips ats_score, caps missing_skills to 5, caps
 *  improvements to 3 top-level bullets. Server-side only — the client never
 *  receives the fields it isn't entitled to (ARCHITECTURE §2).
 *
 *  Built by picking fields into a new object rather than destructuring-to-
 *  omit (`const { ats_score, ...rest } = result`) — the omit pattern trips
 *  no-unused-vars on the field you're deliberately discarding, and reads
 *  like a bug to the next person unless they know that convention. */
export function toPlanView(result: ReviewResult, plan: 'free' | 'pro') {
  if (plan === 'pro') return result;
  return {
    match_score: result.match_score,
    strengths: result.strengths,
    missing_skills: result.missing_skills.slice(0, 5),
    improvements: result.improvements.slice(0, 3),
  };
}

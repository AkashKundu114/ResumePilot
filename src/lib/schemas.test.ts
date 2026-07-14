import { describe, expect, it } from 'vitest';
import { ReviewResultSchema, toPlanView, type ReviewResult } from './schemas';

const sample: ReviewResult = {
  match_score: 82,
  ats_score: 91,
  strengths: ['Python', 'FastAPI', 'Docker'],
  missing_skills: ['Kubernetes', 'Redis', 'Terraform', 'GraphQL', 'gRPC', 'Kafka'],
  improvements: ['Add measurable impact', 'Improve ATS keywords', 'Quantify leadership scope'],
};

describe('toPlanView', () => {
  it('returns the full result unchanged for pro plans', () => {
    const view = toPlanView(sample, 'pro');
    expect(view).toEqual(sample);
  });

  it('strips ats_score entirely for free plans', () => {
    const view = toPlanView(sample, 'free');
    expect(view).not.toHaveProperty('ats_score');
  });

  it('caps missing_skills to 5 for free plans', () => {
    const view = toPlanView(sample, 'free');
    expect(view.missing_skills).toHaveLength(5);
    expect(view.missing_skills).toEqual(sample.missing_skills.slice(0, 5));
  });

  it('caps improvements to 3 for free plans', () => {
    const view = toPlanView(sample, 'free');
    expect(view.improvements).toHaveLength(3);
  });

  it('never returns more items than the source had, even below the cap', () => {
    const short = { ...sample, missing_skills: ['Kubernetes'] };
    const view = toPlanView(short, 'free');
    expect(view.missing_skills).toEqual(['Kubernetes']);
  });
});

describe('ReviewResultSchema', () => {
  it('accepts a well-formed Gemini response', () => {
    expect(() => ReviewResultSchema.parse(sample)).not.toThrow();
  });

  it('rejects a match_score outside 0-100', () => {
    expect(() => ReviewResultSchema.parse({ ...sample, match_score: 142 })).toThrow();
  });

  it('rejects a non-integer score', () => {
    expect(() => ReviewResultSchema.parse({ ...sample, match_score: 81.5 })).toThrow();
  });

  it('rejects a missing required field', () => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { ats_score, ...withoutAtsScore } = sample;
    expect(() => ReviewResultSchema.parse(withoutAtsScore)).toThrow();
  });
});

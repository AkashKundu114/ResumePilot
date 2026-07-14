import { Check } from 'lucide-react';
import { LinkButton } from '@/components/ui/button';

const FREE_FEATURES = ['3 reviews per day', 'Match score', 'Top 5 missing skills', 'Basic feedback'];
const PRO_FEATURES = [
  'Unlimited reviews',
  'ATS compatibility score',
  'Detailed, expanded suggestions',
  'Downloadable PDF report',
  'Full review history with search/filter',
];

export default function PricingPage() {
  return (
    <main className="mx-auto max-w-4xl px-6 py-20">
      <h1 className="text-center text-3xl font-semibold tracking-tight">Simple pricing</h1>
      <p className="mt-3 text-center text-[color:var(--text-dim)]">
        Start free. Upgrade the moment you need unlimited reviews.
      </p>

      <div className="mt-12 grid gap-6 sm:grid-cols-2">
        <div className="card p-8">
          <h2 className="text-lg font-medium">Free</h2>
          <p className="mono-score mt-2 text-3xl">$0</p>
          <ul className="mt-6 space-y-3 text-sm text-[color:var(--text-dim)]">
            {FREE_FEATURES.map((f) => (
              <li key={f} className="flex items-start gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--text-dim)]" strokeWidth={1.75} aria-hidden="true" />
                {f}
              </li>
            ))}
          </ul>
          <LinkButton href="/sign-up" variant="secondary" className="mt-8 w-full">
            Get started
          </LinkButton>
        </div>

        <div className="card p-8" style={{ borderColor: 'var(--scan)' }}>
          <h2 className="text-lg font-medium text-[color:var(--scan)]">Pro</h2>
          <p className="mono-score mt-2 text-3xl">
            $9<span className="text-base text-[color:var(--text-dim)]">/month</span>
          </p>
          <ul className="mt-6 space-y-3 text-sm text-[color:var(--text-dim)]">
            {PRO_FEATURES.map((f) => (
              <li key={f} className="flex items-start gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--scan)]" strokeWidth={1.75} aria-hidden="true" />
                {f}
              </li>
            ))}
          </ul>
          <LinkButton href="/dashboard" className="mt-8 w-full">
            Upgrade to Pro
          </LinkButton>
        </div>
      </div>
    </main>
  );
}

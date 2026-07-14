import Link from 'next/link';
import { SignedIn, SignedOut } from '@clerk/nextjs';
import { Target, ShieldCheck, ListChecks, History } from 'lucide-react';
import { LinkButton } from '@/components/ui/button';
import { ScoreRing } from '@/components/ui/score-ring';

const FEATURES = [
  {
    icon: Target,
    title: 'Match score',
    body: 'See exactly how your resume lines up against a specific job posting, not a generic template.',
  },
  {
    icon: ShieldCheck,
    title: 'ATS compatibility',
    body: 'Catch the formatting and keyword gaps that get resumes filtered out before a human ever sees them.',
  },
  {
    icon: ListChecks,
    title: 'Specific fixes',
    body: 'Actionable suggestions tied to this job description — not generic resume advice.',
  },
  {
    icon: History,
    title: 'Review history',
    body: 'Every review is saved, so you can track how your resume improves across applications.',
  },
];

export default function LandingPage() {
  return (
    <main>
      <nav className="mx-auto flex max-w-5xl items-center justify-between px-6 py-6">
        <span className="font-semibold tracking-tight">ResumePilot</span>
        <div className="flex items-center gap-6 text-sm text-[color:var(--text-dim)]">
          <Link href="/pricing" className="hover:text-white">Pricing</Link>
          <SignedOut>
            <Link href="/sign-in" className="hover:text-white">Log in</Link>
            <LinkButton href="/sign-up" size="sm">Sign up</LinkButton>
          </SignedOut>
          <SignedIn>
            <LinkButton href="/dashboard" size="sm">Dashboard</LinkButton>
          </SignedIn>
        </div>
      </nav>

      <section className="mx-auto max-w-3xl px-6 pt-20 pb-24 text-center">
        <div className="scan-rule mx-auto mb-8 w-40" />
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
          Optimize your resume for<br />any job in minutes.
        </h1>
        <p className="mx-auto mt-6 max-w-xl text-[color:var(--text-dim)]">
          Paste a job description, upload your resume, and get a match score, an ATS
          compatibility check, and specific fixes — before you hit submit.
        </p>
        <div className="mt-10 flex justify-center gap-4">
          <LinkButton href="/sign-up" size="lg">Analyze my resume — free</LinkButton>
          <LinkButton href="/pricing" variant="secondary" size="lg">See pricing</LinkButton>
        </div>

        <div className="card mx-auto mt-16 max-w-md p-8">
          <div className="flex justify-center">
            <ScoreRing value={82} label="Match Score" />
          </div>
          <div className="scan-rule my-6" />
          <p className="text-sm text-[color:var(--text-dim)]">
            ✓ Python &nbsp; ✓ FastAPI &nbsp; ✓ Docker
          </p>
          <p className="mt-2 text-sm text-[color:var(--amber)]">
            ✗ Kubernetes &nbsp; ✗ Redis
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-6 pb-24">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <div key={title} className="card p-6">
              <Icon className="h-5 w-5 text-[color:var(--scan)]" strokeWidth={1.75} aria-hidden="true" />
              <h3 className="mt-4 text-sm font-medium">{title}</h3>
              <p className="mt-2 text-sm text-[color:var(--text-dim)]">{body}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}

'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Download, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScoreRing } from '@/components/ui/score-ring';
import type { ReviewView } from '@/types';

const MIN_JD_LENGTH = 40;
const MAX_FIELD_LENGTH = 20_000;

export default function DashboardClient({ email }: { email: string }) {
  const [resumeText, setResumeText] = useState('');
  const [fileName, setFileName] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<ReviewView | null>(null);
  const [upgradeRequired, setUpgradeRequired] = useState(false);
  const [genericError, setGenericError] = useState('');

  async function handleFile(file: File) {
    setUploadError('');
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch('/api/upload-resume', { method: 'POST', body: form });
      const data = await res.json();
      if (!res.ok) {
        setUploadError(data.message ?? 'Upload failed. Try a different file.');
        return;
      }
      if (data.resume_text.length > MAX_FIELD_LENGTH) {
        setUploadError('This resume is too long to analyze. Try trimming it to a couple of pages.');
        return;
      }
      setResumeText(data.resume_text);
      setFileName(file.name);
    } catch {
      setUploadError('Upload failed. Try a different file.');
    } finally {
      setUploading(false);
    }
  }

  async function handleAnalyze() {
    setGenericError('');
    setUpgradeRequired(false);
    setAnalyzing(true);
    try {
      const res = await fetch('/api/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resume_text: resumeText, job_description: jobDescription }),
      });
      const data = await res.json();
      if (res.status === 403 && data.error === 'upgrade_required') {
        setUpgradeRequired(true);
        return;
      }
      if (res.status === 429) {
        setGenericError(data.message ?? 'Too many review requests — try again in a few minutes.');
        return;
      }
      if (res.status === 400) {
        setGenericError(data.message ?? 'Please check your resume and job description and try again.');
        return;
      }
      if (!res.ok) {
        setGenericError(data.message ?? 'Something went wrong. Please try again.');
        return;
      }
      setResult(data);
    } catch {
      setGenericError('Something went wrong. Please try again.');
    } finally {
      setAnalyzing(false);
    }
  }

  async function startUpgrade() {
    const res = await fetch('/api/billing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'checkout' }),
    });
    const data = await res.json();
    if (data.url) window.location.href = data.url;
  }

  function runAnother() {
    setResult(null);
    setResumeText('');
    setFileName('');
    setJobDescription('');
    // These were previously left stale after "Run another review" — a user
    // who'd hit an upload or analyze error, fixed it, and completed a
    // successful review would still see the old error message on their
    // next attempt until they triggered a new one.
    setUploadError('');
    setGenericError('');
  }

  const canAnalyze = resumeText.length > 0 && jobDescription.trim().length >= MIN_JD_LENGTH && !analyzing;

  return (
    <main className="mx-auto max-w-2xl px-6 py-12">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Dashboard</h1>
          {email && <p className="mt-0.5 text-xs text-[color:var(--text-dim)]">{email}</p>}
        </div>
        <nav className="flex gap-4 text-sm text-[color:var(--text-dim)]">
          <Link href="/history" className="hover:text-white">History</Link>
          <Link href="/billing" className="hover:text-white">Billing</Link>
          <Link href="/settings" className="hover:text-white">Settings</Link>
        </nav>
      </div>

      {!result && (
        <div className="space-y-6">
          <div className="card p-6">
            <label className="mb-2 block text-sm text-[color:var(--text-dim)]">1. Upload resume (PDF)</label>
            <input
              type="file"
              accept="application/pdf"
              disabled={uploading}
              aria-describedby={uploadError ? 'upload-error' : undefined}
              onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
              className="block w-full text-sm text-[color:var(--text-dim)] file:mr-4 file:rounded-md file:border-0 file:bg-[color:var(--scan)] file:px-4 file:py-2 file:text-[color:var(--ink)] file:font-medium"
            />
            {uploading && <p className="mt-2 text-sm text-[color:var(--text-dim)]" aria-live="polite">Reading your PDF…</p>}
            {fileName && !uploading && <p className="mt-2 text-sm text-[color:var(--scan)]">✓ {fileName} parsed</p>}
            {uploadError && (
              <p id="upload-error" role="alert" className="mt-2 text-sm text-[color:var(--amber)]">
                {uploadError}
              </p>
            )}
          </div>

          <div className="card p-6">
            <label htmlFor="jd" className="mb-2 block text-sm text-[color:var(--text-dim)]">
              2. Paste the job description
            </label>
            <textarea
              id="jd"
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value.slice(0, MAX_FIELD_LENGTH))}
              rows={8}
              placeholder="Paste the full job posting here…"
              aria-describedby="jd-hint"
              className="w-full rounded-md border border-[color:var(--line)] bg-transparent p-3 text-sm outline-none focus-visible:border-[color:var(--scan)]"
            />
            <div id="jd-hint" className="mt-2 flex items-center justify-between text-sm">
              <span className="text-[color:var(--amber)]">
                {jobDescription.length > 0 && jobDescription.length < MIN_JD_LENGTH
                  ? 'Add a bit more detail — a full posting gives better results.'
                  : ''}
              </span>
              <span className="text-[color:var(--text-dim)]">
                {jobDescription.length.toLocaleString()} / {MAX_FIELD_LENGTH.toLocaleString()}
              </span>
            </div>
          </div>

          {genericError && (
            <p role="alert" className="text-sm text-[color:var(--amber)]">
              {genericError}
            </p>
          )}

          <Button onClick={handleAnalyze} disabled={!canAnalyze} className="w-full" size="lg">
            {analyzing ? 'Analyzing…' : 'Analyze'}
          </Button>
        </div>
      )}

      {result && (
        <div className="card space-y-8 p-8">
          <div className="flex flex-wrap justify-center gap-10">
            <ScoreRing value={result.match_score} label="Match Score" />
            {typeof result.ats_score === 'number' && (
              <ScoreRing value={result.ats_score} label="ATS Compatibility" color="var(--amber)" />
            )}
          </div>
          <div className="scan-rule" />
          <div>
            <h3 className="mb-2 text-sm font-medium">Strengths</h3>
            <p className="text-sm text-[color:var(--text-dim)]">{result.strengths.map((s) => `✓ ${s}`).join('   ')}</p>
          </div>
          <div>
            <h3 className="mb-2 text-sm font-medium">Missing Skills</h3>
            <p className="text-sm text-[color:var(--amber)]">{result.missing_skills.map((s) => `✗ ${s}`).join('   ')}</p>
          </div>
          <div>
            <h3 className="mb-2 text-sm font-medium">Suggestions</h3>
            <ul className="space-y-1 text-sm text-[color:var(--text-dim)]">
              {result.improvements.map((s) => (
                <li key={s}>• {s}</li>
              ))}
            </ul>
          </div>
          {typeof result.ats_score === 'number' && (
            <a
              href={`/api/report/${result.review_id}`}
              className="flex items-center justify-center gap-2 rounded-md border border-[color:var(--line)] py-2 text-sm hover:border-[color:var(--scan)]"
            >
              <Download className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              Download PDF Report
            </a>
          )}
          <button
            onClick={runAnother}
            className="flex w-full items-center justify-center gap-2 text-sm text-[color:var(--text-dim)] hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            Run another review
          </button>
        </div>
      )}

      {upgradeRequired && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/60 px-6">
          <div className="card max-w-sm p-6">
            <h2 className="text-lg font-medium">You&apos;ve used your 3 free reviews today</h2>
            <p className="mt-2 text-sm text-[color:var(--text-dim)]">
              Upgrade to Pro for unlimited reviews. Your resume and job description are still filled in below.
            </p>
            <div className="mt-6 flex gap-3">
              <Button onClick={startUpgrade} className="flex-1">Upgrade to Pro</Button>
              <Button onClick={() => setUpgradeRequired(false)} variant="secondary" className="flex-1">
                Not now
              </Button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

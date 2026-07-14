import { Download } from 'lucide-react';
import { auth, currentUser } from '@clerk/nextjs/server';
import { getOrCreateUser, supabaseAdmin } from '@/lib/supabase';
import { LinkButton } from '@/components/ui/button';

export default async function HistoryPage() {
  const { userId } = await auth();
  if (!userId) return null;
  const clerkUser = await currentUser();
  const email = clerkUser?.emailAddresses?.[0]?.emailAddress ?? '';
  const user = await getOrCreateUser(userId, email);

  if (user.plan !== 'pro') {
    const { count } = await supabaseAdmin
      .from('reviews')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id);

    return (
      <main className="mx-auto max-w-2xl px-6 py-12">
        <h1 className="mb-6 text-xl font-semibold">Review history</h1>
        <div className="card relative overflow-hidden p-8 text-center">
          <div className="pointer-events-none select-none blur-sm">
            <p className="mono-score text-3xl">82%</p>
            <p className="mono-score text-3xl">76%</p>
            <p className="mono-score text-3xl">91%</p>
          </div>
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[color:var(--ink-raised)]/80 p-6">
            <p className="text-sm text-[color:var(--text-dim)]">
              You have <span className="text-white">{count ?? 0}</span> past reviews — upgrade to view them.
            </p>
            <LinkButton href="/pricing" className="mt-4">
              Upgrade to Pro
            </LinkButton>
          </div>
        </div>
      </main>
    );
  }

  const { data: reviews } = await supabaseAdmin
    .from('reviews')
    .select('id, match_score, ats_score, created_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .range(0, 19);

  return (
    <main className="mx-auto max-w-2xl px-6 py-12">
      <h1 className="mb-6 text-xl font-semibold">Review history</h1>
      <div className="space-y-3">
        {(reviews ?? []).map((r) => (
          <div key={r.id} className="card flex items-center justify-between p-4">
            <span className="text-sm text-[color:var(--text-dim)]">
              {new Date(r.created_at).toLocaleDateString()}
            </span>
            <span className="mono-score text-[color:var(--scan)]">{r.match_score}%</span>
            <a
              href={`/api/report/${r.id}`}
              className="flex items-center gap-1.5 text-sm hover:text-[color:var(--scan)]"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              Download report
            </a>
          </div>
        ))}
        {(reviews ?? []).length === 0 && (
          <p className="text-sm text-[color:var(--text-dim)]">No reviews yet — run one from the dashboard.</p>
        )}
      </div>
    </main>
  );
}

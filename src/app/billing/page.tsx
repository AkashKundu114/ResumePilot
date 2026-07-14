'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';

export default function BillingPage() {
  const [plan, setPlan] = useState<'free' | 'pro' | null>(null);
  const [opening, setOpening] = useState(false);

  useEffect(() => {
    fetch('/api/subscription')
      .then((r) => r.json())
      .then((d) => setPlan(d.plan))
      .catch(() => setPlan('free'));
  }, []);

  async function openPortal() {
    setOpening(true);
    try {
      const res = await fetch('/api/billing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'portal' }),
      });
      const data = await res.json();
      if (data.url) window.location.href = data.url;
    } finally {
      setOpening(false);
    }
  }

  return (
    <main className="mx-auto max-w-xl px-6 py-12">
      <h1 className="mb-6 text-xl font-semibold">Billing</h1>
      <div className="card p-6">
        <p className="text-sm text-[color:var(--text-dim)]">Current plan</p>
        <p className="mono-score mt-1 text-2xl capitalize">{plan ?? '…'}</p>
        <Button onClick={openPortal} disabled={opening || plan === 'free'} variant="secondary" className="mt-6 w-full">
          {plan === 'free' ? 'Upgrade to Pro to manage billing' : 'Manage Billing'}
        </Button>
      </div>
    </main>
  );
}

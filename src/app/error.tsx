'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/button';

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[global-error]', error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 text-center">
      <div className="card w-full p-8">
        <h1 className="text-lg font-medium">Something broke on our end</h1>
        <p className="mt-2 text-sm text-[color:var(--text-dim)]">
          The error&apos;s been logged. Try again, or come back in a few minutes.
        </p>
        <Button onClick={reset} className="mt-6 w-full">
          Try again
        </Button>
      </div>
    </main>
  );
}

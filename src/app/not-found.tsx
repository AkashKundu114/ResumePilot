import { LinkButton } from '@/components/ui/button';

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 text-center">
      <p className="mono-score text-5xl text-[color:var(--text-dim)]">404</p>
      <h1 className="mt-4 text-lg font-medium">Page not found</h1>
      <p className="mt-2 text-sm text-[color:var(--text-dim)]">
        The page you&apos;re looking for doesn&apos;t exist or moved.
      </p>
      <LinkButton href="/" variant="secondary" className="mt-6">
        Back to ResumePilot
      </LinkButton>
    </main>
  );
}

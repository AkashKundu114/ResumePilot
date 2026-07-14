import { currentUser } from '@clerk/nextjs/server';
import { SignOutButton } from '@clerk/nextjs';

export default async function SettingsPage() {
  const user = await currentUser();

  return (
    <main className="mx-auto max-w-xl px-6 py-12">
      <h1 className="mb-6 text-xl font-semibold">Settings</h1>
      <div className="card p-6">
        <p className="text-sm text-[color:var(--text-dim)]">Email</p>
        <p className="mt-1">{user?.emailAddresses?.[0]?.emailAddress}</p>
        <div className="mt-8">
          <SignOutButton>
            <button className="rounded-md border border-[color:var(--line)] px-4 py-2 text-sm hover:border-[color:var(--amber)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--scan)]">
              Sign out
            </button>
          </SignOutButton>
        </div>
      </div>
    </main>
  );
}

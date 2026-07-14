export default function HistoryLoading() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-12">
      <h1 className="mb-6 text-xl font-semibold">Review history</h1>
      <div className="space-y-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="card h-[52px] animate-pulse p-4" />
        ))}
      </div>
    </main>
  );
}

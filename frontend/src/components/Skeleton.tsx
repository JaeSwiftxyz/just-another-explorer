export default function Skeleton({ lines = 4 }: { lines?: number }) {
  return (
    <div className="skeleton" role="status">
      <span className="sr-only">Loading…</span>
      {Array.from({ length: Math.min(6, Math.max(3, lines)) }, (_, i) => (
        <div key={i} className="neu-inset skeleton-bar" aria-hidden="true" />
      ))}
    </div>
  );
}

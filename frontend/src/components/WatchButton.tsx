import { useState } from 'react';
import { syncAlerts } from '../lib/alerts';
import { readWatchlist, toggleWatch, type WatchKind } from '../lib/watchlist';

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export default function WatchButton({ kind, id, label }: { kind: WatchKind; id: string; label?: string }) {
  const [items, setItems] = useState(() => readWatchlist(storage()));
  const watched = items.some((item) => item.kind === kind && item.id === id);

  return (
    <button
      type="button"
      className="button watch-button"
      aria-pressed={watched}
      aria-label={watched ? 'Remove from watchlist' : 'Add to watchlist'}
      onClick={() => {
        const next = toggleWatch(storage(), { kind, id, label });
        setItems(next);
        if (kind === 'address') void syncAlerts(next);
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className={watched ? 'star on' : 'star'}>
        <path d="M12 3l2.7 5.7 6.1.8-4.5 4.3 1.1 6.1L12 17l-5.4 2.9 1.1-6.1L3.2 9.5l6.1-.8z" />
      </svg>
      <span>{watched ? 'Watching' : 'Watch'}</span>
    </button>
  );
}

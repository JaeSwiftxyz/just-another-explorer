import { useState } from 'react';
import { Link } from 'react-router-dom';
import PageNotes from '../components/PageNotes';
import PageTransition from '../components/PageTransition';
import AlertsPanel from '../components/AlertsPanel';
import WatchNews from '../components/WatchNews';
import { useNicknames } from '../lib/nicknames';
import { shortId } from '../lib/format';
import { usePage } from '../lib/usePageMeta';
import { readWatchlist, removeWatch, type WatchItem } from '../lib/watchlist';

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const PATHS: Record<WatchItem['kind'], string> = { token: '/token/', address: '/address/', validator: '/validator/' };

export default function WatchlistPage() {
  usePage('/watchlist');
  const [items, setItems] = useState(() => readWatchlist(storage()));
  const nicknames = useNicknames();

  return (
    <PageTransition>
      <p className="label">saved on this device</p>
      <h1>Watchlist</h1>
      {items.length === 0 ? (
        <p className="muted">Nothing saved yet. Use the Watch button on a token, wallet or validator page.</p>
      ) : (
        <ul className="neu-raised card rows">
          {items.map((item) => (
            <li key={`${item.kind}:${item.id}`} className="row">
              <span className="label">{item.kind}</span>
              <Link to={PATHS[item.kind] + item.id} className="mono">
                {nicknames[item.id] ?? (item.label || shortId(item.id))}
              </Link>
              <WatchNews item={item} />
              <button
                type="button"
                className="button remove-watch"
                onClick={() => setItems(removeWatch(storage(), item.kind, item.id))}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <AlertsPanel items={items} />
      <PageNotes path="/watchlist" />
    </PageTransition>
  );
}

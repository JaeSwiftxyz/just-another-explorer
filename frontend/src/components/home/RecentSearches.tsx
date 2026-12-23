import { useState } from 'react';
import { Link } from 'react-router-dom';
import { shortId } from '../../lib/format';
import { localStore, readRecent } from '../../lib/recent';

export default function RecentSearches() {
  const [items, setItems] = useState(() => readRecent(localStore()));
  if (items.length === 0) return null;
  return (
    <p className="examples">
      <span className="muted small">Recent:</span>
      {items.map((r) => (
        <Link key={r.type + r.id} to={`/${r.type}/${r.id}`} className="button mono">
          {r.label ?? shortId(r.id)}
        </Link>
      ))}
      <button
        type="button"
        className="clear muted small"
        onClick={() => {
          localStore()?.removeItem('sx-recent');
          setItems([]);
        }}
      >
        Clear
      </button>
    </p>
  );
}

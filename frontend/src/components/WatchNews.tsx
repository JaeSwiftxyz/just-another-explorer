import { useEffect, useState } from 'react';
import { fetchLatest, fetchToken } from '../lib/api';
import { localStore } from '../lib/recent';
import { visit, type Seen } from '../lib/seen';
import type { WatchItem } from '../lib/watchlist';

const KEY = 'sx-seen';

function read(): Record<string, Seen> {
  try {
    return JSON.parse(localStore()?.getItem(KEY) ?? '{}') ?? {};
  } catch {
    return {};
  }
}

export default function WatchNews({ item }: { item: WatchItem }) {
  const [news, setNews] = useState('');

  useEffect(() => {
    if (item.kind === 'validator') return;
    let live = true;
    const load = item.kind === 'address' ? fetchLatest(item.id) : fetchToken(item.id).then((t) => ({ price: t.price_usd }));
    load.then(
      (now) => {
        if (!live) return;
        const key = `${item.kind}:${item.id}`;
        const result = visit(read()[key], now, Math.floor(Date.now() / 1000));
        if (result.save) {
          try {
            localStore()?.setItem(KEY, JSON.stringify({ ...read(), [key]: result.save }));
          } catch {
            // storage blocked: nothing to compare next time
          }
        }
        setNews(result.news);
      },
      () => live && setNews('Could not check for changes.'),
    );
    return () => {
      live = false;
    };
  }, [item.kind, item.id]);

  return news ? <span className="muted small watch-news">{news}</span> : null;
}

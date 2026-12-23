export type WatchKind = 'token' | 'address' | 'validator';

export interface WatchItem {
  kind: WatchKind;
  id: string;
  label?: string;
}

export const WATCH_KEY = 'sx-watchlist';

const KINDS: WatchKind[] = ['token', 'address', 'validator'];

export function parseWatchlist(raw: string | null): WatchItem[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list.filter(
      (item): item is WatchItem =>
        item && typeof item.id === 'string' && KINDS.includes(item.kind) && typeof item.kind === 'string',
    );
  } catch {
    return [];
  }
}

export function readWatchlist(storage: Pick<Storage, 'getItem'> | null): WatchItem[] {
  if (!storage) return [];
  try {
    return parseWatchlist(storage.getItem(WATCH_KEY));
  } catch {
    return [];
  }
}

function save(storage: Pick<Storage, 'setItem'> | null, items: WatchItem[]): void {
  if (!storage) return;
  try {
    storage.setItem(WATCH_KEY, JSON.stringify(items));
  } catch {
    // storage blocked: the list still applies for this page view
  }
}

export function toggleWatch(storage: Pick<Storage, 'getItem' | 'setItem'> | null, item: WatchItem): WatchItem[] {
  const items = readWatchlist(storage);
  const exists = items.some((i) => i.kind === item.kind && i.id === item.id);
  const next = exists
    ? items.filter((i) => !(i.kind === item.kind && i.id === item.id))
    : [...items, item];
  save(storage, next);
  return next;
}

export function removeWatch(storage: Pick<Storage, 'getItem' | 'setItem'> | null, kind: WatchKind, id: string): WatchItem[] {
  const next = readWatchlist(storage).filter((i) => !(i.kind === kind && i.id === id));
  save(storage, next);
  return next;
}

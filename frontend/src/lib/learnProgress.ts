const KEY = 'sx-learn-read';

export function readDone(storage: Pick<Storage, 'getItem'> | null): string[] {
  try {
    const list = JSON.parse(storage?.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((s): s is string => typeof s === 'string') : [];
  } catch {
    return [];
  }
}

export function markRead(storage: Pick<Storage, 'getItem' | 'setItem'> | null, slug: string): void {
  const done = readDone(storage);
  if (done.includes(slug)) return;
  try {
    storage?.setItem(KEY, JSON.stringify([...done, slug]));
  } catch {
    // storage blocked: reading progress is simply not kept
  }
}

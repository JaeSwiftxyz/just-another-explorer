export interface Recent {
  type: 'tx' | 'address' | 'block' | 'token';
  id: string;
  label?: string;
}

const KEY = 'sx-recent';
const TYPES = ['tx', 'address', 'block', 'token'];

export function readRecent(storage: Pick<Storage, 'getItem'> | null): Recent[] {
  try {
    const list = JSON.parse(storage?.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((r) => TYPES.includes(r?.type) && typeof r.id === 'string') : [];
  } catch {
    return [];
  }
}

export function addRecent(storage: Pick<Storage, 'getItem' | 'setItem'> | null, item: Recent): void {
  const rest = readRecent(storage).filter((r) => r.type !== item.type || r.id !== item.id);
  try {
    storage?.setItem(KEY, JSON.stringify([item, ...rest].slice(0, 6)));
  } catch {
    // storage blocked: nothing to remember
  }
}

export function localStore(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

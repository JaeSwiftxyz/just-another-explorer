import { useSyncExternalStore } from 'react';
import { shortId } from './format';
import { localStore } from './recent';

const KEY = 'sx-nicknames';
export type Nicknames = Record<string, string>;

export function readNicknames(storage: Pick<Storage, 'getItem'> | null): Nicknames {
  try {
    const saved = JSON.parse(storage?.getItem(KEY) ?? '{}');
    return saved && typeof saved === 'object' && !Array.isArray(saved)
      ? Object.fromEntries(Object.entries(saved).filter((e): e is [string, string] => typeof e[1] === 'string'))
      : {};
  } catch {
    return {};
  }
}

const listeners = new Set<() => void>();
let snapshot: Nicknames | null = null;

export function setNickname(storage: Pick<Storage, 'getItem' | 'setItem'> | null, address: string, name: string): void {
  const all = readNicknames(storage);
  const clean = name.trim().slice(0, 30);
  if (clean) all[address] = clean;
  else delete all[address];
  try {
    storage?.setItem(KEY, JSON.stringify(all));
  } catch {
    // storage blocked: nothing to remember
  }
  snapshot = null;
  listeners.forEach((notify) => notify());
}

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => void listeners.delete(notify);
};
const NONE: Nicknames = {};

export function useNicknames(): Nicknames {
  return useSyncExternalStore(
    subscribe,
    () => (snapshot ??= readNicknames(localStore())),
    () => NONE,
  );
}

/** For lines written elsewhere, which already show the shortened address. */
export function applyNicknames(text: string, names: Nicknames): string {
  return Object.entries(names).reduce((out, [address, name]) => out.split(shortId(address)).join(name), text);
}

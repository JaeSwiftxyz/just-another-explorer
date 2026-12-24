import { shortId } from './format';

export interface TrailStep {
  id: string;
  label: string;
}

const KEY = 'sx-trail';
const MAX = 8;

/** The wallets visited this tab, newest last. */
export function readTrail(storage: Pick<Storage, 'getItem'> | null): TrailStep[] {
  try {
    const list = JSON.parse(storage?.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((s) => typeof s?.id === 'string' && typeof s?.label === 'string') : [];
  } catch {
    return [];
  }
}

/** Adds a wallet to the end, or cuts the trail back to it if it was already on it. */
export function visitTrail(storage: Pick<Storage, 'getItem' | 'setItem'> | null, step: TrailStep): TrailStep[] {
  const list = readTrail(storage);
  const at = list.findIndex((s) => s.id === step.id);
  const next = (at >= 0 ? [...list.slice(0, at), step] : [...list, step]).slice(-MAX);
  try {
    storage?.setItem(KEY, JSON.stringify(next));
  } catch {
    // storage blocked: the trail still shows for this page view
  }
  return next;
}

export function clearTrail(storage: Pick<Storage, 'removeItem'> | null): void {
  try {
    storage?.removeItem(KEY);
  } catch {
    // nothing to clear
  }
}

export function trailStore(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export const stepLabel = (id: string, known?: string) => known || shortId(id);

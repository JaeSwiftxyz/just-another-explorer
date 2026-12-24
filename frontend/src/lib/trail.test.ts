import { describe, expect, it } from 'vitest';
import { clearTrail, readTrail, visitTrail } from './trail';

function memory() {
  const map = new Map<string, string>();
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) };
}

describe('wallet trail', () => {
  it('grows as you follow wallets and keeps the newest eight', () => {
    const store = memory();
    for (const id of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i']) visitTrail(store, { id, label: id.toUpperCase() });
    expect(readTrail(store).map((s) => s.id)).toEqual(['b', 'c', 'd', 'e', 'f', 'g', 'h', 'i']);
  });
  it('cuts back to a wallet you return to, with its latest name', () => {
    const store = memory();
    for (const id of ['a', 'b', 'c']) visitTrail(store, { id, label: id });
    expect(visitTrail(store, { id: 'b', label: 'Mum' })).toEqual([
      { id: 'a', label: 'a' },
      { id: 'b', label: 'Mum' },
    ]);
    clearTrail(store);
    expect(readTrail(store)).toEqual([]);
  });
  it('survives blocked or corrupt storage', () => {
    expect(readTrail(memory())).toEqual([]);
    const bad = memory();
    bad.setItem('sx-trail', '{');
    expect(readTrail(bad)).toEqual([]);
    expect(() => visitTrail({ getItem: () => null, setItem: () => { throw new Error('no'); } }, { id: 'a', label: 'A' })).not.toThrow();
    expect(readTrail(null)).toEqual([]);
  });
});

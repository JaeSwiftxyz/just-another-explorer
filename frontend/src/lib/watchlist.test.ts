import { describe, expect, it, vi } from 'vitest';
import { parseWatchlist, readWatchlist, removeWatch, toggleWatch, WATCH_KEY } from './watchlist';

function memory() {
  let value: string | null = null;
  return {
    getItem: () => value,
    setItem: (_key: string, next: string) => {
      value = next;
    },
    raw: () => value,
  };
}

describe('watchlist', () => {
  it('parses valid items and ignores garbage', () => {
    expect(parseWatchlist(null)).toEqual([]);
    expect(parseWatchlist('not json')).toEqual([]);
    expect(parseWatchlist(JSON.stringify([{ kind: 'token', id: 'm1', label: 'USDC' }, { kind: 'nope', id: 'x' }]))).toEqual([
      { kind: 'token', id: 'm1', label: 'USDC' },
    ]);
  });

  it('toggles items on and off and persists them', () => {
    const store = memory();
    expect(readWatchlist(store)).toEqual([]);
    expect(toggleWatch(store, { kind: 'token', id: 'm1', label: 'USDC' })).toHaveLength(1);
    expect(JSON.parse(store.raw() ?? '[]')).toEqual([{ kind: 'token', id: 'm1', label: 'USDC' }]);
    expect(toggleWatch(store, { kind: 'token', id: 'm1' })).toEqual([]);
    toggleWatch(store, { kind: 'address', id: 'a1' });
    toggleWatch(store, { kind: 'validator', id: 'v1' });
    expect(removeWatch(store, 'address', 'a1')).toEqual([{ kind: 'validator', id: 'v1' }]);
  });

  it('survives blocked storage', () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: vi.fn(() => {
        throw new Error('blocked');
      }),
    };
    expect(readWatchlist(blocked)).toEqual([]);
    expect(() => toggleWatch(blocked, { kind: 'token', id: 'm1' })).not.toThrow();
    expect(blocked.setItem).toHaveBeenCalledWith(WATCH_KEY, expect.any(String));
  });
});

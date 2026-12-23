import { describe, expect, it } from 'vitest';
import { addRecent, readRecent } from './recent';

function memory(initial: string | null = null) {
  let value = initial;
  return { getItem: () => value, setItem: (_: string, v: string) => void (value = v) };
}

describe('recent searches', () => {
  it('keeps the newest six without repeats', () => {
    const store = memory();
    for (const id of ['1', '2', '3', '4', '5', '6', '7', '3']) addRecent(store, { type: 'block', id });
    expect(readRecent(store).map((r) => r.id)).toEqual(['3', '7', '6', '5', '4', '2']);
  });
  it('ignores bad or blocked storage', () => {
    expect(readRecent(memory('{'))).toEqual([]);
    expect(readRecent(memory('[{"type":"javascript","id":"x"}]'))).toEqual([]);
    expect(readRecent(null)).toEqual([]);
  });
});

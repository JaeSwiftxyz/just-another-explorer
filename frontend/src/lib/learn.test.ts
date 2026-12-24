import { describe, expect, it } from 'vitest';
import { ALL, CATEGORIES, nextArticle, readingMinutes, searchGuides } from './learn';
import { markRead, readDone } from './learnProgress';

describe('learn helpers', () => {
  it('estimates reading time and never says zero', () => {
    const a = ALL[0];
    expect(readingMinutes(a)).toBeGreaterThanOrEqual(1);
    expect(readingMinutes({ ...a, sections: [['H', 'word '.repeat(600)]] })).toBe(3);
  });
  it('searches titles, summaries and categories', () => {
    expect(searchGuides('slippage').map((a) => a.slug)).toContain('what-is-slippage');
    expect(searchGuides('  ')).toEqual([]);
    expect(searchGuides('staying safe').length).toBeGreaterThan(3);
    expect(searchGuides('zzzzqqq')).toEqual([]);
  });
  it('has a next guide for every article and wraps at the end', () => {
    expect(ALL.length).toBeGreaterThan(35);
    expect(CATEGORIES).toHaveLength(5);
    expect(nextArticle(ALL[ALL.length - 1].slug)).toEqual(ALL[0]);
    expect(nextArticle('nope')).toBeNull();
  });
  it('remembers read guides once', () => {
    const map = new Map<string, string>();
    const store = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
    markRead(store, 'a');
    markRead(store, 'a');
    markRead(store, 'b');
    expect(readDone(store)).toEqual(['a', 'b']);
    expect(readDone(null)).toEqual([]);
  });
});

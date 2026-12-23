import { afterEach, describe, expect, it, vi } from 'vitest';
import { request } from './api';
import { nearestIndex } from './chart';
import { formatPrice } from './format';
import { shareUrl } from './share';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const reply = (status: number, body: string) => new Response(body, { status });

describe('request retry', () => {
  it('retries a busy node and then succeeds', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn().mockResolvedValueOnce(reply(502, '{"ok":false,"error":"offline"}')).mockResolvedValueOnce(reply(200, '{"ok":true}'));
    vi.stubGlobal('fetch', fetch);
    const out = request('/api/network');
    await vi.runAllTimersAsync();
    await expect(out).resolves.toEqual({ ok: true });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('does not retry our own rate limit, a missing thing, or a post', async () => {
    for (const [status, init] of [[429, undefined], [404, undefined], [502, { method: 'POST' }]] as const) {
      const fetch = vi.fn(async () => reply(status, '{"ok":false,"error":"x"}'));
      vi.stubGlobal('fetch', fetch);
      await expect(request('/api/x', init)).rejects.toThrow();
      expect(fetch).toHaveBeenCalledTimes(1);
    }
  });
});

describe('formatPrice', () => {
  it('keeps the digits of cheap tokens', () => {
    expect(formatPrice(0.00001234567)).toBe('$0.00001235');
    expect(formatPrice(0.5)).toBe('$0.5');
    expect(formatPrice(1234.5)).toBe('$1,234.50');
    expect(formatPrice(null)).toBe('—');
  });
});

describe('nearestIndex', () => {
  it('maps a pointer position to a point', () => {
    expect([nearestIndex(0, 600, 8, 5), nearestIndex(300, 600, 8, 5), nearestIndex(999, 600, 8, 5)]).toEqual([0, 2, 4]);
  });
});

describe('shareUrl', () => {
  it('builds an X post with a trimmed sentence and the link', () => {
    const url = new URL(shareUrl('word '.repeat(100), 'https://jaeswift.xyz/explorer/tx/abc'));
    expect(url.origin + url.pathname).toBe('https://x.com/intent/post');
    expect(url.searchParams.get('text')!.length).toBeLessThanOrEqual(201);
    expect(url.searchParams.get('url')).toBe('https://jaeswift.xyz/explorer/tx/abc');
  });
});

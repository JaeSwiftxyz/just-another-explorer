import { afterEach, describe, expect, it, vi } from 'vitest';
import { monogramColor } from '../components/Monogram';
import { ApiRequestError, apiErrorMessage, explain, request } from './api';

const offline = 'A Solana node did not answer. Try again in a moment.';

describe('apiErrorMessage', () => {
  it('maps each error code to its copy', () => {
    expect(apiErrorMessage('rate-limited', 429)).toBe('Too many lookups just now. Wait a minute and try again.');
    expect(apiErrorMessage('not-found', 404)).toBe('Nothing on Solana matches that. Check the id is complete.');
    expect(apiErrorMessage('unknown', 400)).toBe('Paste a transaction signature, an address, a token mint or a slot number.');
    expect(apiErrorMessage('offline', 502)).toBe(offline);
    expect(apiErrorMessage('bad-request', 400)).toBe(offline);
  });
});

describe('request', () => {
  afterEach(() => vi.unstubAllGlobals());

  const reply = (body: string, status = 200) => {
    const fetch = vi.fn(async () => new Response(body, { status }));
    vi.stubGlobal('fetch', fetch);
    return fetch;
  };

  it('prefixes /explorer and returns the JSON body', async () => {
    const fetch = reply('{"ok":true,"slot":5}');
    await expect(request('/api/network')).resolves.toEqual({ ok: true, slot: 5 });
    expect(fetch).toHaveBeenCalledWith('/explorer/api/network', undefined);
  });

  it('throws the API error code with its status', async () => {
    reply('{"ok":false,"error":"rate-limited"}', 429);
    await expect(request('/api/network')).rejects.toMatchObject({ status: 429, code: 'rate-limited' });
  });

  it('treats non-JSON bodies and dropped connections as offline', async () => {
    reply('<html>', 200);
    await expect(request('/api/network')).rejects.toBeInstanceOf(ApiRequestError);
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('failed'))));
    await expect(request('/api/network')).rejects.toMatchObject({ status: 0, code: 'offline' });
  });

  it('returns a skipped block instead of throwing', async () => {
    reply('{"ok":false,"reason":"skipped"}');
    await expect(request('/api/block/1')).resolves.toEqual({ ok: false, reason: 'skipped' });
  });

  it('posts explain as JSON and accepts a body without ok', async () => {
    const fetch = reply('{"text":"hi","cached":false,"error":null}');
    await expect(explain('5', 'block')).resolves.toMatchObject({ text: 'hi' });
    expect(fetch).toHaveBeenCalledWith('/explorer/api/explain', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"id":"5","kind":"block"}',
    });
  });
});

describe('monogramColor', () => {
  // indexes taken from PHP: crc32($seed) % 6
  it('picks the same palette colour as the PHP tiles', () => {
    expect(monogramColor('seed1')).toBe('#ffd166');
    expect(monogramColor('So11111111111111111111111111111111111111112')).toBe('#8be28b');
    expect(monogramColor('é')).toBe('#ff9f6b');
  });
});

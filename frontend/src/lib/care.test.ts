import { describe, expect, it } from 'vitest';
import { applyNicknames, readNicknames, setNickname } from './nicknames';
import { visit } from './seen';
import { richSentence } from './sentence';

const ADDRESS = 'J7eW5qpETtJ7S8JSQ5zgz4ntyXpoP4hpoXtvy3oyjJfb';

function memory() {
  const map = new Map<string, string>();
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
}

describe('nicknames', () => {
  it('saves, trims and removes', () => {
    const store = memory();
    setNickname(store, ADDRESS, '  Cold wallet ');
    expect(readNicknames(store)).toEqual({ [ADDRESS]: 'Cold wallet' });
    setNickname(store, ADDRESS, ' ');
    expect(readNicknames(store)).toEqual({});
  });
  it('replaces the short form in written lines and the sentence', () => {
    const names = { [ADDRESS]: 'Mum' };
    expect(applyNicknames('Sent 1 SOL to J7eW5qp…yjJfb', names)).toBe('Sent 1 SOL to Mum');
    const segments = richSentence('J7eW...jJfb paid', { addresses: [ADDRESS], names: {}, tokens: {}, prices: {}, nicknames: names });
    expect(segments[0]).toMatchObject({ type: 'address', text: 'Mum', href: `/address/${ADDRESS}` });
  });
});

describe('visit', () => {
  it('starts watching, then counts what is new and keeps the baseline for half an hour', () => {
    expect(visit(undefined, { times: [5] }, 1000)).toEqual({ news: 'Watching from now.', save: { at: 1000 } });
    expect(visit({ at: 1000 }, { times: [1500, 1200, 900] }, 1600)).toEqual({ news: '2 new transactions since 10m ago.', save: null });
    expect(visit({ at: 0, price: 2 }, { price: 3 }, 7200)).toEqual({ news: '+50.00% since 2h ago.', save: { at: 7200, price: 3 } });
    expect(visit({ at: 0 }, { times: Array(25).fill(9) }, 7200).news).toBe('25+ new transactions since 2h ago.');
  });
});

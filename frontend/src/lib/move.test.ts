import { describe, expect, it } from 'vitest';
import { receiveMove } from './move';

const store = () => {
  const map = new Map<string, string>();
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) } as unknown as Storage;
};
const answer = (state: string, data: object) => `#moved=${state}&${encodeURIComponent(JSON.stringify(data))}`;

describe('moving saved things to the new address', () => {
  it('asks the old address, then keeps what comes back without overwriting', () => {
    const [local, session] = [store(), store()];
    local.setItem('sx-style', 'paper');
    const next = receiveMove('#move', '/tx/abc?x=1', local, session)!;
    const [, state, path] = /^https:\/\/jaeswift\.xyz\/explorer\/move#([0-9a-f]{32})&(.*)$/.exec(next)!;
    expect(decodeURIComponent(path)).toBe('/tx/abc?x=1');
    const hash = answer(state, { 'sx-nicknames': '{"a":"Été & co"}', 'sx-style': 'glass', other: 'no' });
    expect(receiveMove(hash, '/', local, session)).toBeNull();
    expect([local.getItem('sx-nicknames'), local.getItem('sx-style'), local.getItem('other')]).toEqual(['{"a":"Été & co"}', 'paper', null]);
  });

  it('ignores an answer nobody asked for, and a code used twice', () => {
    const [local, session] = [store(), store()];
    const fake = answer('a'.repeat(32), { 'sx-nicknames': '{"evil":"My wallet"}' });
    receiveMove(fake, '/', local, session);
    expect(local.getItem('sx-nicknames')).toBeNull();
    const state = /#([0-9a-f]{32})/.exec(receiveMove('#move', '/', local, session)!)![1];
    receiveMove(answer(state, {}), '/', local, session);
    receiveMove(answer(state, { 'sx-nicknames': '{}' }), '/', local, session);
    expect(local.getItem('sx-nicknames')).toBeNull();
  });

  it('leaves ordinary links alone', () => {
    expect(receiveMove('#rent', '/learn/glossary', store(), store())).toBeNull();
  });
});

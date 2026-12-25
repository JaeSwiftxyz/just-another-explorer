// shortcut: brings saved things over from the old address, which browsers keep apart; drop this once the old address is retired
const OLD = 'https://jaeswift.xyz/explorer/move';
const STATE = 'sx-move';
const KEYS = ['sx-watchlist', 'sx-nicknames', 'sx-recent', 'sx-learn-read', 'sx-seen', 'sx-style', 'sx-mode'];
export const ALERTS_AGAIN = 'sx-alerts-again';

/**
 * The old address adds #move when it has something to hand over. We go and ask for it with a one-time code and only
 * accept an answer carrying that code, so a link made by someone else cannot plant wallets or nicknames here.
 * Returns the address to visit next, or null to open the page as usual.
 */
export function receiveMove(hash: string, path: string, local: Storage, session: Storage): string | null {
  if (hash === '#move') {
    const state = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
    session.setItem(STATE, state);
    return `${OLD}#${state}&${encodeURIComponent(path)}`;
  }
  const [, state, data] = /^#moved=([0-9a-f]{32})&(.*)$/.exec(hash) ?? [];
  if (!state || state !== session.getItem(STATE)) return null;
  session.removeItem(STATE);
  const saved = JSON.parse(decodeURIComponent(data)) as Record<string, unknown>;
  for (const key of [...KEYS, ALERTS_AGAIN]) {
    const value = saved[key];
    if (typeof value === 'string' && local.getItem(key) === null) local.setItem(key, value);
  }
  return null;
}

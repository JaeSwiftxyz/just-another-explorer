export interface Seen {
  at: number;
  price?: number;
}

const KEEP_SECONDS = 1800;

function ago(seconds: number): string {
  if (seconds < 3600) return `${Math.max(1, Math.floor(seconds / 60))}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

/** What changed since `prev`, and the new baseline to save (null keeps the old one, so a reload loses nothing). */
export function visit(prev: Seen | undefined, now: { times?: number[]; price?: number | null }, at: number) {
  const save: Seen = now.price ? { at, price: now.price } : { at };
  if (!prev) return { news: 'Watching from now.', save };
  const since = ago(at - prev.at);
  let news = '';
  if (now.times) {
    const fresh = now.times.filter((t) => t > prev.at).length;
    const count = fresh >= 25 ? '25+' : String(fresh);
    news = fresh === 0 ? `Nothing new since ${since}.` : `${count} new transaction${fresh === 1 ? '' : 's'} since ${since}.`;
  } else if (now.price && prev.price) {
    const change = ((now.price - prev.price) / prev.price) * 100;
    news = `${change >= 0 ? '+' : ''}${change.toFixed(2)}% since ${since}.`;
  }
  return { news, save: at - prev.at > KEEP_SECONDS ? save : null };
}

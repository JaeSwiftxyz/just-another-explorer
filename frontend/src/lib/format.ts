type Num = number | null | undefined;

const DASH = '—';
const valid = (n: Num): n is number => typeof n === 'number' && Number.isFinite(n);

const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

export function shortId(id: string, head = 7): string {
  return id.length <= head + 6 ? id : `${id.slice(0, head)}…${id.slice(-5)}`;
}

export function formatUsd(n: Num): string {
  if (!valid(n) || n < 0) return DASH;
  return n < 0.01 ? '<$0.01' : usd.format(n);
}

export function formatCompact(n: Num): string {
  return valid(n) ? compact.format(n) : DASH;
}

export function pct(n: Num, digits = 1): string {
  return valid(n) ? `${n > 0 ? '+' : ''}${n.toFixed(digits)}%` : DASH;
}

export const utcTime = (unixSeconds: number): string =>
  `${new Date(unixSeconds * 1000).toISOString().replace('T', ' ').slice(0, 19)} UTC`;

export function timeAgo(unixSeconds: Num, now = Date.now()): string {
  if (!valid(unixSeconds)) return DASH;
  // `now` is milliseconds (Date.now()), timestamps from the chain are seconds.
  const s = now / 1000 - unixSeconds;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export function duration(seconds: number): string {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return [d ? `${d}d` : '', d || h ? `${h}h` : '', `${m}m`].filter(Boolean).join(' ');
}

/** Like formatUsd, but a price of $0.00001235 stays readable. */
export function formatPrice(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  if (n <= 0) return formatUsd(n);
  const digits = n >= 1 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumSignificantDigits: 4 };
  return `$${n.toLocaleString('en-US', digits)}`;
}

/** 3 May 2026, in UTC like every other time here. */
export const niceDay = (unixSeconds: number): string =>
  new Date(unixSeconds * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

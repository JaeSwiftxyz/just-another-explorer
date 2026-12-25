const WEEK = 7 * 86400;

export interface Weekly {
  /** the first week, in unix seconds */
  start: number;
  values: number[];
}

/** "2017-11" or "2018-02-13" in words. */
export function dateWords(date: string): string {
  const day = date.length > 7;
  return new Date(day ? date : `${date}-01`).toLocaleDateString('en-GB', { day: day ? 'numeric' : undefined, month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export const weekDate = (series: Weekly, index: number) => new Date((series.start + index * WEEK) * 1000).toISOString().slice(0, 10);

/** One step of the whitepaper's clock: hash the last result, with a message mixed in if there is one. */
export async function nextHash(previous: string, message = ''): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(previous + message));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

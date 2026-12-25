export interface Slice {
  name: string;
  usd: number;
  pct: number;
  /** where the slice begins, in percent of the ring */
  start: number;
}

/** Largest first. Past five, the rest become "Other". */
export function mixSlices(parts: { name: string; usd: number }[]): Slice[] {
  const sorted = parts.filter((p) => p.usd > 0).sort((a, b) => b.usd - a.usd);
  const other = sorted.slice(5).reduce((sum, p) => sum + p.usd, 0);
  const kept = other > 0 ? [...sorted.slice(0, 5), { name: 'Other', usd: other }] : sorted;
  const total = kept.reduce((sum, p) => sum + p.usd, 0);
  let start = 0;
  return kept.map((p) => {
    const slice = { ...p, pct: (p.usd / total) * 100, start };
    start += slice.pct;
    return slice;
  });
}

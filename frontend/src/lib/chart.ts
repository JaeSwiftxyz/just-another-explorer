/** Values mapped into width x height with padding. */
export function chartPoints(values: number[], width: number, height: number, pad = 8): [number, number][] {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;
  const innerW = Math.max(0, width - pad * 2);
  const innerH = Math.max(0, height - pad * 2);
  const point = (v: number, i: number): [number, number] => {
    const x = values.length === 1 ? width / 2 : pad + (i * innerW) / (values.length - 1);
    const y = span === 0 ? height / 2 : height - pad - ((v - min) / span) * innerH;
    return [Math.round(x * 100) / 100, Math.round(y * 100) / 100];
  };
  return values.map(point);
}

/** The same points as an SVG path. */
export function chartPath(values: number[], width: number, height: number, pad = 8): string {
  return chartPoints(values, width, height, pad)
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.join(' ')}`)
    .join(' ');
}

/** Which point sits under an x position, for a chart drawn by chartPath. */
export function nearestIndex(x: number, width: number, pad: number, count: number): number {
  const step = (width - pad * 2) / Math.max(1, count - 1);
  return Math.max(0, Math.min(count - 1, Math.round((x - pad) / step)));
}

/** How each range is drawn, for the caption under the chart. */
export const CANDLE_LABEL: Record<'24h' | '7d' | '30d' | '1y', string> = {
  '24h': '15-minute candles',
  '7d': '15-minute candles',
  '30d': '1-hour candles',
  '1y': 'daily candles',
};

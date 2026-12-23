/** The first number in a formatted value, `progress` of the way from `from` to its real size. */
export function countAt(value: string, progress: number, from = 0): string {
  const match = value.match(/\d[\d,]*(\.\d+)?/);
  if (!match || progress >= 1) return value;
  const to = Number(match[0].replace(/,/g, ''));
  const decimals = match[1] ? match[1].length - 1 : 0;
  const now = (from + (to - from) * progress).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: match[0].includes(','),
  });
  return value.slice(0, match.index) + now + value.slice(match.index! + match[0].length);
}

export const firstNumber = (value: string) => Number(value.match(/\d[\d,]*(\.\d+)?/)?.[0].replace(/,/g, '') ?? 0);

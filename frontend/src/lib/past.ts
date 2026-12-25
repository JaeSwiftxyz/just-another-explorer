import type { PastMove, PastResponse, PastRow } from './api';
import { flowAmount } from './flow';

const WSOL = 'So11111111111111111111111111111111111111112';
const symbol = ({ token }: PastMove) => (token.mint === WSOL ? 'SOL' : (token.known && token.symbol) || 'unverified token');

const side = (moves: PastMove[]) => {
  const list = [...moves].sort((a, b) => Number(b.token.known) - Number(a.token.known));
  const text = list.slice(0, 2).map((m) => `${flowAmount(Number(m.amount))} ${symbol(m)}`).join(' and ');
  return list.length > 2 ? `${text} and ${list.length - 2} more` : text;
};

export function pastLine(row: PastRow): string {
  switch (row.kind) {
    case 'swap':
      return `Swapped ${side(row.out)} for ${side(row.in)}`;
    case 'in':
      return `Received ${side(row.in)}`;
    case 'out':
      return `Sent ${side(row.out)}`;
    case 'failed':
      return `Failed${row.app ? `: ${row.app}` : ''}`;
    default:
      return `Used ${row.app || 'an app'}, no money moved`;
  }
}

/** Quotes a cell, and stops a spreadsheet from running text that looks like a formula. */
function cell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) && Number.isNaN(Number(value)) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

const TYPE: Record<PastRow['kind'], string> = { swap: 'Swap', in: 'Received', out: 'Sent', app: 'App use', failed: 'Failed' };
const HEAD = ['Time (UTC)', 'Type', 'Sent', 'Sent token', 'Received', 'Received token', 'Fee (SOL)', 'Account deposits (SOL)', 'Other wallet', 'Other wallet name', 'App', 'Transaction ID', 'Sent token address', 'Received token address'];

/** One line per transaction, or more when several tokens moved. The fee is only on the first, so columns can be added up. */
export function pastCsv(rows: PastRow[], names: Record<string, string>): string {
  const lines = rows.flatMap((row) =>
    Array.from({ length: Math.max(1, row.in.length, row.out.length) }, (_, i) => {
      const [out, got] = [row.out[i], row.in[i]];
      return [
        row.time === null ? '' : new Date(row.time * 1000).toISOString().slice(0, 19).replace('T', ' '),
        TYPE[row.kind],
        out?.amount ?? '',
        out ? symbol(out) : '',
        got?.amount ?? '',
        got ? symbol(got) : '',
        i === 0 ? row.fee : '',
        i === 0 ? row.deposits : '',
        row.with,
        names[row.with] ?? '',
        row.app,
        row.signature,
        out?.token.mint ?? '',
        got?.token.mint ?? '',
      ];
    }),
  );
  // the mark at the start makes Excel read it as UTF-8
  return `\uFEFF${[HEAD, ...lines].map((line) => line.map(cell).join(',')).join('\r\n')}\r\n`;
}

/** Reads page after page. Stops early when told to, on an error, or at the limit, and says how far it got. */
export async function readAll(load: (cursor: string) => Promise<PastResponse>, most: number, onPage: (found: number, reached: number | null) => boolean) {
  const rows: PastRow[] = [];
  const names: Record<string, string> = {};
  let reached: number | null = null;
  let cursor: string | null = '';
  let error: unknown = null;
  for (let page = 0; page < most && cursor !== null; page++) {
    try {
      const body: PastResponse = await load(cursor);
      rows.push(...body.rows);
      Object.assign(names, body.names);
      reached = body.reached ?? reached;
      cursor = body.cursor;
    } catch (e) {
      error = e;
      break;
    }
    if (!onPage(rows.length, reached)) break;
  }
  return { rows, names, reached, complete: cursor === null, error };
}

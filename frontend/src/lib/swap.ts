/** Converts a typed decimal amount into the token's raw integer units, or null if it is not a valid amount. */
export function toRawAmount(input: string, decimals: number): string | null {
  const s = input.trim();
  if (!/^\d*\.?\d*$/.test(s) || s === '' || s === '.') return null;
  const [whole = '', frac = ''] = s.split('.');
  if (frac.length > decimals) return null;
  const digits = ((whole || '0') + frac.padEnd(decimals, '0')).replace(/^0+(?=\d)/, '');
  return digits === '' || digits === '0' ? null : digits;
}

/** Raw integer units back to a readable amount with thousands separators and no trailing zeros. */
export function fromRawAmount(raw: string, decimals: number): string {
  if (!/^\d+$/.test(raw)) return raw;
  const padded = raw.padStart(decimals + 1, '0');
  const whole = padded.slice(0, padded.length - decimals).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const frac = padded.slice(padded.length - decimals).replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : whole;
}

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

/** Base58, as Solana writes signatures. */
export function base58(bytes: Uint8Array): string {
  let n = 0n;
  for (const b of bytes) n = (n << 8n) + BigInt(b);
  let out = '';
  while (n > 0n) {
    out = ALPHABET[Number(n % 58n)] + out;
    n /= 58n;
  }
  for (const b of bytes) {
    if (b !== 0) break;
    out = '1' + out;
  }
  return out || '1';
}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/** The most you can swap from a balance: full token balance, or for SOL a little left back for fees. */
export function maxSwapAmount(balance: string, decimals: number, isSol: boolean, reserveSol = 0.01): string | null {
  const raw = toRawAmount(balance, decimals);
  if (!raw) return null;
  const reserve = isSol ? BigInt(Math.round(reserveSol * 10 ** decimals)) : 0n;
  const left = BigInt(raw) - reserve;
  return left > 0n ? fromRawAmount(left.toString(), decimals).replace(/,/g, '') : null;
}

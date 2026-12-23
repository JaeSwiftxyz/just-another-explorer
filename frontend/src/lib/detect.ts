export type IdKind = 'tx' | 'address' | 'block' | 'unknown';

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]+$/;

export function detectId(input: string): { type: IdKind; id: string } {
  const id = input.trim();
  let type: IdKind = 'unknown';
  if (/^\d{1,12}$/.test(id)) type = 'block';
  else if (BASE58.test(id)) {
    if (id.length >= 86 && id.length <= 90) type = 'tx';
    else if (id.length >= 32 && id.length <= 44) type = 'address';
  }
  return { type, id };
}

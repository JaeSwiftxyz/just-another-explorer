import { expect, test } from 'vitest';
import { encodeGif } from './gif';

/** Reads back the picture data of a one-frame GIF, the way a viewer does. */
function decode(gif: Uint8Array): number[] {
  let at = 13 + 768 + 19 + 8 + 10;
  expect(gif[at++]).toBe(8);
  const bytes: number[] = [];
  while (gif[at]) {
    bytes.push(...gif.slice(at + 1, at + 1 + gif[at]));
    at += gif[at] + 1;
  }
  expect(gif[at + 1]).toBe(0x3b);
  const out: number[] = [];
  let table: number[][] = [];
  let size = 9;
  let before: number[] | null = null;
  for (let bit = 0; ; ) {
    let code = 0;
    for (let i = 0; i < size; i++, bit++) code |= ((bytes[bit >> 3] >> (bit & 7)) & 1) << i;
    if (code === 257) return out;
    if (code === 256) {
      table = Array.from({ length: 258 }, (_, i) => [i]);
      size = 9;
      before = null;
      continue;
    }
    const entry: number[] = table[code] ?? [...before!, before![0]];
    for (const v of entry) out.push(v);
    if (before && table.length < 4096) table.push([...before, entry[0]]);
    if (table.length === 1 << size && size < 12) size++;
    before = entry;
  }
}

test('a GIF decodes to the pixels that went in, past the point where its code table fills up', () => {
  const noise = Uint8Array.from({ length: 30000 }, (_, i) => (i * i * 31 + (i >> 3)) % 251);
  for (const pixels of [Uint8Array.from([7]), new Uint8Array(30000), noise]) {
    const gif = encodeGif(pixels.length, 1, [[1, 2, 3]], [{ x: 0, y: 0, width: pixels.length, height: 1, delay: 10, pixels }]);
    expect(decode(gif)).toEqual([...pixels]);
  }
});

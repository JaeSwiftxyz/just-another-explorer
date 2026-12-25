export interface GifFrame {
  x: number;
  y: number;
  width: number;
  height: number;
  /** hundredths of a second */
  delay: number;
  /** one palette index per pixel */
  pixels: Uint8Array;
}

const word = (n: number) => [n & 255, n >> 8];

function lzw(pixels: Uint8Array, out: number[]): void {
  const table = new Map<number, number>();
  let block: number[] = [];
  let bits = 0;
  let held = 0;
  let size = 9;
  let next = 258;
  const flush = () => {
    if (block.length) out.push(block.length, ...block);
    block = [];
  };
  const emit = (code: number) => {
    bits |= code << held;
    held += size;
    while (held >= 8) {
      block.push(bits & 255);
      if (block.length === 255) flush();
      bits >>>= 8;
      held -= 8;
    }
  };
  out.push(8);
  emit(256);
  let run = pixels[0];
  for (let i = 1; i < pixels.length; i++) {
    const key = (run << 8) | pixels[i];
    const known = table.get(key);
    if (known !== undefined) {
      run = known;
      continue;
    }
    emit(run);
    if (next === 4096) {
      emit(256);
      table.clear();
      next = 258;
      size = 9;
    } else {
      if (next === 1 << size) size++;
      table.set(key, next++);
    }
    run = pixels[i];
  }
  emit(run);
  emit(257);
  if (held > 0) block.push(bits & 255);
  flush();
  out.push(0);
}

/** An animated GIF that loops for ever. `palette` holds up to 256 [r, g, b] colours. */
export function encodeGif(width: number, height: number, palette: number[][], frames: GifFrame[]): Uint8Array<ArrayBuffer> {
  const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
  const out = [...ascii('GIF89a'), ...word(width), ...word(height), 0xf7, 0, 0];
  for (let i = 0; i < 256; i++) out.push(...(palette[i] ?? [0, 0, 0]));
  out.push(0x21, 0xff, 11, ...ascii('NETSCAPE2.0'), 3, 1, 0, 0, 0);
  for (const f of frames) {
    out.push(0x21, 0xf9, 4, 4, ...word(f.delay), 0, 0, 0x2c, ...word(f.x), ...word(f.y), ...word(f.width), ...word(f.height), 0);
    lzw(f.pixels, out);
  }
  out.push(0x3b);
  return new Uint8Array(out);
}

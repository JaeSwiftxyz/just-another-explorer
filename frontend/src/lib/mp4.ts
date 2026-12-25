/** Writes an MP4 from pictures and sound that are already encoded: H.264 frames and AAC packets. */

export interface VideoChunk {
  data: Uint8Array;
  time: number; // microseconds, when it is shown
  key: boolean;
}

const enc = new TextEncoder();
const join = (parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};
const u8 = (...v: number[]) => Uint8Array.from(v);
const u16 = (...v: number[]) => u8(...v.flatMap((n) => [(n >> 8) & 255, n & 255]));
const u32 = (...v: number[]) => {
  const out = new DataView(new ArrayBuffer(v.length * 4));
  v.forEach((n, i) => out.setUint32(i * 4, n >>> 0));
  return new Uint8Array(out.buffer);
};
const box = (name: string, ...parts: Uint8Array[]) => {
  const body = join(parts);
  return join([u32(body.length + 8), enc.encode(name), body]);
};
const list = (name: string, rows: number[][]) => box(name, u32(0, rows.length), u32(...rows.flat()));
const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);

/** Splits an .aac file into its packets. Every packet in the file starts with its own 7 byte header. */
export function aacPackets(file: Uint8Array): { rate: number; channels: number; config: Uint8Array; packets: Uint8Array[] } {
  const packets: Uint8Array[] = [];
  const index = (file[2] >> 2) & 15;
  const channels = ((file[2] & 1) << 2) | (file[3] >> 6);
  const kind = (file[2] >> 6) + 1;
  for (let at = 0; at + 7 <= file.length; ) {
    if (file[at] !== 0xff || (file[at + 1] & 0xf0) !== 0xf0) throw new Error('not an AAC file');
    const size = ((file[at + 3] & 3) << 11) | (file[at + 4] << 3) | (file[at + 5] >> 5);
    packets.push(file.subarray(at + (file[at + 1] & 1 ? 7 : 9), at + size));
    at += size;
  }
  return { rate: [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000][index], channels, config: u8((kind << 3) | (index >> 1), ((index & 1) << 7) | (channels << 3)), packets };
}

interface Track {
  sizes: number[];
  bytes: Uint8Array[];
  perChunk: number;
}

export function mp4({ width, height, fps, avcC, frames, sound }: { width: number; height: number; fps: number; avcC: Uint8Array; frames: VideoChunk[]; sound: ReturnType<typeof aacPackets> }): Uint8Array {
  const TICK = 1000; // video ticks per frame
  const scale = fps * TICK;
  const seconds = frames.length / fps;
  const ms = Math.round(seconds * 1000);
  // encoders may store frames out of order; the shift keeps every "show it later by" positive
  const late = frames.map((f, i) => Math.round((f.time * scale) / 1e6) - i * TICK);
  const shift = Math.max(0, ...late.map((n) => -n));
  const video: Track = { sizes: frames.map((f) => f.data.length), bytes: frames.map((f) => f.data), perChunk: fps };
  const audio: Track = { sizes: sound.packets.map((p) => p.length), bytes: sound.packets, perChunk: Math.round(sound.rate / 1024) };
  const chunks = (t: Track) => Array.from({ length: Math.ceil(t.sizes.length / t.perChunk) }, (_, i) => t.bytes.slice(i * t.perChunk, (i + 1) * t.perChunk));
  const both = [chunks(video), chunks(audio)];

  const table = (t: Track, offsets: number[], entry: Uint8Array, each: number, extra: Uint8Array[] = []) => {
    const rest = t.sizes.length % t.perChunk;
    const full = Math.floor(t.sizes.length / t.perChunk);
    const runs = [...(full ? [[1, t.perChunk, 1]] : []), ...(rest ? [[full + 1, rest, 1]] : [])];
    return box('stbl', box('stsd', u32(0, 1), entry), list('stts', [[t.sizes.length, each]]), ...extra, list('stsc', runs), box('stsz', u32(0, 0, t.sizes.length), u32(...t.sizes)), list('stco', offsets.map((o) => [o])));
  };
  const track = (id: number, kind: 'vide' | 'soun', timescale: number, length: number, start: number, head: Uint8Array, stbl: Uint8Array) =>
    box('trak',
      box('tkhd', u32(3, 0, 0, id, 0, ms, 0, 0), u16(0, 0, kind === 'soun' ? 0x100 : 0, 0), MATRIX, u32(kind === 'vide' ? width << 16 : 0, kind === 'vide' ? height << 16 : 0)),
      box('edts', box('elst', u32(0, 1, ms, start, 0x10000))),
      box('mdia', box('mdhd', u32(0, 0, 0, timescale, length), u16(0x55c4, 0)), box('hdlr', u32(0, 0), enc.encode(kind), u32(0, 0, 0), u8(0)), box('minf', head, box('dinf', box('dref', u32(0, 1), box('url ', u32(1)))), stbl)),
    );
  const avc1 = box('avc1', u32(0), u16(0, 1), u32(0, 0, 0, 0), u16(width, height), u32(0x480000, 0x480000, 0), u16(1), new Uint8Array(32), u16(24, 0xffff), box('avcC', avcC), box('colr', enc.encode('nclx'), u16(1, 1, 1), u8(0)));
  const tag = (id: number, ...body: Uint8Array[]) => join([u8(id, body.reduce((n, b) => n + b.length, 0)), ...body]);
  const esds = box('esds', u32(0), tag(3, u16(2), u8(0), tag(4, u8(0x40, 0x15, 0, 0, 0), u32(256000, 224000), tag(5, sound.config)), tag(6, u8(2))));
  const mp4a = box('mp4a', u32(0), u16(0, 1), u32(0, 0), u16(sound.channels, 16, 0, 0), u32(sound.rate * 65536), esds);

  const head = (offsets: number[][]) =>
    box('moov',
      box('mvhd', u32(0, 0, 0, 1000, ms, 0x10000), u16(0x100, 0), u32(0, 0), MATRIX, u32(0, 0, 0, 0, 0, 0, 3)),
      track(1, 'vide', scale, frames.length * TICK, shift, box('vmhd', u32(1), u16(0, 0, 0, 0)), table(video, offsets[0], avc1, TICK, [
        ...(late.some((n) => n + shift !== 0) ? [list('ctts', late.map((n) => [1, n + shift]))] : []),
        list('stss', frames.flatMap((f, i) => (f.key ? [[i + 1]] : []))),
      ])),
      // an AAC encoder starts with 1024 samples of run-up, which are skipped
      track(2, 'soun', sound.rate, sound.packets.length * 1024, 1024, box('smhd', u32(0, 0)), table(audio, offsets[1], mp4a, 1024)),
    );
  const type = box('ftyp', enc.encode('isom'), u32(512), enc.encode('isomiso2avc1mp41'));
  // the header's own size does not depend on the offsets in it, so measure it once with blanks
  let at = type.length + head(both.map((c) => c.map(() => 0))).length + 8;
  const offsets: number[][] = [[], []];
  const media: Uint8Array[] = [];
  for (let i = 0; i < Math.max(both[0].length, both[1].length); i++) {
    both.forEach((c, n) => {
      if (!c[i]) return;
      offsets[n].push(at);
      for (const part of c[i]) {
        media.push(part);
        at += part.length;
      }
    });
  }
  return join([type, head(offsets), box('mdat', ...media)]);
}

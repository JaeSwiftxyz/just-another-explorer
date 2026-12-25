import hypeSound from '../assets/hype.aac?url';
import roastSound from '../assets/roast.aac?url';
import { createFilm, LAP_SECONDS, type Film } from './lapFilm';
import type { LapMode, LapScript } from './lapScript';
import { aacPackets, mp4, type VideoChunk } from './mp4';

const SOUND = { hype: hypeSound, roast: roastSound };
export const lapSound = async (mode: LapMode) => {
  const res = await fetch(SOUND[mode]);
  if (!res.ok) throw new Error('sound');
  return new Uint8Array(await res.arrayBuffer());
};

export const lapFonts = () => Promise.all(['400 80px "Archivo Black"', '500 40px "IBM Plex Mono"', '800 80px "Plus Jakarta Sans"'].map((f) => document.fonts.load(f)));

const SIZES = [
  { width: 1920, height: 1080, fps: 60, codec: 'avc1.64002a', bitrate: 14_000_000 },
  { width: 1920, height: 1080, fps: 30, codec: 'avc1.640028', bitrate: 10_000_000 },
  { width: 1280, height: 720, fps: 30, codec: 'avc1.4d401f', bitrate: 6_000_000 },
];

export const canMakeVideo = () => typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';

/** Draws every frame, encodes it in the browser and returns a finished MP4. Nothing is uploaded. */
export async function lapVideo(script: LapScript, onProgress: (part: number) => void, stopped: () => boolean): Promise<Blob | null> {
  // phones draw this much more slowly, so they get half the frames
  const wanted = matchMedia('(pointer: coarse)').matches ? SIZES.slice(1) : SIZES;
  let size: (typeof SIZES)[number] | undefined;
  for (const s of wanted) {
    if ((await VideoEncoder.isConfigSupported({ ...s, framerate: s.fps })).supported) {
      size = s;
      break;
    }
  }
  if (!size) throw new Error('no encoder');
  const { width, height, fps } = size;
  const [sound] = await Promise.all([lapSound(script.mode), lapFonts()]);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const film: Film = createFilm();
  const frames: VideoChunk[] = [];
  let avcC: Uint8Array | null = null;
  let broken: unknown = null;
  const encoder = new VideoEncoder({
    output: (chunk, info) => {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      frames.push({ data, time: chunk.timestamp, key: chunk.type === 'key' });
      const about = info?.decoderConfig?.description;
      if (about) avcC = ArrayBuffer.isView(about) ? new Uint8Array(about.buffer, about.byteOffset, about.byteLength).slice() : new Uint8Array(about as ArrayBuffer).slice();
    },
    error: (e) => (broken = e),
  });
  encoder.configure({ codec: size.codec, width, height, bitrate: size.bitrate, framerate: fps, avc: { format: 'avc' } });
  const total = LAP_SECONDS * fps;
  try {
    for (let i = 0; i < total; i++) {
      if (stopped()) return null;
      if (broken) throw broken;
      film(ctx, script, i / fps, fps === 60 ? 8 : 5);
      const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
      encoder.encode(frame, { keyFrame: i % fps === 0 });
      frame.close();
      // let the page breathe, and never pile up more than a few raw frames in memory
      do await new Promise((done) => setTimeout(done, 0));
      while (encoder.encodeQueueSize > 6 && !broken);
      if (i % 6 === 0) onProgress(i / total);
    }
    await encoder.flush();
  } finally {
    if (encoder.state !== 'closed') encoder.close();
  }
  if (broken || !avcC || frames.length !== total) throw broken ?? new Error('incomplete');
  return new Blob([mp4({ width, height, fps, avcC, frames, sound: aacPackets(sound) }) as BlobPart], { type: 'video/mp4' });
}

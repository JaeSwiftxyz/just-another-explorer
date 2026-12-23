const PALETTE = ['#d8ff3e', '#7ad7ff', '#ff9f6b', '#c9a7ff', '#8be28b', '#ffd166'];

// same CRC-32 as PHP's crc32(), so a token keeps its colour across the two
function crc32(text: string): number {
  let crc = ~0;
  for (const byte of new TextEncoder().encode(text)) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ~crc >>> 0;
}

export const monogramColor = (seed: string) => PALETTE[crc32(seed) % PALETTE.length];

export default function Monogram({ text, seed, size = 28 }: { text: string; seed?: string; size?: 20 | 28 | 44 | number }) {
  const letter = Array.from(text)[0]?.toUpperCase() ?? '?';
  return (
    <span
      className="monogram"
      style={{ width: size, height: size, fontSize: size / 2, background: monogramColor(seed || text) }}
      aria-hidden="true"
    >
      {letter}
    </span>
  );
}

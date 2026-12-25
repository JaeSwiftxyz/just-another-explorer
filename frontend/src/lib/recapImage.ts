/** Draws the recap as a 1200x630 picture and saves it. */
export function downloadRecap(title: string, subtitle: string, tiles: [string, string][]): void {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const bg = ctx.createLinearGradient(0, 0, 1200, 630);
  bg.addColorStop(0, '#0b1220');
  bg.addColorStop(1, '#063b2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1200, 630);
  const text = (value: string, x: number, y: number, font: string, color: string, max = 1080) => {
    ctx.font = `${font} system-ui, -apple-system, sans-serif`;
    ctx.fillStyle = color;
    ctx.fillText(value, x, y, max);
  };
  text(title, 60, 100, '800 52px', '#ffffff');
  text(subtitle, 60, 146, '400 28px', '#94a3b8');
  tiles.forEach(([label, value], i) => {
    const x = 60 + (i % 3) * 370;
    const y = 200 + Math.floor(i / 3) * 170;
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fillRect(x, y, 340, 140);
    text(label, x + 24, y + 46, '400 24px', '#94a3b8', 300);
    text(value, x + 24, y + 106, '700 44px', '#34d399', 300);
  });
  text('Just Another Explorer · justanotherexplorer.com', 60, 585, '600 26px', '#e2e8f0');
  canvas.toBlob((blob) => {
    if (!blob) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });
}

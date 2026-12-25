import { motion } from 'motion/react';
import { useEffect, useRef, type PointerEvent } from 'react';
import type { LapProgress } from '../lib/api';
import { stillMotion } from '../lib/motion';
import { CARD_H, CARD_W, cardFonts, drawCard, type TradeCard } from '../lib/tradeCard';

/** Face down while the wallet is being read, then turns over. Tilts and shines under the pointer. */
export default function TradingCard({ card, progress }: { card: TradeCard | null; progress: LapProgress | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const tilt = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!card || !ctx) return;
    let frame = 0;
    let live = true;
    const still = stillMotion();
    void cardFonts().catch(() => {}).then(() => {
      if (!live) return;
      const from = performance.now();
      const step = () => {
        ctx.clearRect(0, 0, CARD_W, CARD_H);
        drawCard(ctx, card, still ? 3 : (performance.now() - from) / 1000);
        if (!still) frame = requestAnimationFrame(step);
      };
      step();
    });
    return () => {
      live = false;
      cancelAnimationFrame(frame);
    };
  }, [card]);

  const move = (e: PointerEvent) => {
    const at = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - at.left) / at.width;
    const y = (e.clientY - at.top) / at.height;
    for (const [name, value] of [['--x', `${x * 100}%`], ['--y', `${y * 100}%`], ['--turn', `${(x - 0.5) * 18}deg`], ['--lean', `${(0.5 - y) * 14}deg`]]) tilt.current?.style.setProperty(name, value);
  };
  const leave = () => ['--turn', '--lean'].forEach((name) => tilt.current?.style.setProperty(name, '0deg'));

  return (
    <div className="trade-card" onPointerMove={move} onPointerLeave={leave}>
      <div className="trade-tilt" ref={tilt}>
        <motion.div className="trade-turn" initial={false} animate={{ rotateY: card ? 0 : 180 }} transition={{ duration: 0.9, ease: [0.2, 0.9, 0.25, 1] }}>
          <div className={`trade-front ${card?.rarity.toLowerCase() ?? ''}`}>
            <canvas
              ref={canvas}
              width={CARD_W}
              height={CARD_H}
              role="img"
              aria-label={card ? `${card.name}, the ${card.animal}, ${card.rarity}. ${card.line} ${card.stats.map((s) => `${s.label}: ${s.text}`).join(', ')}.` : ''}
            />
            <i aria-hidden="true" />
          </div>
          <div className="trade-back" role="status" aria-hidden={!!card}>
            {!card && (
              <p>
                <strong>{(progress?.read ?? 0).toLocaleString('en-US')}</strong>
                transactions read
              </p>
            )}
          </div>
        </motion.div>
      </div>
    </div>
  );
}

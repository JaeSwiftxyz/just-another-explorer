import { motion, useInView, useReducedMotion } from 'motion/react';
import { useRef } from 'react';
import { Link } from 'react-router-dom';
import type { Connection } from '../lib/api';
import { useNicknames } from '../lib/nicknames';
import { shortId } from '../lib/format';

const tone = (c: Connection) => (c.sent && c.received ? 'var(--wallet)' : c.sent ? 'var(--down)' : 'var(--up)');

export default function Connections({ peers }: { peers: Connection[] }) {
  const nicknames = useNicknames();
  const ref = useRef<SVGSVGElement>(null);
  const inView = useInView(ref);
  const still = useReducedMotion();
  const moving = inView && !still;
  if (peers.length === 0) return <p className="muted small">No transfers with other wallets in these transactions.</p>;
  return (
    <>
      <svg ref={ref} className="connections" viewBox="0 0 600 340" role="group" aria-label="Wallets this one sends to and receives from">
        {peers.map((peer, i) => {
          const angle = (i / peers.length) * Math.PI * 2 - Math.PI / 2;
          const x = 300 + Math.cos(angle) * 220;
          const y = 170 + Math.sin(angle) * 130;
          const label = nicknames[peer.address] ?? (peer.name || shortId(peer.address));
          return (
            <g key={peer.address}>
              <motion.line
                x1={300}
                y1={170}
                x2={x}
                y2={y}
                stroke={tone(peer)}
                strokeWidth={Math.min(8, 1.5 + peer.sent + peer.received)}
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.6, delay: i * 0.08 }}
              />
              {moving &&
                [peer.sent > 0 && 'sent', peer.received > 0 && 'received'].map(
                  (way) =>
                    way && (
                      <motion.circle
                        key={way}
                        r={6}
                        className="connection-coin"
                        fill={way === 'sent' ? 'var(--down)' : 'var(--up)'}
                        initial={{ opacity: 0 }}
                        animate={{ cx: way === 'sent' ? [300, x] : [x, 300], cy: way === 'sent' ? [170, y] : [y, 170], opacity: [0, 1, 1, 0] }}
                        transition={{ duration: 2.2, delay: 0.7 + i * 0.23 + (way === 'sent' ? 0 : 1.1), repeat: Infinity, repeatDelay: 0.6, ease: 'easeInOut' }}
                      />
                    ),
                )}
              <Link to={`/address/${peer.address}`}>
                <title>{`${label}: sent ${peer.sent} times, received ${peer.received} times`}</title>
                <circle cx={x} cy={y} r={14} fill={tone(peer)} />
                <text x={x} y={y > 170 ? y + 30 : y - 22} textAnchor="middle">
                  {label}
                </text>
              </Link>
            </g>
          );
        })}
        <circle cx={300} cy={170} r={26} fill="var(--accent)" />
        <text x={300} y={214} textAnchor="middle">
          this wallet
        </text>
      </svg>
      <p className="muted small">
        <span style={{ color: 'var(--down)' }}>●</span> sent to <span style={{ color: 'var(--up)' }}>●</span> received from{' '}
        <span style={{ color: 'var(--wallet)' }}>●</span> both. The dots travel the way the money went. Thicker lines mean more transfers.
      </p>
    </>
  );
}

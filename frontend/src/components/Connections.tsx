import { motion } from 'motion/react';
import { Link } from 'react-router-dom';
import type { Connection } from '../lib/api';
import { useNicknames } from '../lib/nicknames';
import { shortId } from '../lib/format';

const tone = (c: Connection) => (c.sent && c.received ? 'var(--accent)' : c.sent ? 'var(--down)' : 'var(--up)');

export default function Connections({ peers }: { peers: Connection[] }) {
  const nicknames = useNicknames();
  if (peers.length === 0) return <p className="muted small">No transfers with other wallets in these transactions.</p>;
  return (
    <>
      <h3 className="label">Wallet connections</h3>
      <svg className="connections" viewBox="0 0 600 340" role="group" aria-label="Wallets this one sends to and receives from">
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
        <span style={{ color: 'var(--accent)' }}>●</span> both. Thicker lines mean more transfers.
      </p>
    </>
  );
}

import { Link } from 'react-router-dom';
import type { Flag } from '../lib/api';

const MARK = { bad: '!', warn: '!', info: 'i' } as const;

/** Warnings, worst first. A signature links to the transaction, an address to its page. */
export default function FlagList({ flags }: { flags: (Omit<Flag, 'address'> & { address?: string; signature?: string })[] }) {
  return (
    <ul className="flag-list">
      {flags.map((f) => (
        <li key={f.title + (f.address ?? f.signature)} className={f.level}>
          <span className={`check-mark ${f.level}`} aria-hidden="true">
            {MARK[f.level]}
          </span>
          <span>
            <strong>{f.title}</strong>
            <span className="muted">{f.detail}</span>
            {f.address && (
              <Link to={`/address/${f.address}`} className="hl address mono alert-address">
                {f.address}
              </Link>
            )}
            {f.signature && (
              <Link to={`/tx/${f.signature}`} className="small">
                Open the transaction
              </Link>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

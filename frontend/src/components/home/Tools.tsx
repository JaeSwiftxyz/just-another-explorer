import { Link } from 'react-router-dom';

const TOOLS = [
  ['/check', 'Check before you sign', 'Paste a transaction and see what it would really do.', 'M12 3l7 3v5c0 4.6-3 8.3-7 10-4-1.700-7-5.400-7-10V6zM9 12l2.200 2.200L15.500 10'],
  ['/compare', 'Compare two wallets', 'Balances side by side, and whether they ever paid each other.', 'M4 8h13m-3.500-3.500L17 8l-3.500 3.500M20 16H7m3.500-3.500L7 16l3.500 3.500'],
  ['/watchlist', 'Wallet alerts', 'A notification when a wallet you watch moves money.', 'M6 10a6 6 0 0 1 12 0c0 5 2 6 2 7H4c0-1 2-2 2-7M10 20.500h4'],
] as const;

export default function Tools() {
  return (
    <section className="home-section" aria-labelledby="tools-heading">
      <h2 id="tools-heading" className="label">
        Tools
      </h2>
      <ul className="tiles tools">
        {TOOLS.map(([to, title, body, icon]) => (
          <li key={to}>
            <Link to={to} className="neu-raised tile">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={icon} />
              </svg>
              <strong>{title}</strong>
              <span className="muted small">{body}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

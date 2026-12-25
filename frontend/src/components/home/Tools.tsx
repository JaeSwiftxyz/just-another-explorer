import { Link } from 'react-router-dom';

const TOOLS = [
  ['/scam-check', 'Is this a scam?', 'Paste a token, wallet or transaction and see every warning sign.', 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l4.500 4.500M11 7.500v4M11 14.200v.100'],
  ['/clean', 'Clean my wallet', 'Get a rent refund, free SOL from empty accounts and remove old permissions. 0 fee.', 'M14 4 9.500 11.500M7 11l7 4-3 5.500c-3-.500-6-2-8-4.500 2 0 3.500-1.500 4-5zM18 6v3M16.500 7.500h3M19 13v2M18 14h2'],
  ['/hacked', 'I’ve been hacked', 'What to do first, where the money went, and a report to send.', 'M12 3.500 21 19H3zM12 9.500v4.500M12 16.500v.100'],
  ['/whales', 'Whale feed', 'Big transfers as they happen, in plain English.', 'M3 13c0 4 3.500 6 8 6 5 0 8-3 8-7M3 13c2 0 3.500-1 5-1 3 0 4 2 7 2 2 0 3.500-.800 4-2M19 12c0-2-1.500-3-3-3.500M19 12c0-2 1-3 2.500-3.500M8 15.500v.100'],
  ['/stocks', 'Stock tokens, explained', 'What you really own, and how far the price is from the real share.', 'M4 19V5M4 19h16M7.500 14.500l3.500-4 3 2.500 5-6.500M15.500 6.500H19V10'],
  ['/city', 'Just Another Solana City', 'Solana as a living street. Blocks are buses, transactions are people.', 'M3.500 20V9l5-3v14M8.500 20V4h7v16M15.500 20v-9l5 2.500V20M2.500 20h19M11 8h2M11 12h2M11 16h2'],
  ['/card', 'Just Another Trading Card', 'Turn any wallet into a card, then play it against another.', 'M5 5.500l8-2 3.200 13-8 2zM16 7l4 1.200-3.200 11.500-4.500-1.200'],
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

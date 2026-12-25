import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { TokenView } from '../lib/api';
import { shortId } from '../lib/format';
import Monogram from './Monogram';

export default function TokenBadge({ token, amount, size = 20 }: { token: TokenView; amount?: string; size?: 20 | 44 }) {
  const [broken, setBroken] = useState<string | null>(null);
  return (
    <Link to={`/token/${token.mint}`} className="token-badge">
      {token.logo && token.logo !== broken ? (
        <img src={token.logo} alt="" width={size} height={size} className="token-logo" onError={() => setBroken(token.logo)} />
      ) : (
        <Monogram text={token.symbol || token.mint} seed={token.mint} size={size} />
      )}
      {amount && <span className="token-amount">{amount}</span>}
      {token.known && (
        <>
          <strong>{token.symbol}</strong>
          {token.name.toLowerCase() !== token.symbol.toLowerCase() && <span className="muted">{token.name}</span>}
        </>
      )}
      <span className="muted mono">{shortId(token.mint)}</span>
    </Link>
  );
}

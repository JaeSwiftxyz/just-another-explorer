import { Link } from 'react-router-dom';
import type { AddressResponse } from '../lib/api';
import { shortId } from '../lib/format';

export default function WalletHealth({ address, names }: { address: AddressResponse; names: Record<string, string> }) {
  const { permissions, empty_accounts: empty } = address;
  return (
    <section className="neu-raised card health" aria-labelledby="health-heading">
      <h2 id="health-heading" className="label">
        Wallet check
      </h2>
      <h3>Token approvals</h3>
      {permissions.length === 0 ? (
        <p>No token approvals found — no program is allowed to spend tokens from this wallet.</p>
      ) : (
        <>
          <p>
            <strong>
              {permissions.length} permission{permissions.length === 1 ? '' : 's'}
            </strong>{' '}
            let another address spend tokens from this wallet. Remove any you do not recognise.
          </p>
          <ul className="rows">
            {permissions.map((p) => (
              <li key={p.account} className="row">
                <span className="check-mark warn" aria-hidden="true">
                  !
                </span>
                <Link to={`/address/${p.delegate}`} className="hl address small">
                  {names[p.delegate] ?? shortId(p.delegate)}
                </Link>
                <span>
                  can spend up to {p.amount} {(p.token.known && p.token.symbol) || shortId(p.mint)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="muted small">
        This checks token delegates only. It does not prove a wallet is safe. <Link to="/learn/token-permissions">What are these?</Link>
      </p>

      <h3>Locked SOL</h3>
      {empty.count === 0 ? (
        <p>No empty token accounts.</p>
      ) : (
        <p>
          <strong>
            {empty.count} empty token account{empty.count === 1 ? '' : 's'}
          </strong>{' '}
          hold <strong className="locked">{empty.sol} SOL</strong> in deposits that closing them would return.
        </p>
      )}
      <p className="muted small">
        Older accounts may be due a rent refund too. <Link to="/learn/reclaim-locked-sol">How it works</Link>
      </p>
      <p className="health-actions">
        <Link to={`/clean/${address.id}`} className={empty.count > 0 || permissions.length > 0 ? 'button primary' : 'button'}>
          Clean this wallet
        </Link>
        <Link to={`/hacked/${address.id}`} className="button">
          Money missing?
        </Link>
      </p>
    </section>
  );
}

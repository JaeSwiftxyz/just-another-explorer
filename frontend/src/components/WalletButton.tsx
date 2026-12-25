import { useConnect, useDisconnect, useWallets } from '@wallet-standard/react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { UiWallet } from '@wallet-standard/ui';
import { shortId } from '../lib/format';
import { solanaWallets } from '../lib/wallets';

function WalletOption({ wallet, onDone }: { wallet: UiWallet; onDone: () => void }) {
  const [connecting, connect] = useConnect(wallet);
  const icon = typeof wallet.icon === 'string' ? wallet.icon : '';
  return (
    <button
      type="button"
      className="wallet-option"
      disabled={connecting}
      onClick={async () => {
        try {
          await connect();
          onDone();
        } catch {
          // user rejected or the wallet failed; keep the dialog open
        }
      }}
    >
      {icon && <img src={icon} alt="" width={22} height={22} />}
      <span>{wallet.name}</span>
      <span className="muted small">{connecting ? 'Check your wallet…' : 'Connect'}</span>
    </button>
  );
}

function DisconnectButton({ wallet }: { wallet: UiWallet }) {
  const [disconnecting, disconnect] = useDisconnect(wallet);
  return (
    <button
      type="button"
      className="button icon"
      disabled={disconnecting}
      onClick={() => void disconnect()}
      aria-label="Disconnect wallet"
      title="Disconnect wallet"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3v8M7.2 6.6a8 8 0 1 0 9.6 0" />
      </svg>
    </button>
  );
}

export default function WalletButton() {
  const wallets = solanaWallets(useWallets());
  const [open, setOpen] = useState(false);
  const connected = wallets.find((wallet) => wallet.accounts.length > 0) ?? null;

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  if (connected) {
    const address = connected.accounts[0].address;
    return (
      <div className="wallet-connected">
        <Link to={`/address/${address}`} className="button wallet-link" title={address}>
          <span className="dot" style={{ background: 'var(--up)' }} aria-hidden="true" />
          <span>My wallet</span>
          <span className="mono">{shortId(address)}</span>
        </Link>
        {connected.features.includes('standard:disconnect') && <DisconnectButton wallet={connected} />}
      </div>
    );
  }

  return (
    <>
      <button type="button" className="button primary" onClick={() => setOpen(true)}>
        Connect wallet
      </button>
      {open && (
        <div className="wallet-backdrop" role="presentation" onClick={() => setOpen(false)}>
          <div
            className="wallet-dialog neu-raised"
            role="dialog"
            aria-modal="true"
            aria-label="Connect a Solana wallet"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="wallet-dialog-head">
              <h2>Connect a wallet</h2>
              <button type="button" className="button icon" aria-label="Close" onClick={() => setOpen(false)}>
                ✕
              </button>
            </div>
            {wallets.length === 0 ? (
              <p className="muted">
                No Wallet Standard wallet detected. Install Phantom, Solflare, Backpack, Jupiter or another Solana wallet and reload.
              </p>
            ) : (
              <div className="wallet-list">
                {wallets.map((wallet) => (
                  <WalletOption key={wallet.name} wallet={wallet} onDone={() => setOpen(false)} />
                ))}
              </div>
            )}
            <p className="muted small">Connecting only shares your address. Nothing moves unless you press a button on Swap or Clean my wallet and approve it in your wallet.</p>
          </div>
        </div>
      )}
    </>
  );
}

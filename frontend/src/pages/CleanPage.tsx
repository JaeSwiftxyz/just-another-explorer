import { useWallets } from '@wallet-standard/react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import CountUp from '../components/CountUp';
import ErrorPanel from '../components/ErrorPanel';
import PageTransition from '../components/PageTransition';
import Skeleton from '../components/Skeleton';
import TokenBadge from '../components/TokenBadge';
import WalletButton from '../components/WalletButton';
import { ApiRequestError, apiErrorMessage, buildClean, fetchClean, type CleanItem } from '../lib/api';
import { shortId } from '../lib/format';
import { useNicknames } from '../lib/nicknames';
import { useFetch } from '../lib/useFetch';
import { usePageMeta } from '../lib/usePageMeta';
import { canSign, signAndSend, solanaWallets, walletRefused } from '../lib/wallets';

function Pickable({ item, on, toggle, names }: { item: CleanItem; on: boolean; toggle: () => void; names: Record<string, string> }) {
  return (
    <motion.li layout exit={{ opacity: 0, x: 80, transition: { duration: 0.35 } }}>
      <label className="clean-item">
        <input type="checkbox" checked={on} onChange={toggle} />
        <TokenBadge token={item.token} />
        <span className="amount">
          {item.do !== 'revoke' ? <strong className="perp-up">+{item.sol} SOL</strong> : <span>{names[item.delegate] ?? (item.delegate_name || shortId(item.delegate))} can spend it</span>}
        </span>
      </label>
    </motion.li>
  );
}

function Cleaner({ owner }: { owner: string }) {
  const account = solanaWallets(useWallets()).flatMap((w) => w.accounts).find((a) => a.address === owner) ?? null;
  const { data, error, reload } = useFetch(() => fetchClean(owner), [owner]);
  const names = useNicknames();
  const [skipped, setSkipped] = useState<string[]>([]);
  const [done, setDone] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState('');
  const [sent, setSent] = useState('');
  if (error) return <ErrorPanel error={error} onRetry={reload} />;
  if (!data) return <Skeleton lines={5} />;

  const items = data.items.filter((i) => !done.includes(i.key));
  const picked = items.filter((i) => !skipped.includes(i.key));
  const batch = picked.slice(0, data.batch);
  const sol = (list: CleanItem[]) => list.reduce((n, i) => n + Number(i.sol), 0).toLocaleString('en-US', { maximumFractionDigits: 6 });
  const toggle = (id: string) => setSkipped((s) => (s.includes(id) ? s.filter((v) => v !== id) : [...s, id]));

  async function clean() {
    if (!account) return;
    setPending(true);
    setProblem('');
    setSent('');
    try {
      const built = await buildClean(owner, batch.map((i) => i.key));
      setSent(await signAndSend(account, built.transaction));
      setDone((d) => [...d, ...built.items]);
    } catch (e) {
      setProblem(e instanceof ApiRequestError ? apiErrorMessage(e.code, e.status) : walletRefused(e) ? 'You cancelled it in your wallet. Nothing changed.' : 'The wallet did not finish. Check its history before trying again.');
    }
    setPending(false);
  }

  const group = (kind: CleanItem['do'], title: string, text: string) => {
    const list = items.filter((i) => i.do === kind);
    return (
      list.length > 0 && (
        <section className="neu-raised card">
          <h2 className="label">
            {title} ({list.length})
          </h2>
          <p>{text}</p>
          <ul className="clean-list">
            <AnimatePresence>
              {list.map((i) => (
                <Pickable key={i.key} item={i} on={!skipped.includes(i.key)} toggle={() => toggle(i.key)} names={names} />
              ))}
            </AnimatePresence>
          </ul>
        </section>
      )
    );
  };

  return (
    <>
      <section className="neu-raised card clean-total" aria-live="polite">
        <p className="muted">{items.length === 0 ? (done.length > 0 ? 'On its way back to you' : 'Nothing to clean') : 'You could get back'}</p>
        <strong>{data.items.length === 0 ? 'Already tidy' : <CountUp value={`${sol(items.length > 0 ? items : data.items)} SOL`} />}</strong>
        {items.length > 0 && (
          <p className="muted small">
            From wallet <Link to={`/address/${owner}`}>{names[owner] ?? shortId(owner)}</Link>
            {data.total > data.items.length && `. Showing the first ${data.items.length} of ${data.total} items`}
          </p>
        )}
        {items.length > 0 &&
          (account ? (
            <button type="button" className="button primary" disabled={pending || batch.length === 0 || !canSign(account)} onClick={() => void clean()}>
              {pending ? 'Check your wallet…' : batch.length === 0 ? 'Pick something to clean' : `Clean ${batch.length} item${batch.length === 1 ? '' : 's'}${Number(sol(batch)) > 0 ? ` and get ${sol(batch)} SOL` : ''}`}
            </button>
          ) : (
            <div className="clean-connect">
              <p>Connect this wallet to clean it. Nobody else can.</p>
              <WalletButton />
            </div>
          ))}
        {account && !canSign(account) && <p className="swap-warn">This wallet app cannot sign and send from a website, so it cannot be cleaned here.</p>}
        {picked.length > batch.length && <p className="muted small">Solana fits {data.batch} in one transaction, so you will sign {Math.ceil(picked.length / data.batch)} times.</p>}
        {problem && (
          <p className="swap-warn" role="alert">
            {problem}
          </p>
        )}
        {sent && (
          <p className="swap-success" role="status">
            Sent. <Link to={`/tx/${sent}`}>Open the transaction</Link> to see it confirm, then{' '}
            <button
              type="button"
              className="link-button"
              onClick={() => {
                setDone([]);
                setSent('');
                reload();
              }}
            >
              check again
            </button>
            .
          </p>
        )}
      </section>
      {group('revoke', 'Permissions to remove', 'These addresses can spend your tokens without asking again. Removing one never moves your tokens. If an app you still use needs it, the app will ask again.')}
      {group('close', 'Empty accounts to close', 'Each holds a small deposit of your SOL and no tokens. Closing it returns the deposit to this wallet. If you get that token again, the account is simply opened again.')}
      {group('refund', 'Rent refunds', 'Solana asks for a deposit to hold each token, and it cut that deposit in September and December 2026. These older accounts still hold the old amount. This returns the spare part. Your tokens stay where they are and the accounts stay open.')}
      <section className="neu-raised card">
        <h2 className="label">What you will be signing</h2>
        <p>
          Only “close account”, “withdraw excess lamports” and “revoke” instructions, on the accounts you tick, with every bit of SOL going back to your own wallet. We run it on a Solana node first and do not show it to your wallet if it would fail. Your wallet shows it too: if it says anything is leaving besides the fee, cancel.
        </p>
        <p className="muted small">Our fee is 0. The network fee is about 0.000005 SOL for each signature, plus anything your wallet adds.</p>
      </section>
    </>
  );
}

export default function CleanPage() {
  usePageMeta('Clean my wallet · Just Another Explorer', 'Get rent refunds and SOL locked in empty token accounts, and remove old spending permissions. You sign, our fee is 0.');
  const { id } = useParams();
  const connected = solanaWallets(useWallets()).find((w) => w.accounts.length > 0)?.accounts[0]?.address;
  const owner = id ?? connected;
  return (
    <PageTransition>
      <h1>Clean my wallet</h1>
      <p className="muted swap-intro">Get back SOL from empty accounts and old deposits, and remove old spending permissions. Our fee is 0.</p>
      {owner ? (
        <Cleaner key={owner} owner={owner} />
      ) : (
        <section className="neu-raised card clean-total">
          <p>Connect your wallet to see what can be cleaned. Connecting only shares your address.</p>
          <WalletButton />
        </section>
      )}
    </PageTransition>
  );
}

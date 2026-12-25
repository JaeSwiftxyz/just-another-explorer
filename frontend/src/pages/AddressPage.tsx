import { motion } from 'motion/react';
import { useEffect, useRef } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import AskWallet from '../components/AskWallet';
import ErrorPanel from '../components/ErrorPanel';
import Fields from '../components/Fields';
import LapButtons from '../components/LapButtons';
import LiveWallet from '../components/LiveWallet';
import MoneyTrail from '../components/MoneyTrail';
import Counterparties from '../components/Counterparties';
import PnlPanel from '../components/PnlPanel';
import PortfolioHistory from '../components/PortfolioHistory';
import TimeMachine from '../components/TimeMachine';
import TradingForm from '../components/TradingForm';
import NicknameButton from '../components/NicknameButton';
import TrailBar from '../components/TrailBar';
import WalletHealth from '../components/WalletHealth';
import WalletMix from '../components/WalletMix';
import { applyNicknames, useNicknames } from '../lib/nicknames';
import PageTransition from '../components/PageTransition';
import RecapCard from '../components/RecapCard';
import Warnings from '../components/Warnings';
import Skeleton from '../components/Skeleton';
import StakePanel from '../components/StakePanel';
import StatCard from '../components/StatCard';
import TokenBadge from '../components/TokenBadge';
import WalletNfts from '../components/WalletNfts';
import WalletPositions from '../components/WalletPositions';
import WalletStory from '../components/WalletStory';
import WatchButton from '../components/WatchButton';
import WeekPanel from '../components/WeekPanel';
import { fetchAddress, fetchHistory, fetchPositions, fetchStake, fetchWalletName, type AddressResponse, type PerpPosition, type StakeResponse } from '../lib/api';
import { formatUsd, shortId, timeAgo } from '../lib/format';
import { isName } from '../lib/names';
import { item, stagger } from '../lib/stagger';
import { useFetch } from '../lib/useFetch';
import { usePageMeta } from '../lib/usePageMeta';

function Facts({ address, refresh }: { address: AddressResponse; refresh: () => void }) {
  // loaded after the page, so a slow node never holds up the balances
  const history = useFetch(() => fetchHistory(address.id), [address.id]);
  const positions = useFetch(
    () => (address.executable ? Promise.resolve({ ok: true as const, positions: [] as PerpPosition[], perps_value_usd: 0, errors: {} as Record<string, boolean> }) : fetchPositions(address.id)),
    [address.id, address.executable],
  );
  const stake = useFetch<StakeResponse | null>(() => (address.executable ? Promise.resolve(null) : fetchStake(address.id)), [address.id, address.executable]);
  const ownName = useFetch(() => (address.executable ? Promise.resolve({ ok: true as const, name: '' }) : fetchWalletName(address.id)), [address.id, address.executable]);
  const perpList = positions.data?.positions ?? [];
  const perpValue = positions.data?.perps_value_usd ?? 0;
  const stakeValue = stake.data?.usd ?? 0;
  // wait for positions and stake before showing a total, so the number never appears without them
  const ready = address.executable || ((positions.data !== null || positions.error !== null) && (stake.data !== null || stake.error !== null));
  const portfolio = !ready ? null : address.total_usd === null && perpValue === 0 && stakeValue === 0 ? null : (address.total_usd ?? 0) + perpValue + stakeValue;
  const parts = [stakeValue > 0 && `${formatUsd(stakeValue)} staked`, perpValue > 0 && `${formatUsd(perpValue)} in perps accounts`].filter(Boolean);
  // perps PnL moves with the market, so keep the positions (and the portfolio) fresh while the page is open
  useEffect(() => {
    if (address.executable) return;
    const timer = window.setInterval(() => positions.reload(), 12000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address.id, address.executable]);
  const summaries = history.data?.summaries ?? {};
  const marks = history.data?.marks ?? {};
  const pnls = history.data?.pnl ?? {};
  // unverified tokens are mostly airdropped spam; keep them behind a toggle
  const verified = address.holdings.filter((h) => h.token.known);
  const unverified = address.holdings.filter((h) => !h.token.known);
  const nicknames = useNicknames();
  const label = nicknames[address.id] ?? (address.name || shortId(address.id));
  return (
    <>
      <h1 className="row">
        {!address.executable && <img src="/explorer/assets/logos/wallet.svg" alt="" width={32} height={32} />}
        {address.executable ? 'Program' : 'Wallet'} <span className="mono">{nicknames[address.id] ?? (address.name || shortId(address.id))}</span>
        <NicknameButton address={address.id} />
        <WatchButton kind="address" id={address.id} label={`${address.executable ? 'Program' : 'Wallet'} ${shortId(address.id)}`} />
        {!address.executable && (
          <Link to={`/compare/${address.id}`} className="button watch-button">
            Compare
          </Link>
        )}
      </h1>
      {ownName.data?.name && (
        <p className="sns-name">
          Goes by <strong>{ownName.data.name}</strong> <span className="muted small">a name its owner chose, not proof of who they are</span>
        </p>
      )}
      {(label !== shortId(address.id) || !!ownName.data?.name) && <p className="mono small muted full-address">{address.id}</p>}
      {!address.executable && <LapButtons address={address.id} />}
      {!address.executable && <TrailBar address={address.id} label={label} />}
      <div className="stats wallet-stats">
        {portfolio !== null && (
          <StatCard
            label="Portfolio"
            value={formatUsd(portfolio)}
            sub={stake.error ? 'Staked SOL could not be read' : parts.length > 0 ? `Includes ${parts.join(' and ')}` : address.unpriced > 0 ? `${address.unpriced} unpriced token${address.unpriced === 1 ? '' : 's'} left out` : 'SOL and tokens'}
          />
        )}
        <StatCard
          label="SOL balance"
          value={`${address.sol} SOL`}
          sub={address.sol_usd !== null ? `≈ ${formatUsd(address.sol_usd)}` : undefined}
        />
      </div>

      {!address.executable && (
        <LiveWallet
          key={address.id}
          address={address.id}
          name={label}
          total={portfolio}
          onChange={refresh}
        />
      )}

      <Warnings warnings={[...(address.risk ? [address.risk] : []), ...(history.data?.warnings ?? [])]} />
      {!address.executable && <AskWallet key={`ask-${address.id}`} address={address.id} token={verified.find((h) => h.usd !== null)?.token.symbol ?? 'BONK'} />}
      {!address.executable && <WeekPanel address={address.id} />}
      <WalletPositions positions={perpList} />
      {stake.data && <StakePanel data={stake.data} />}
      {!address.executable && <PortfolioHistory address={address.id} />}
      {!address.executable && <TimeMachine address={address.id} />}
      {ready && !address.executable && (
        <WalletMix
          parts={[
            { name: 'SOL', usd: address.sol_usd ?? 0 },
            { name: 'Staked SOL', usd: stakeValue },
            { name: 'Perps accounts', usd: perpValue },
            ...verified.map((h) => ({ name: h.token.symbol, usd: h.usd ?? 0 })),
          ]}
        />
      )}

      {!address.executable && <PnlPanel address={address.id} />}

      <h2 className="label">Token holdings</h2>
      {address.holdings.length === 0 ? (
        <p className="muted">No token holdings on this address.</p>
      ) : (
        <motion.ul className="neu-raised card rows" {...stagger}>
          <motion.li className="row" variants={item}>
            <Link to="/token/So11111111111111111111111111111111111111112" className="token-badge">
              <img src="/explorer/assets/logos/sol.svg" alt="" width={20} height={20} className="token-logo" />
              <strong>SOL</strong>
              <span className="muted">Solana</span>
            </Link>
            <span className="amount">
              {address.sol}
              {address.sol_usd !== null && <span className="usd"> ≈ {formatUsd(address.sol_usd)}</span>}
            </span>
          </motion.li>
          {verified.map((holding, i) => (
            <motion.li key={i} className="row" variants={item}>
              <TokenBadge token={holding.token} />
              <span className="amount">
                {holding.display}
                {holding.usd !== null && <span className="usd"> ≈ {formatUsd(holding.usd)}</span>}
              </span>
            </motion.li>
          ))}
        </motion.ul>
      )}
      {verified.length === 0 && <p className="muted small">No verified tokens in the top 50 holdings.</p>}
      {unverified.length > 0 && (
        <details className="neu-inset card spam-box">
          <summary>{unverified.length} unverified token{unverified.length === 1 ? '' : 's'} hidden (usually airdropped spam)</summary>
          <ul className="rows">
            {unverified.map((holding, i) => (
              <li key={i} className="row">
                <TokenBadge token={holding.token} />
                <span className="amount muted">{holding.display}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {address.holding_count > 50 && <p className="muted small">Showing 50 of {address.holding_count} holdings.</p>}
      <h2 className="label">Recent transactions</h2>
      {address.recent.length === 0 ? (
        <p className="muted">No recent transactions.</p>
      ) : (
        <motion.ul className="neu-raised card rows" {...stagger}>
          {address.recent.map((tx) => (
            <motion.li key={tx.signature} variants={item}>
              <Link to={`/tx/${tx.signature}`} state={{ wallet: address.id }} className="row tx-row">
                <span className="dot" style={{ background: tx.err ? 'var(--down)' : 'var(--up)' }} aria-hidden="true" />
                <span className="sr-only">{tx.err ? 'Failed' : 'Succeeded'}</span>
                {summaries[tx.signature] && <strong>{applyNicknames(summaries[tx.signature], nicknames)}</strong>}
                <span className="mono">{shortId(tx.signature)}</span>
                <span className="muted small">{timeAgo(tx.time)}</span>
                {tx.memo && <span className="muted small">{tx.memo}</span>}
                {marks[tx.signature] && <span className="tx-mark">{marks[tx.signature]}</span>}
                {pnls[tx.signature] && (
                  <span className={pnls[tx.signature].usd >= 0 ? 'perp-up pnl' : 'perp-down pnl'}>
                    {pnls[tx.signature].usd >= 0 ? '+' : '−'}${Math.abs(pnls[tx.signature].usd).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    {pnls[tx.signature].pct !== null && ` (${pnls[tx.signature].usd >= 0 ? '+' : '−'}${Math.abs(pnls[tx.signature].pct!)}%)`}
                  </span>
                )}
              </Link>
            </motion.li>
          ))}
        </motion.ul>
      )}

      {!address.executable && (
        <p className="past-link">
          <Link to={`/address/${address.id}/history`} className="button">
            Full history, filters and CSV
          </Link>
        </p>
      )}

      {!address.executable && <MoneyTrail address={address.id} />}
      {!address.executable && <Counterparties list={history.data?.counterparties ?? []} names={nicknames} />}
      {!address.executable && <TradingForm trading={history.data?.trading} />}
      {!address.executable && <WalletStory address={address.id} />}
      {!address.executable && <RecapCard address={address.id} />}
      {!address.executable && <WalletNfts address={address.id} />}
      {!address.executable && <WalletHealth address={address} names={nicknames} />}

      <h2 className="label">Account</h2>
      <Fields
        fields={[
          address.owner !== '' && ['Owner program', <span className="mono">{shortId(address.owner)}</span>],
          ['Executable', address.executable ? 'yes, a program' : 'no'],
          ['Data size', `${address.data_len} bytes`],
        ]}
      />
    </>
  );
}

export default function AddressPage() {
  const { id = '' } = useParams();
  // the first load can use the minute-old copy; anything asked for after that wants the newest
  const loaded = useRef('');
  const { data, error, reload } = useFetch(() => {
    const fresh = loaded.current === id;
    loaded.current = id;
    return fetchAddress(id, fresh);
  }, [id]);
  usePageMeta(
    data ? `${data.executable ? 'Program' : 'Wallet'} ${shortId(data.id)} · Just Another Explorer` : 'Address · Just Another Explorer',
    data ? `${data.sol} SOL${data.sol_usd !== null ? ` (${formatUsd(data.sol_usd)})` : ''} · ${data.holding_count} token holdings.` : undefined,
  );
  if (isName(id)) return <Navigate replace to={`/search?q=${encodeURIComponent(id)}`} />;
  if (data?.is_mint) return <Navigate replace to={`/token/${id}`} />;

  return (
    <PageTransition>
      {data ? <Facts address={data} refresh={reload} /> : error ? <ErrorPanel error={error} onRetry={reload} /> : <Skeleton lines={5} />}
    </PageTransition>
  );
}

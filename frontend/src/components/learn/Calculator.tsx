import { useState } from 'react';
import { fetchNetwork } from '../../lib/api';
import { formatUsd } from '../../lib/format';
import type { CalculatorKind } from '../../lib/learn';
import { useFetch } from '../../lib/useFetch';

const num = (value: string, fallback: number) => {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};
const usd = (n: number) => (n >= 0.01 ? formatUsd(n) : `$${n.toPrecision(2)}`);

function Slippage() {
  const [amount, setAmount] = useState('500');
  const [slip, setSlip] = useState('1');
  const a = num(amount, 0);
  const s = Math.min(100, num(slip, 0));
  const worst = a * (1 - s / 100);
  return (
    <>
      <p>
        If you swap <input aria-label="Amount in dollars" type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} /> dollars with a slippage limit of{' '}
        <input aria-label="Slippage percent" type="number" min="0" max="100" step="0.1" value={slip} onChange={(e) => setSlip(e.target.value)} /> %, the worst you should receive is{' '}
        <strong>{usd(worst)}</strong>. That is {usd(a - worst)} less than you asked for.
      </p>
      <p className="muted small">If the price moves further than this, the swap is cancelled instead of filling at a worse rate.</p>
    </>
  );
}

function Fees() {
  const [count, setCount] = useState('1');
  const { data } = useFetch(fetchNetwork, []);
  const n = Math.max(1, Math.round(num(count, 1)));
  const sol = 0.000005 * n;
  const price = data?.sol_price ?? null;
  return (
    <>
      <p>
        <input aria-label="Number of transactions" type="number" min="1" value={count} onChange={(e) => setCount(e.target.value)} /> simple transaction{n === 1 ? '' : 's'} cost{' '}
        <strong>{sol.toFixed(6)} SOL</strong>
        {price !== null && <> (≈ {formatUsd(sol * price)})</>} in base network fees at today’s SOL price.
      </p>
      <p className="muted small">0.000005 SOL per signature is the base fee. Priority fees on a busy day and rent deposits are extra.</p>
    </>
  );
}

function Stake() {
  const [amount, setAmount] = useState('100');
  const [apr, setApr] = useState('7');
  const { data } = useFetch(fetchNetwork, []);
  const a = num(amount, 0);
  const rate = num(apr, 0);
  const reward = (a * rate) / 100;
  const price = data?.sol_price ?? null;
  return (
    <>
      <p>
        If you stake <input aria-label="SOL to stake" type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} /> SOL and it earns{' '}
        <input aria-label="Yearly reward rate percent" type="number" min="0" step="0.1" value={apr} onChange={(e) => setApr(e.target.value)} /> % a year, that is about{' '}
        <strong>{reward.toLocaleString('en-US', { maximumFractionDigits: 2 })} SOL</strong> in a year
        {price !== null && <>, worth about {formatUsd(reward * price)} at today’s price</>}.
      </p>
      <p className="muted small">Reward rates change with the network and your validator takes a commission. This is a what-if, not a promise. The SOL stays in your own stake account.</p>
    </>
  );
}

const TITLES: Record<CalculatorKind, string> = { slippage: 'Try the numbers', fees: 'What does it cost?', stake: 'What would staking earn?' };

export default function LearnCalculator({ kind }: { kind: CalculatorKind }) {
  return (
    <aside className="learn-calc neu-inset" aria-label={TITLES[kind]}>
      <h2 className="label">{TITLES[kind]}</h2>
      {kind === 'slippage' && <Slippage />}
      {kind === 'fees' && <Fees />}
      {kind === 'stake' && <Stake />}
    </aside>
  );
}

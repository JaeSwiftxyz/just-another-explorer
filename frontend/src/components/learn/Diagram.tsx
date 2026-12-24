import type { ReactNode } from 'react';
const A = ({ children }: { children: ReactNode }) => (
  <span className="d-arrow" aria-hidden="true">
    {children}
  </span>
);
const Box = ({ head, sub, tone }: { head: string; sub: string; tone?: 'accent' | 'warn' }) => (
  <span className={tone ? `d-box ${tone}` : 'd-box'}>
    <strong>{head}</strong>
    <span>{sub}</span>
  </span>
);

const DIAGRAMS: Record<string, { label: string; body: ReactNode }> = {
  wallet: {
    label: 'A public address is safe to share and receives funds. A private key or seed phrase signs transactions and must never be shared.',
    body: (
      <>
        <span className="d-row">
          <Box head="Public address" sub="Safe to share. People send you funds here." tone="accent" />
          <A>←</A>
          <Box head="Someone sending you SOL" sub="Uses your address" />
        </span>
        <span className="d-row">
          <Box head="Private key / seed phrase" sub="Never share. It signs for your funds." tone="warn" />
          <A>→</A>
          <Box head="Transaction approved" sub="Only your wallet can do this" />
        </span>
      </>
    ),
  },
  transaction: {
    label: 'A transaction is a list of instructions, signed by the wallet, that either all succeed or change nothing apart from the fee.',
    body: (
      <span className="d-row">
        <Box head="Instructions" sub="Send SOL, swap, call a program" />
        <A>→</A>
        <Box head="Signed by the wallet" sub="Proves it approved" tone="accent" />
        <A>→</A>
        <Box head="All or nothing" sub="Fails → nothing changes, only the fee is paid" tone="warn" />
      </span>
    ),
  },
  blocks: {
    label: 'Blocks arrive about every 0.4 seconds and each one points back to the one before it.',
    body: (
      <span className="d-row">
        <Box head="Block 104" sub="≈ 0.4 s" />
        <A>→</A>
        <Box head="Block 105" sub="≈ 0.4 s" tone="accent" />
        <A>→</A>
        <Box head="Block 106" sub="≈ 0.4 s" />
      </span>
    ),
  },
  epoch: {
    label: 'An epoch is 432,000 slots, about two days. At each boundary, validator schedules, staking changes and rewards are settled.',
    body: (
      <>
        <span className="d-row">
          <Box head="Epoch begins" sub="Stakes and leader schedule update" />
          <A>→</A>
          <Box head="432,000 slots" sub="about two days" tone="accent" />
          <A>→</A>
          <Box head="Next epoch" sub="Rewards paid, changes take effect" />
        </span>
      </>
    ),
  },
  swap: {
    label: 'A swap trades your token against a pool of two tokens, and you receive the other token.',
    body: (
      <span className="d-row">
        <Box head="Your SOL" sub="You send it in" tone="warn" />
        <A>→</A>
        <Box head="Liquidity pool" sub="SOL + USDC, priced by their balance" tone="accent" />
        <A>→</A>
        <Box head="Your USDC" sub="You receive it in the same transaction" />
      </span>
    ),
  },
};

export default function LearnDiagram({ id }: { id: string }) {
  const d = DIAGRAMS[id];
  if (!d) return null;
  return (
    <div className="learn-diagram" role="img" aria-label={d.label}>
      {d.body}
    </div>
  );
}

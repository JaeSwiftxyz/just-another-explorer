import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import ErrorPanel from '../components/ErrorPanel';
import PageTransition from '../components/PageTransition';
import Skeleton from '../components/Skeleton';
import { fetchTx, type TxResponse } from '../lib/api';
import { shortId, utcTime } from '../lib/format';
import { useNicknames } from '../lib/nicknames';
import { bars, receiptOf, type ReceiptLine } from '../lib/receipt';
import { receiptGif } from '../lib/receiptGif';
import { useFetch } from '../lib/useFetch';
import { usePageMeta } from '../lib/usePageMeta';

const TITLE = { payment: 'PAYMENT RECEIPT', swap: 'SWAP RECEIPT', failed: 'NOTHING WAS PAID', empty: 'NO MONEY MOVED' };
const money = (n: number) => (n > 0 && n < 0.01 ? '<$0.01' : `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

function Paper({ tx }: { tx: TxResponse }) {
  const names = { ...tx.names, ...useNicknames() };
  const r = receiptOf(tx);
  const party = (address: string) => (
    <p key={address} className="paper-party">
      {names[address] && <strong>{names[address]}</strong>}
      <span>{address}</span>
    </p>
  );
  const lines = (list: ReceiptLine[]) =>
    list.map((l, i) => (
      <p key={i} className="paper-line">
        <span>{l.text}</span>
        <i aria-hidden="true" />
        <span>{l.usd === null ? 'no price' : money(l.usd)}</span>
      </p>
    ));
  return (
    <article className="paper" aria-label="Receipt">
      <header>
        <p className="paper-brand">JUST ANOTHER EXPLORER</p>
        <h1>{TITLE[r.kind]}</h1>
        <p>{tx.time === null ? 'Time not recorded' : utcTime(tx.time)}</p>
        <p>No. {shortId(tx.id)}</p>
      </header>
      {r.kind === 'failed' && <p>This transaction failed, so no money changed hands. Only the network fee was charged.</p>}
      {r.kind === 'empty' && <p>This transaction succeeded, but it did not move SOL or tokens between wallets.</p>}
      <h2>{r.kind === 'swap' ? 'Wallet' : 'Paid by'}</h2>
      {party(r.from)}
      {r.kind === 'payment' && (
        <>
          <h2>Paid to</h2>
          {r.to.slice(0, 6).map(party)}
          {r.to.length > 6 && <p>and {r.to.length - 6} more</p>}
        </>
      )}
      {r.paid.length > 0 && (
        <>
          <h2>{r.kind === 'swap' ? 'Gave' : 'Amount'}</h2>
          {lines(r.paid)}
        </>
      )}
      {r.got.length > 0 && (
        <>
          <h2>Got</h2>
          {lines(r.got)}
        </>
      )}
      <h2>Network fee</h2>
      <p className="paper-line">
        <span>{tx.fee} SOL</span>
      </p>
      {r.total !== null && r.kind !== 'failed' && (
        <p className="paper-line paper-total">
          <span>{r.kind === 'swap' ? 'SWAPPED' : 'TOTAL'}</span>
          <i aria-hidden="true" />
          <span>{money(r.total)}</span>
        </p>
      )}
      <p className="paper-small">{r.total !== null ? 'US dollar value at the time of payment.' : 'No dollar total: a price from that day was not available.'}</p>
      <p className={tx.success ? 'paper-stamp' : 'paper-stamp failed'}>{tx.success ? 'CONFIRMED' : 'FAILED'}</p>
      <div className="paper-bars" aria-hidden="true">
        {bars(tx.id).map((w, i) => (
          <i key={i} style={{ width: w, marginRight: 1 + ((w * 7 + i) % 3) }} />
        ))}
      </div>
      <p className="paper-small paper-id">{tx.id}</p>
      <p className="paper-small">
        Recorded on the Solana blockchain in slot {tx.slot.toLocaleString('en-US')}. Anyone can check it at justanotherexplorer.com with the number above. It shows which wallets moved money, not who owns them.
      </p>
      <p className="paper-thanks">THANK YOU</p>
    </article>
  );
}

function Printer({ tx }: { tx: TxResponse }) {
  const [run, setRun] = useState(0);
  const [copied, setCopied] = useState(false);
  const [gif, setGif] = useState<'idle' | 'making' | 'failed'>('idle');
  const feed = useRef<HTMLDivElement>(null);
  const saveGif = async () => {
    setGif('making');
    await new Promise((done) => setTimeout(done, 50)); // let the button say so before the work starts
    try {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(await receiptGif(feed.current!.querySelector<HTMLElement>('.paper')!));
      link.download = `receipt-${tx.id.slice(0, 8)}.gif`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      setGif('idle');
    } catch {
      setGif('failed');
    }
  };
  return (
    <>
      <div className="receipt-tools no-print">
        <button type="button" className="button primary" onClick={() => window.print()}>
          Print or save as PDF
        </button>
        <button type="button" className="button" disabled={gif === 'making'} onClick={() => void saveGif()}>
          {gif === 'making' ? 'Making the GIF…' : gif === 'failed' ? 'GIF failed, try again' : 'Download as GIF'}
        </button>
        <button type="button" className="button" onClick={() => void navigator.clipboard.writeText(window.location.href).then(() => setCopied(true))}>
          {copied ? 'Link copied' : 'Copy link'}
        </button>
        <button type="button" className="button" onClick={() => setRun(run + 1)}>
          Watch it print again
        </button>
        <Link to={`/tx/${tx.id}`} className="button">
          Full transaction
        </Link>
      </div>
      <div className="printer">
        <div className="printer-slot no-print" aria-hidden="true">
          <span />
        </div>
        <div className="printer-feed" ref={feed}>
          <div key={run} className="printer-paper">
            <Paper tx={tx} />
          </div>
        </div>
      </div>
    </>
  );
}

export default function ReceiptPage() {
  const { id = '' } = useParams();
  const { data, error, reload } = useFetch(() => fetchTx(id), [id]);
  usePageMeta(`Receipt ${shortId(id)} · Just Another Explorer`, 'A printable receipt for a Solana payment, checked against the blockchain.');
  return <PageTransition>{data ? <Printer tx={data} /> : error ? <ErrorPanel error={error} onRetry={reload} /> : <Skeleton lines={6} />}</PageTransition>;
}

import { motion } from 'motion/react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ErrorPanel from '../components/ErrorPanel';
import FlagList from '../components/FlagList';
import PageTransition from '../components/PageTransition';
import { ApiRequestError, apiErrorMessage, fetchScam, precheck, type PrecheckResponse, type ScamResponse } from '../lib/api';
import { findId } from '../lib/names';
import { shortId } from '../lib/format';
import { item, stagger } from '../lib/stagger';
import { useFetch } from '../lib/useFetch';
import { usePageMeta } from '../lib/usePageMeta';
import { CheckResult } from './CheckPage';

const PATH = { token: '/token/', wallet: '/address/', transaction: '/tx/' };
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function verdict(data: ScamResponse): [string, string] {
  if (data.verdict === 'danger') return [`Stop. ${plural(data.bad, 'serious warning')}`, 'Do not send it money, buy it or connect to anything it points you to until you understand each one.'];
  if (data.verdict === 'careful') return [`Be careful. ${plural(data.warn, 'warning sign')}`, 'None of these proves a scam, but each one is a reason to slow down.'];
  return ['No warning signs found', 'That is not a pass. New scams look clean until they are not, and we can only see what is on the blockchain.'];
}

function Result({ data }: { data: ScamResponse }) {
  const [title, text] = verdict(data);
  const name = data.token?.known ? `${data.token.symbol} (${data.token.name})` : data.name || shortId(data.id);
  return (
    <motion.div {...stagger}>
      <motion.section variants={item} className={`neu-raised card verdict ${data.verdict === 'careful' ? 'unknown' : data.verdict}`} role="status">
        <p className="muted small">
          {data.kind}: <Link to={PATH[data.kind] + data.id}>{name}</Link>
        </p>
        <h2>{title}</h2>
        <p className="verdict-text">{text}</p>
        {data.flags.length > 0 && <FlagList flags={data.flags} />}
      </motion.section>
      <motion.section variants={item} className="neu-raised card" aria-labelledby="looked-heading">
        <h2 id="looked-heading" className="label">
          What we looked at
        </h2>
        <ul className="scam-looked">
          {data.checked.map((c, i) => (
            <motion.li key={c} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 + i * 0.1 }}>
              {c}
            </motion.li>
          ))}
        </ul>
        {data.missed.length > 0 && <p className="swap-warn">We could not read {data.missed.join(' or ')} just now, so this check is incomplete.</p>}
        <p className="muted small">We cannot see websites, messages, promises or who is behind an address. If someone is rushing you, that is a warning sign no scanner can show.</p>
      </motion.section>
    </motion.div>
  );
}

function Looked({ id }: { id: string }) {
  const { data, error, reload } = useFetch(() => fetchScam(id), [id]);
  if (error) return <ErrorPanel error={error} onRetry={reload} />;
  if (data) return <Result data={data} />;
  return (
    <div className="neu-raised card scan" role="status">
      <span className="scan-beam" aria-hidden="true" />
      <p>Checking every sign we know…</p>
    </div>
  );
}

export default function ScamPage() {
  usePageMeta('Scam check · Just Another Explorer', 'Paste a Solana token, wallet or transaction and see every warning sign in one place.');
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [text, setText] = useState(id);
  const [problem, setProblem] = useState('');
  const [preview, setPreview] = useState<PrecheckResponse | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setText(id), [id]);

  async function run(event: FormEvent) {
    event.preventDefault();
    const pasted = text.trim();
    setProblem('');
    setPreview(null);
    const found = await findId(pasted);
    if (found.type === 'address' || found.type === 'tx') return navigate(`/scam-check/${found.id}`);
    if (found.problem) return setProblem(found.problem);
    if (/\.[a-z]{2,}(\/|$)|^https?:/i.test(pasted)) return setProblem('We cannot check websites, and nobody can promise one is safe. Never connect a wallet to a site you reached from a message, an advert or a token you were sent.');
    if (pasted.length < 90) return setProblem('Paste a full token address, wallet address, transaction signature, or a transaction you were asked to sign.');
    // anything longer can only be an unsigned transaction
    setBusy(true);
    try {
      setPreview(await precheck(pasted));
    } catch (e) {
      setProblem(e instanceof ApiRequestError ? apiErrorMessage(e.code, e.status) : 'Something went wrong. Try again.');
    }
    setBusy(false);
  }

  return (
    <PageTransition>
      <h1>Is this a scam?</h1>
      <p className="muted swap-intro">Paste one thing: a token, a wallet, a transaction, or something you were asked to sign. We show every warning sign we can find.</p>
      <form className="neu-raised card tool-form" onSubmit={run}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste it here" aria-label="Token, wallet or transaction to check" autoComplete="off" spellCheck={false} />
        <button type="submit" className="button primary" disabled={busy || text.trim() === ''}>
          {busy ? 'Checking…' : 'Check it'}
        </button>
        <p className="muted small">Never paste a secret key or recovery phrase, here or anywhere.</p>
        {problem && (
          <p className="swap-warn" role="alert">
            {problem}
          </p>
        )}
      </form>
      {preview ? <CheckResult result={preview} /> : id && <Looked id={id} />}
      <p className="muted small">
        Already lost something? <Link to="/hacked">Start here</Link>.
      </p>
    </PageTransition>
  );
}

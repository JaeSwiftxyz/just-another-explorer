import type { CityBlock } from './city';
export class ApiRequestError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string) {
    super(`${code} (${status})`);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
  }
}

export function apiErrorMessage(code: string, status: number): string {
  switch (code) {
    case 'rate-limited':
      return 'Too many lookups just now. Wait a minute and try again.';
    case 'lap-busy':
      return 'A lot of films are being made right now. Try again in a few minutes.';
    case 'not-found':
      return 'Nothing on Solana matches that. Check the id is complete.';
    case 'not-a-transaction':
      return 'That is not a complete Solana transaction. Copy the whole thing and paste it again.';
    case 'cannot-preview':
      return 'A Solana node refused to preview this transaction. Treat that as a reason not to sign it.';
    case 'bad-question':
      return 'Ask a short question about this wallet, up to 200 characters.';
    case 'cannot-read-question':
      return 'I cannot read questions right now. Try again in a few minutes.';
    case 'bad-date':
      return 'Pick a day between March 2020 and today.';
    case 'token-unknown':
      return 'We do not know a verified token with that symbol. Paste its address instead.';
    case 'token-many':
      return 'More than one verified token uses that symbol. Paste the address of the one you mean.';
    case 'bad-with':
      return 'The other wallet needs to be a full Solana address.';
    case 'bad-name':
      return 'That does not look like a name. Names end in .sns.';
    case 'name-not-found':
      return 'Nobody has that name, or it does not point to a wallet.';
    case 'nothing-left':
      return 'No money left this wallet in that transaction.';
    case 'nothing-to-clean':
      return 'Those accounts are already clean. Reload the list.';
    case 'clean-refused':
      return 'A Solana node refused this clean-up, so we did not send it to your wallet. The usual reason is too little SOL for the fee. Add a little, or pick fewer items.';
    case 'unknown':
      return 'Paste a transaction signature, an address, a token mint or a slot number.';
    default:
      return 'A Solana node did not answer. Try again in a moment.';
  }
}

export interface TokenView {
  known: boolean;
  mint: string;
  symbol: string;
  name: string;
  logo: string | null;
}

export interface Sentence {
  text: string;
  error: string | null;
  cached: boolean;
}

export interface InstructionView {
  program: string;
  program_id: string;
  type: string;
  data: string;
  logo: string | null;
}

export interface TokenMove {
  mint: string;
  owner: string;
  amount: string;
  direction: 'in' | 'out';
  token: TokenView;
  usd: number | null;
}

export interface Warning {
  title: string;
  detail: string;
  addresses?: string[];
}

export interface Why {
  title: string;
  detail: string;
  tip: string;
}

export interface TxValue {
  symbol: string;
  mint: string;
  direction: 'in' | 'out';
  amount: string;
  then_usd: number | null;
  now_usd: number | null;
}

export interface Flow {
  from: string;
  to: string;
  mint: string;
  amount: string;
  token: TokenView;
}

export interface Connection {
  address: string;
  name: string;
  sent: number;
  received: number;
}

export interface TickerBlock {
  slot: number;
  tx_count: number;
  time: number | null;
}

export interface Check {
  level: 'ok' | 'info' | 'warn' | 'bad';
  title: string;
  detail: string;
}

export interface StoryStep {
  mint: string;
  symbol: string;
  amount: string;
  direction: 'in' | 'out';
  counterparty: string;
  program: string;
  token: TokenView;
}

export interface StoryMove {
  amount: string;
  symbol: string;
  usd: number | null;
  signature: string;
  time: number | null;
}

export interface StoryResponse {
  funder?: { address: string; name: string; sol: string } | null;
  ok: true;
  since: number | null;
  last: number | null;
  tx_count: number;
  complete: boolean;
  failed: number;
  failed_pct: number;
  active_days: number;
  busiest: { date: string; count: number } | null;
  first_signature: string | null;
  last_signature: string | null;
  sampled: number;
  fees_sol: string;
  fees_usd: number | null;
  swaps: number;
  top_program: string | null;
  tokens_traded: number;
  biggest: StoryMove | null;
  biggest_out: StoryMove | null;
}

export interface NftItem {
  id: string;
  name: string;
  image: string;
  collection: string;
  compressed: boolean;
}
export const fetchNfts = (id: string) => request<{ ok: true; nfts: NftItem[]; total: number }>(`/api/address/${encodeURIComponent(id)}/nfts`);

export interface SwapFee {
  ok: true;
  cu: number;
  lamports: { low: number; medium: number; high: number };
  usd: { low: number | null; medium: number | null; high: number | null };
}
export const fetchSwapFee = (inputMint: string, outputMint: string) =>
  request<SwapFee>(`/api/swap/fee?${new URLSearchParams({ inputMint, outputMint })}`);

export interface PerpPosition {
  venue: string;
  market: string;
  side: string;
  leverage: number | null;
  notional_usd: number | null;
  collateral_usd: number | null;
  entry_price: number | null;
  pnl_usd: number | null;
  time: number;
  key: string;
}
export const fetchPositions = (id: string) =>
  request<{ ok: true; positions: PerpPosition[]; perps_value_usd?: number; errors: Record<string, boolean> }>(`/api/address/${encodeURIComponent(id)}/positions`);

export interface SwapQuote {
  ok: true;
  quoteId: string;
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  minOut: string;
  slippageBps: number;
  priceImpactPct: number;
  routes: { label: string; percent: number }[];
}

export const fetchSwapQuote = (p: { inputMint: string; outputMint: string; amount: string; slippageBps: number }) =>
  request<SwapQuote>(`/api/swap/quote?${new URLSearchParams({ inputMint: p.inputMint, outputMint: p.outputMint, amount: p.amount, slippageBps: String(p.slippageBps) })}`);

export const buildSwap = (quoteId: string, userPublicKey: string) =>
  request<{ ok: true; transaction: string; lastValidBlockHeight: number; outAmount: string; minOut: string }>('/api/swap', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ quoteId, userPublicKey }),
  });

export const fetchStory = (id: string) => request<StoryResponse>(`/api/address/${encodeURIComponent(id)}/story`);

export interface FeeCheck {
  lamports: number;
  base_lamports: number;
  priority_lamports: number;
  priority_usd: number | null;
  priority_pct: number;
  typical: { cu: number; lamports: Record<string, number>; usd: Record<string, number | null> } | null;
}

export interface NetChange {
  address: string;
  sol_delta: string;
  usd: number | null;
}

export interface TxResponse {
  fee_payer?: string | null;
  fee_check?: FeeCheck | null;
  net_changes?: NetChange[];
  story: StoryStep[];
  gist: string;
  checks: Check[];
  flows: Flow[];
  why: Why | null;
  warnings: Warning[];
  values: TxValue[];
  ok: true;
  id: string;
  fee: string;
  slot: number;
  time: number | null;
  success: boolean;
  error: string | null;
  signers: string[];
  names: Record<string, string>;
  prices: Record<string, number>;
  compute_units: number | null;
  accounts: string[];
  fee_usd: number | null;
  instructions: InstructionView[];
  sol_moves: { account: string; amount: string; direction: 'in' | 'out'; usd: number | null }[];
  token_moves: TokenMove[];
  log_tail: string[];
  sentence: Sentence;
}

export interface RecentTx {
  signature: string;
  slot: number;
  time: number | null;
  err: boolean;
  memo: string | null;
}

export interface Permission {
  account: string;
  mint: string;
  delegate: string;
  amount: string;
  token: TokenView;
}

export interface AddressResponse {
  /** set when the wallet is on the sanctions list or in a hack report */
  risk?: Warning | null;
  permissions: Permission[];
  empty_accounts: { count: number; sol: string };
  ok: true;
  id: string;
  sol: string;
  owner: string;
  executable: boolean;
  is_mint: boolean;
  data_len: number;
  sol_usd: number | null;
  total_usd: number | null;
  unpriced: number;
  name: string;
  holdings: { mint: string; display: string; token: TokenView; usd: number | null }[];
  holding_count: number;
  recent: RecentTx[];
}

export type BlockResponse =
  | {
      ok: true;
      id: string;
      slot: number;
      height: number;
      time: number | null;
      hash: string;
      parent: number;
      prev_slot: number;
      next_slot: number;
      tx_count: number;
      signatures: string[];
      rewards: string;
      sentence: Sentence;
    }
  | { ok: false; reason: 'skipped' };

export interface TokenSafety {
  checks: { level: 'ok' | 'info' | 'warn' | 'bad'; label: string }[];
  top_holders_pct: number | null;
  first_pool_at: string | null;
}

export interface TokenResponse {
  safety: TokenSafety | null;
  ok: true;
  mint: string;
  token: TokenView;
  price_usd: number | null;
  price_change_24h: number | null;
  mcap: number | null;
  fdv: number | null;
  holders_count: number | null;
  supply: string;
  decimals: number;
  stock: Stock | null;
}

export type StockIssuer = 'xstocks' | 'backpack' | 'ondo' | 'prestocks' | 'tessera';
export interface Stock {
  mint: string;
  token: TokenView;
  issuer: StockIssuer;
  listed: boolean;
  ticker: string;
  company: string;
  price: number;
  share: number;
  gap: number;
  holders: number;
  volume: number;
  liquidity: number;
}
export const fetchCity = () => request<{ ok: true } & CityBlock>('/api/city');
export const fetchStocks = () => request<{ ok: true; stocks: Stock[] }>('/api/stocks');

export interface NetworkResponse {
  ok: true;
  slot: number;
  epoch: number;
  epoch_progress: number;
  tps: number | null;
  tps_avg: number | null;
  slot_time_s: number | null;
  skipped_pct: number | null;
  slot_history: number[];
  last_block_age_s: number | null;
  inflation_pct: number | null;
  fees: SwapFee | null;
  supply: string | null;
  tps_history: number[];
  epoch_ends_in: number | null;
  sol_price: number | null;
  sol_change_24h: number | null;
}

export interface Leader {
  identity: string;
  name: string;
  vote: string | null;
  logo: string | null;
  slots: number;
}

export interface ClientShare {
  name: string;
  share_pct: number;
}

export interface ClientSnapshot {
  time: number;
  shares: Record<string, number>;
}

export interface ValidatorInfo {
  vote: string;
  name: string;
  logo: string | null;
  website: string;
  city: string;
  country: string;
  stake_sol: string;
  share_pct: number;
  commission: number;
  delinquent: boolean;
  uptime: number | null;
  skip_rate: number | null;
  version: string;
  client: string;
  jito: boolean;
  rank: number | null;
  lat: number | null;
  lon: number | null;
}

export interface ValidatorsResponse {
  ok: true;
  total_stake: string;
  total: number;
  halt_count: number | null;
  validators: ValidatorInfo[];
  clients?: ClientShare[];
  client_history?: ClientSnapshot[];
}

export type ValidatorResponse = { ok: true } & ValidatorInfo;

export interface SearchResponse {
  ok: true;
  tokens: { mint: string; symbol: string; name: string; logo: string | null }[];
}

export type ChartRange = '24h' | '7d' | '30d' | '1y';

export interface ChartResponse {
  ok: true;
  mint: string;
  range: ChartRange;
  points: { t: number; o: number; h: number; l: number; c: number }[];
}

const RETRY_MS = [1000, 2500];

async function once<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/explorer${path}`, init);
  } catch {
    throw new ApiRequestError(0, 'offline');
  }
  const body = await res.json().catch(() => null);
  // a skipped slot is an answer, not a failure: {ok:false, reason:'skipped'}
  if (!res.ok || !body || (body.ok === false && body.reason !== 'skipped')) {
    throw new ApiRequestError(res.status, body?.error ?? 'offline');
  }
  return body as T;
}

/** Reads are retried when a node is busy or the network drops; our own rate limit (429) is not. */
export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await once<T>(path, init);
    } catch (e) {
      const busy = e instanceof ApiRequestError && (e.status === 0 || e.status === 502);
      if (!busy || init?.method === 'POST' || attempt >= RETRY_MS.length) throw e;
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS[attempt]));
    }
  }
}

const get = <T>(kind: string, id: string) => request<T>(`/api/${kind}/${encodeURIComponent(id)}`);

export const fetchTx = (id: string) => get<TxResponse>('tx', id);
/** `fresh` asks for balances from seconds ago rather than the last minute. */
export const fetchAddress = (id: string, fresh = false) => request<AddressResponse>(`/api/address/${encodeURIComponent(id)}${fresh ? '?fresh' : ''}`);
export interface HistoryPnl {
  usd: number;
  pct: number | null;
}
export interface TradingForm {
  sampled: number;
  swaps: number;
  tokens_traded: number;
  closed_trades: number;
  wins: number;
  losses: number;
  total_usd: number;
  best_usd: number | null;
  worst_usd: number | null;
}
export interface Counterparty {
  address: string;
  name: string;
  count: number;
}
export const fetchHistory = (id: string) =>
  request<{
    ok: true;
    summaries: Record<string, string>;
    warnings: Warning[];
    marks?: Record<string, string>;
    pnl?: Record<string, HistoryPnl>;
    trading?: TradingForm;
    counterparties?: Counterparty[];
  }>(`/api/address/${encodeURIComponent(id)}/history`);

export interface PortfolioHistoryResponse {
  ok: true;
  points: { t: number; usd: number }[];
  reason: string | null;
  /** false when the perps accounts could not be read, so the chart leaves them out */
  perps?: boolean;
}
export const fetchPortfolioHistory = (id: string) =>
  request<PortfolioHistoryResponse>(`/api/address/${encodeURIComponent(id)}/portfolio-history`);
export interface HomeResponse {
  ok: true;
  trending: {
    mint: string;
    symbol: string;
    name: string;
    logo: string | null;
    price_usd: number | null;
    change_24h: number | null;
    flags: string;
    spark?: number[] | null;
  }[];
  validators: ValidatorInfo[];
  halt_count: number | null;
}
export const fetchHome = () => request<HomeResponse>('/api/home');
export interface HoldersResponse {
  ok: true;
  holders: { owner: string; pct: number; label: string; pool: boolean }[];
  top10_pct: number;
  top10_wallets_pct: number;
  total_holders: number | null;
  source: string;
}
export const fetchHolders = (mint: string) => request<HoldersResponse>(`/api/token/${encodeURIComponent(mint)}/holders`);

export interface RecapResponse {
  ok: true;
  tx_count: number;
  more: boolean;
  failed: number;
  days_active: number;
  sampled: number;
  swaps: number;
  fees_sol: string;
  top_program: string | null;
  biggest: { signature: string; usd: number; summary: string } | null;
}
export const fetchRecap = (id: string) => request<RecapResponse>(`/api/address/${encodeURIComponent(id)}/recap`);
export const fetchTrail = (id: string) =>
  request<{ ok: true; peers: Connection[]; sampled: number; more: boolean }>(`/api/address/${encodeURIComponent(id)}/trail`);

export const fetchLatest = (id: string) => request<{ ok: true; times: number[] }>(`/api/address/${encodeURIComponent(id)}/latest`);
export const fetchDaily = () => request<{ ok: true; date: string; signature: string; amount: string | number; symbol: string; usd: number | null }>('/api/daily');
export const fetchBlocks = () => request<{ ok: true; blocks: TickerBlock[] }>('/api/blocks');
export const fetchBlock = (slot: string) => get<BlockResponse>('block', slot);
export const fetchToken = (mint: string) => get<TokenResponse>('token', mint);
export const fetchNetwork = () => request<NetworkResponse>('/api/network');
export const fetchLeaders = () => request<{ ok: true; slot: number; leaders: Leader[] }>('/api/leaders');
export const fetchValidators = () => request<ValidatorsResponse>('/api/validators');
export const fetchValidator = (vote: string) => get<ValidatorResponse>('validator', vote);
export const searchTokens = (q: string) => request<SearchResponse>(`/api/search?q=${encodeURIComponent(q)}`);
export const fetchTokenChart = (mint: string, range: ChartRange) =>
  request<ChartResponse>(`/api/token/${encodeURIComponent(mint)}/chart?range=${range}`);

export const explain = (id: string, kind: 'tx' | 'block', simple = false) =>
  request<{ text: string; cached: boolean; error: string | null }>('/api/explain', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(simple ? { id, kind, simple } : { id, kind }),
  });

const post = <T>(path: string, body: unknown) =>
  request<T>(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

export interface Move {
  mint: string;
  token: TokenView;
  sent: boolean;
  amount: string;
  usd: number | null;
}
export interface LiveTx {
  signature: string;
  time: number | null;
  err: boolean;
  summary: string;
  moves: Move[];
}
export const fetchLive = (id: string, after: string) =>
  request<{ ok: true; latest: string; txs: LiveTx[] }>(`/api/address/${encodeURIComponent(id)}/live?after=${after}`);

export interface PnlRow {
  token: TokenView;
  held: string;
  spent: number;
  cost: number;
  value: number | null;
  open: number | null;
  closed: number;
  total: number;
  trades: number;
  partial: boolean;
}
export interface SoldRow {
  token: TokenView;
  amount: string;
  sales: number;
  got: number;
  now: number;
  diff: number;
}
export interface PnlResponse {
  ok: true;
  sold?: SoldRow[];
  tokens: PnlRow[];
  total: number;
  sampled: number;
  since: number | null;
  more: boolean;
  unverified: number;
}
export const fetchPnl = (id: string) => request<PnlResponse>(`/api/address/${encodeURIComponent(id)}/pnl`);

export interface YearResponse {
  ok: true;
  year: number;
  tx_count: number;
  complete: boolean;
  failed: number;
  active_days: number;
  streak: number;
  busiest: { date: string; count: number } | null;
  months: number[];
  first: { signature: string; time: number } | null;
  sampled: number;
  swaps: number;
  fees_sol: string;
  tokens: { token: TokenView; count: number }[];
  biggest: { signature: string; usd: number; amount: string; symbol: string; time: number } | null;
}
export const fetchYear = (id: string) => request<YearResponse>(`/api/address/${encodeURIComponent(id)}/year`);

export interface LapFlip {
  cost: number;
  got: number;
  from: number;
  t: number;
  line: [number, number][] | null;
}
interface PerpsDay {
  day: number;
  usd: number;
  pnls: number[];
}
/** What a wallet's two films are made from. Days are counted from 1 January 1970, in UTC. */
export interface LapFacts {
  ok: true;
  done: true;
  name: string;
  tx_count: number;
  complete: boolean;
  failed: number;
  fees_sol: string;
  first_day: number;
  last_day: number;
  active: number;
  streak: number;
  gap: number;
  busiest: { day: number; count: number };
  days_from: number;
  days: number[];
  swaps: number;
  coins: number;
  perps: {
    closes: number;
    wins: number;
    volume: number;
    fees: number;
    win_run: number[];
    loss_run: number[];
    loss_day: boolean;
    best_day: PerpsDay | null;
    worst_day: PerpsDay | null;
    liquidations: [string, string, number][];
  } | null;
  perps_read: boolean;
  best: LapFlip | null;
  worst: LapFlip | null;
  early: { mint: string; symbol: string; sold: number; now: number; missed: number; t: number; line: [number, number][] | null } | null;
  made: number;
}
export interface LapProgress {
  ok: true;
  done: false;
  read: number;
  stage: 'history' | 'perps' | 'prices';
}
export const fetchLap = (id: string) => request<LapFacts | LapProgress>(`/api/address/${encodeURIComponent(id)}/lap`);

export interface HolderLink {
  a: string;
  b: string;
  count: number;
  signature: string;
}
export const fetchHolderLinks = (mint: string) =>
  request<{ ok: true; links: HolderLink[]; checked: number; total: number }>(`/api/token/${encodeURIComponent(mint)}/links`);

export interface CompareResponse {
  ok: true;
  count: number;
  moves: (Flow & { signature: string; time: number; usd: number | null })[];
  sampled: [number, number];
}
export const fetchCompare = (a: string, b: string) => request<CompareResponse>(`/api/compare/${encodeURIComponent(a)}/${encodeURIComponent(b)}`);

export interface Flag {
  level: 'bad' | 'warn' | 'info';
  title: string;
  detail: string;
  address: string;
}
export interface PrecheckResponse {
  ok: true;
  verdict: 'danger' | 'unknown' | 'fails' | 'preview';
  title: string;
  text: string;
  fee_sol: string | null;
  wallets: string[];
  changes: (Move & { wallet: string })[];
  flags: Flag[];
  flows: Flow[];
  programs: { id: string; name: string }[];
  names: Record<string, string>;
  prices: Record<string, number>;
}
export const precheck = (tx: string) => post<PrecheckResponse>('/api/precheck', { tx });

export const fetchAlertKey = () => request<{ ok: true; key: string }>('/api/alerts');
export const saveAlerts = (endpoint: string, wallets: string[]) => post<{ ok: true; wallets: number }>('/api/alerts', { endpoint, wallets });

export interface AskResponse {
  ok: true;
  answer: string;
  read: { find: string; action: string; token: string | null; who: string | null; since: string | null; until: string | null } | null;
  note: string;
  evidence: { signature: string; time: number; text: string }[];
}
export const askWallet = (id: string, q: string) => post<AskResponse>(`/api/address/${encodeURIComponent(id)}/ask`, { q });

export interface AtResponse {
  ok: true;
  date: string;
  t: number;
  born: number | null;
  used: boolean;
  complete: boolean;
  holdings: { token: TokenView; amount: number; then_usd: number | null; now_usd: number | null }[];
  then_usd: number;
  now_usd: number;
  unpriced: number;
  hidden: number;
}
export const fetchAt = (id: string, date: string) => request<AtResponse>(`/api/address/${encodeURIComponent(id)}/at?date=${date}`);

export interface WeekSide {
  token: TokenView;
  amount: string;
  usd: number | null;
}
export interface WeekResponse {
  ok: true;
  since: number;
  tx_count: number;
  more: boolean;
  read_from: number;
  swaps: number;
  fees_sol: string;
  in: WeekSide[];
  out: WeekSide[];
  in_usd: number;
  out_usd: number;
  days: { in: number; out: number; count: number }[];
  odd: { level: Flag['level']; title: string; detail: string; signature: string }[];
}
export const fetchWeek = (id: string) => request<WeekResponse>(`/api/address/${encodeURIComponent(id)}/week`);

export interface Sent {
  signature: string;
  time: number;
  to: string;
  recipients: number;
  text: string;
  usd: number | null;
}
export const fetchSent = (id: string) => request<{ ok: true; sends: Sent[]; names: Record<string, string>; more: boolean }>(`/api/address/${encodeURIComponent(id)}/sent`);

export interface Hop extends Flow {
  time: number;
  signature: string;
  depth: number;
  swap: { mint: string; token: TokenView; amount: string } | null;
}
export interface TraceEnd {
  address: string;
  reason: 'exchange' | 'busy' | 'held' | 'stopped' | 'seen' | 'unread';
  mint: string;
  token: TokenView;
  amount: string;
  time: number;
}
export interface TraceResponse {
  ok: true;
  signature: string;
  time: number;
  hops: Hop[];
  ends: TraceEnd[];
  names: Record<string, string>;
  flagged: string[];
  checked: number;
}
export const fetchTrace = (id: string, signature: string) => request<TraceResponse>(`/api/trace/${encodeURIComponent(id)}/${encodeURIComponent(signature)}`);

export interface CleanItem {
  key: string;
  do: 'close' | 'refund' | 'revoke';
  token: TokenView;
  delegate: string;
  delegate_name: string;
  sol: string;
}
export const fetchClean = (id: string) => request<{ ok: true; items: CleanItem[]; total: number; sol: string; batch: number }>(`/api/address/${encodeURIComponent(id)}/clean`);
export const buildClean = (owner: string, items: string[]) => post<{ ok: true; transaction: string; items: string[]; sol: string }>('/api/clean', { owner, items });

export interface ScamResponse {
  ok: true;
  id: string;
  verdict: 'danger' | 'careful' | 'none';
  bad: number;
  warn: number;
  kind: 'token' | 'wallet' | 'transaction';
  token: TokenView | null;
  name: string;
  flags: Flag[];
  checked: string[];
  missed: string[];
}
export const fetchScam = (id: string) => request<ScamResponse>(`/api/scam/${encodeURIComponent(id)}`);

export interface WhaleEnd {
  address: string;
  name: string;
  exchange: boolean;
}
export interface Whale {
  signature: string;
  time: number;
  amount: number;
  usd: number;
  symbol: string;
  mint: string;
  token: TokenView;
  from: WhaleEnd;
  to: WhaleEnd;
}
export const fetchWhales = (min: number) => request<{ ok: true; moves: Whale[] }>(`/api/whales?min=${min}`);

export interface LifeResponse {
  ok: true;
  creator: string;
  born: number | null;
  chapters: { kind: 'born' | 'buyers' | 'start' | 'peak' | 'crash' | 'now'; t: number; title: string; text: string }[];
  buyers: { owner: string; time: number; amount: string; signature: string; holds: boolean | null }[];
  points: { t: number; c: number }[];
}
export const fetchLife = (mint: string) => request<LifeResponse>(`/api/life/${encodeURIComponent(mint)}`);

export interface PastMove {
  token: TokenView;
  amount: string;
}
export interface PastRow {
  signature: string;
  time: number | null;
  kind: 'swap' | 'in' | 'out' | 'app' | 'failed';
  in: PastMove[];
  out: PastMove[];
  /** SOL, only when this wallet paid it */
  fee: string;
  /** small SOL deposits paid (minus) or returned for token accounts */
  deposits: string;
  with: string;
  app: string;
  spam: boolean;
}
export interface PastResponse {
  ok: true;
  rows: PastRow[];
  names: Record<string, string>;
  cursor: string | null;
  read: number;
  hidden: number;
  reached: number | null;
}
export const fetchPast = (id: string, query: string) => request<PastResponse>(`/api/address/${encodeURIComponent(id)}/past?${query}`);

export const fetchName = (name: string) => request<{ ok: true; name: string; address: string; paused: boolean }>(`/api/name/${encodeURIComponent(name)}`);
export const fetchWalletName = (id: string) => request<{ ok: true; name: string }>(`/api/address/${encodeURIComponent(id)}/name`);

export interface StakeAccount {
  account: string;
  sol: string;
  state: 'active' | 'starting' | 'stopping' | 'idle';
  vote: string;
  name: string;
  logo: string | null;
  commission: number | null;
  down: boolean;
  since: number | null;
  locked_until: number | null;
}
export interface StakeResponse {
  ok: true;
  epoch: number;
  sol: string;
  usd: number | null;
  count: number;
  accounts: StakeAccount[];
  rewards: { epoch: number; sol: string }[];
}
export const fetchStake = (id: string) => request<StakeResponse>(`/api/address/${encodeURIComponent(id)}/stake`);

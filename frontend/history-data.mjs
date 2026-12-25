// Refreshes the chart figures on the History of Solana page: node history-data.mjs
// Weekly values from DefiLlama, whose free API needs no key. Trading is added up per week, the rest is that week's last value.
import { readFileSync, writeFileSync } from 'node:fs';

const FILE = new URL('../lib/history-charts.json', import.meta.url);
const WEEK = 7 * 86400;
const now = Math.floor(Date.now() / 1000);
const get = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
};
const round = (n) => Number(n.toPrecision(4));

function weekly(rows, sum = false) {
  const start = rows[0][0];
  const out = [];
  for (const [t, v] of rows) {
    const i = Math.floor((t - start) / WEEK);
    // a week with no figure repeats the one before rather than leaving a gap that would shift every later date
    while (out.length < i) out.push(sum ? 0 : out[out.length - 1]);
    if (out.length === i) out.push(v);
    else out[i] = sum ? out[i] + v : v;
  }
  // the week still running would look like a crash in a chart of weekly totals
  if (sum && now < start + out.length * WEEK) out.pop();
  return { start, values: out.map(round) };
}

const price = [];
for (let t = 1586476800; t < now; t += 400 * 86400) {
  const { coins } = await get(`https://coins.llama.fi/chart/coingecko:solana?start=${t}&span=400&period=1d`);
  price.push(...(coins['coingecko:solana']?.prices ?? []).filter((p) => p.timestamp > (price.at(-1)?.[0] ?? 0)).map((p) => [p.timestamp, p.price]));
}
const tvl = (await get('https://api.llama.fi/v2/historicalChainTvl/Solana')).map((d) => [d.date, d.tvl]);
const dollars = (await get('https://stablecoins.llama.fi/stablecoincharts/Solana')).map((d) => [Number(d.date), d.totalCirculatingUSD.peggedUSD]);
const trading = (await get('https://api.llama.fi/overview/dexs/Solana?excludeTotalDataChartBreakdown=true')).totalDataChart;

const charts = { price: weekly(price), tvl: weekly(tvl), dollars: weekly(dollars), trading: weekly(trading, true) };
for (const [name, { values }] of Object.entries(charts)) if (values.length < 200 || values.some((v) => !(v >= 0))) throw new Error(`bad data for ${name}`);
writeFileSync(FILE, JSON.stringify({ updated: new Date().toISOString().slice(0, 10), ...charts }) + '\n');
console.log(Object.entries(charts).map(([k, c]) => `${k}: ${c.values.length} weeks, last ${c.values.at(-1)}, top ${Math.max(...c.values)}`).join('\n'));

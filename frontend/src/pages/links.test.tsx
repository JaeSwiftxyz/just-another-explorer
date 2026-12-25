import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import TokenBadge from '../components/TokenBadge';
import type { AddressResponse } from '../lib/api';
import AddressPage from './AddressPage';

const state = vi.hoisted(() => ({ data: null as unknown }));
// these have their own answers, which the shared one below would not fit
vi.mock('../components/WeekPanel', () => ({ default: () => null }));
vi.mock('../components/StakePanel', () => ({ default: () => null }));
vi.mock('../lib/useFetch', () => ({ useFetch: () => ({ data: state.data, error: null, loading: false, reload: () => {} }) }));
// effects do not run in a static render, so show where the redirect points
vi.mock('react-router-dom', async (original) => ({
  ...(await original<typeof import('react-router-dom')>()),
  Navigate: ({ to, replace }: { to: string; replace?: boolean }) => `redirect ${to} replace=${replace}`,
}));

const mint = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const address: AddressResponse = {
  ok: true,
  id: mint,
  sol: '1',
  owner: '',
  executable: false,
  is_mint: false,
  data_len: 0,
  sol_usd: null,
  total_usd: null,
  unpriced: 0,
  name: '',
  holdings: [],
  holding_count: 0,
  recent: [],
  permissions: [],
  empty_accounts: { count: 0, sol: '0' },
};

describe('TokenBadge', () => {
  it('is a single link to the token page', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <TokenBadge token={{ known: false, mint, symbol: '', name: '', logo: null }} />
      </MemoryRouter>,
    );
    expect(html.match(/<a /g)).toHaveLength(1);
    expect(html).toContain(`href="/token/${mint}"`);
  });
});

describe('AddressPage', () => {
  const page = () =>
    renderToStaticMarkup(
      <MemoryRouter initialEntries={[`/address/${mint}`]}>
        <Routes>
          <Route path="/address/:id" element={<AddressPage />} />
        </Routes>
      </MemoryRouter>,
    );

  beforeEach(() => {
    state.data = address;
  });

  it('calls an ordinary account a wallet', () => {
    expect(page()).toMatch(/<h1.*Wallet .*<\/h1>/);
  });

  it('calls an executable account a program', () => {
    state.data = { ...address, executable: true };
    const html = page();
    expect(html).toMatch(/<h1.*Program .*<\/h1>/);
    expect(html).not.toContain('Wallet');
  });

  it('sends a mint to its token page', () => {
    state.data = { ...address, is_mint: true };
    expect(page()).toContain(`redirect /token/${mint} replace=true`);
  });
});

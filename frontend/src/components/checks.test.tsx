import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { CHECK_HELP } from '../lib/checkHelp';
import ChecksList from './ChecksList';

const checks = [
  { level: 'ok' as const, title: 'Transaction succeeded', detail: 'The network accepted it.' },
  { level: 'warn' as const, title: 'Tiny transfer (dust)', detail: 'Scammers send specks of SOL.' },
];

describe('ChecksList', () => {
  it('renders a tick list with an Explain this button for every row', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <ChecksList checks={checks} />
      </MemoryRouter>,
    );
    expect(html.match(/class="explain-this"/g)).toHaveLength(2);
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('✓');
    expect(html).toContain('What the data confirms');
  });
  it('has a plain-English note for every row the server can send', () => {
    const shipped = ['Transaction succeeded', "It didn't go through", 'Fee paid', 'Money moved', 'Tokens accounted for', 'Unverified token', 'Signed by its wallet', 'Signed by its wallets', 'SOL left for fees', 'Unnamed program', 'Tiny transfer (dust)', 'Look-alike addresses', 'Link in a memo', 'Opened a perps trade', 'Closed a perps trade', 'Liquidated a perps position', 'Perps trigger order'];
    expect(Object.keys(CHECK_HELP).sort()).toEqual(shipped.sort());
  });
});

import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import SwapPage from './SwapPage';

describe('SwapPage', () => {
  it('renders in our own words with no provider name', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <SwapPage />
      </MemoryRouter>,
    );
    expect(html).toContain('You pay');
    expect(html).toContain('You receive');
    expect(html).toContain('Connect a wallet to swap');
    expect(html.toLowerCase()).not.toContain('jupiter');
  });
});

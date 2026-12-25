import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import SearchBox from './SearchBox';
import TypedPlaceholder, { PREFIX, WORDS } from './TypedPlaceholder';

describe('typed search placeholder', () => {
  it('types "Paste a Solana" and scrolls through the words', () => {
    expect(PREFIX).toBe('Paste a Solana ');
    expect(WORDS).toEqual(['transaction', 'address', 'token', 'contract', 'block', 'wallet', '.sns name']);
    const html = renderToStaticMarkup(<TypedPlaceholder />);
    expect(html).toContain('typed-slot');
    expect(html).toContain('transaction');
  });
  it('replaces the static placeholder in the search box with the animated one', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <SearchBox />
      </MemoryRouter>,
    );
    expect(html).toContain('typed-ph');
    expect(html).not.toContain('placeholder="Signature');
  });
});

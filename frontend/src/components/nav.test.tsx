import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import Navbar from './Navbar';
import SearchBox from './SearchBox';

describe('navbar', () => {
  it('shows a search button instead of an inline search box off the home page', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/swap']}>
        <Navbar />
      </MemoryRouter>,
    );
    expect(html).toContain('aria-label="Search Solana"');
    expect(html).not.toContain('class="search compact"');
  });
  it('has no search button on the home page', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/']}>
        <Navbar />
      </MemoryRouter>,
    );
    expect(html).not.toContain('aria-label="Search Solana"');
  });
  it('marks the search input for autofocus when opened in the overlay', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <SearchBox compact autoFocus />
      </MemoryRouter>,
    );
    expect(html).toContain('autofocus');
  });
});

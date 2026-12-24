import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import LearnPage from './LearnPage';

const at = (path: string) =>
  renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/learn/:slug?" element={<LearnPage />} />
      </Routes>
    </MemoryRouter>,
  );

describe('Learn', () => {
  it('shows category buttons closed until clicked', () => {
    const html = at('/learn');
    expect(html).toContain('Learn Solana');
    expect(html.match(/class="learn-cat-head"/g)).toHaveLength(5);
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('Solana basics');
    expect(html).not.toContain('What is Solana?');
  });
  it('renders an article with its sections and a way back', () => {
    const html = at('/learn/what-is-solana');
    expect(html).toContain('<h1>What is Solana?</h1>');
    expect(html).toContain('A shared public record');
    expect(html).toContain('href="/learn"');
    expect(html).toContain('More in Solana basics');
  });
  it('falls back to the hub for an unknown slug', () => {
    expect(at('/learn/no-such-thing')).toContain('Learn Solana');
  });
  it('offers search and a glossary on the hub', () => {
    const html = at('/learn');
    expect(html).toContain('Search the guides');
    expect(html).toContain('Glossary');
    expect(html).toContain('href="/learn/glossary"');
  });
  it('shows reading time, share, an annotated figure, the live link, a calculator and the next guide', () => {
    const slip = at('/learn/what-is-slippage');
    expect(slip).toContain('min read');
    expect(slip).toContain('Share on X');
    expect(slip).toContain('See it live');
    expect(slip).toContain('Try the numbers');
    expect(slip).toContain('Next guide');
    expect(slip).toContain('glossary-link');
    const tx = at('/learn/read-a-transaction');
    expect(tx).toContain('learn-mark');
    expect(tx).toContain('The short summary');
  });
  it('renders the glossary with anchor ids', () => {
    const html = at('/learn/glossary');
    expect(html).toContain('Solana glossary');
    expect(html).toContain('id="lamport"');
    expect(html).toContain('1,000,000,000 lamports');
  });
  it('draws a diagram on the wallet guide', () => {
    const html = at('/learn/what-is-a-wallet');
    expect(html).toContain('learn-diagram');
    expect(html).toContain('Public address');
  });
});


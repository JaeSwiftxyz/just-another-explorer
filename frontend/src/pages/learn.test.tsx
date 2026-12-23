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
});

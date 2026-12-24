import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import glossary from '../../../../lib/glossary.json';

const TERMS = [...glossary].sort((a, b) => b.term.length - a.term.length);
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const PATTERN = new RegExp(`(?<![A-Za-z])(${TERMS.map((t) => escape(t.term)).join('|')})(?![A-Za-z])`, 'gi');
const BY_LOWER = new Map(TERMS.map((t) => [t.term.toLowerCase(), t.slug]));

/** Article text with the first mention of each glossary word linked to its definition. */
export default function GlossaryText({ text }: { text: string }) {
  const seen = new Set<string>();
  const out: ReactNode[] = [];
  let from = 0;
  for (const match of text.matchAll(PATTERN)) {
    const slug = BY_LOWER.get(match[0].toLowerCase());
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    if (match.index! > from) out.push(text.slice(from, match.index));
    out.push(
      <Link key={`${slug}-${match.index}`} to={`/learn/glossary#${slug}`} className="glossary-link" title="See the glossary">
        {match[0]}
      </Link>,
    );
    from = match.index! + match[0].length;
  }
  if (from < text.length) out.push(text.slice(from));
  return <>{out}</>;
}

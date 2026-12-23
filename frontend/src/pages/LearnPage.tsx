import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import categories from '../../../lib/learn.json';
import PageTransition from '../components/PageTransition';
import { usePageMeta } from '../lib/usePageMeta';

type Article = (typeof categories)[number]['articles'][number];
const ALL: Article[] = categories.flatMap((c) => c.articles);
const CATEGORY_OF = new Map(categories.flatMap((c) => c.articles.map((a) => [a.slug, c] as const)));

/** The hub: category buttons that drop down into the guides inside them. */
function Hub() {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <>
      <p className="label">learn</p>
      <h1>Learn Solana</h1>
      <p className="muted learn-intro">Plain-language guides to how Solana works, how to trade and stay safe, and how to read what you see on the explorer.</p>
      <ul className="learn-cats">
        {categories.map((cat) => {
          const shown = open === cat.slug;
          return (
            <li key={cat.slug} className="neu-raised card learn-cat">
              <button
                type="button"
                className="learn-cat-head"
                aria-expanded={shown}
                aria-controls={`cat-${cat.slug}`}
                onClick={() => setOpen(shown ? null : cat.slug)}
              >
                <span className="learn-cat-text">
                  <strong>{cat.category}</strong>
                  <span className="muted small">{cat.blurb}</span>
                </span>
                <span className="learn-cat-meta muted small">
                  {cat.articles.length} guide{cat.articles.length === 1 ? '' : 's'}
                </span>
                <motion.span className="learn-plus" aria-hidden="true" animate={{ rotate: shown ? 45 : 0 }} transition={{ duration: 0.2 }}>
                  +
                </motion.span>
              </button>
              <AnimatePresence initial={false}>
                {shown && (
                  <motion.ul
                    id={`cat-${cat.slug}`}
                    className="learn-links"
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.25, ease: 'easeOut' }}
                  >
                    {cat.articles.map((a) => (
                      <li key={a.slug}>
                        <Link to={`/learn/${a.slug}`} className="neu-raised neu-press button learn-link">
                          <strong>{a.title}</strong>
                          <span className="muted small">{a.summary}</span>
                        </Link>
                      </li>
                    ))}
                  </motion.ul>
                )}
              </AnimatePresence>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function ArticleView({ article, category }: { article: Article; category: (typeof categories)[number] }) {
  const others = category.articles.filter((a) => a.slug !== article.slug);
  return (
    <article className="neu-raised card article">
      <p className="label">
        <Link to="/learn">Learn</Link> · {category.category}
      </p>
      <h1>{article.title}</h1>
      <p className="muted article-summary">{article.summary}</p>
      {article.sections.map(([heading, body]) => (
        <section key={heading}>
          <h2>{heading}</h2>
          <p>{body}</p>
        </section>
      ))}
      {others.length > 0 && (
        <footer className="article-more">
          <h2 className="label">More in {category.category}</h2>
          <ul className="learn-links">
            {others.map((a) => (
              <li key={a.slug}>
                <Link to={`/learn/${a.slug}`} className="neu-raised neu-press button learn-link">
                  <strong>{a.title}</strong>
                  <span className="muted small">{a.summary}</span>
                </Link>
              </li>
            ))}
          </ul>
        </footer>
      )}
    </article>
  );
}

export default function LearnPage() {
  const { slug } = useParams();
  const article = slug ? ALL.find((a) => a.slug === slug) : undefined;
  const category = slug ? CATEGORY_OF.get(slug) : undefined;
  usePageMeta(
    article ? `${article.title} · Swift Explorer` : 'Learn Solana · Swift Explorer',
    article?.summary ?? 'Plain-language guides to how Solana works, how to trade, how to stay safe, and how to read the explorer.',
  );

  return (
    <PageTransition>
      {article && category ? (
        <ArticleView key={article.slug} article={article} category={category} />
      ) : (
        <Hub />
      )}
    </PageTransition>
  );
}

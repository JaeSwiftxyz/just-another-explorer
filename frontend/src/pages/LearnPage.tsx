import { AnimatePresence, motion } from 'motion/react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import glossary from '../../../lib/glossary.json';
import PageTransition from '../components/PageTransition';
import ShareButton from '../components/ShareButton';
import LearnCalculator from '../components/learn/Calculator';
import LearnDiagram from '../components/learn/Diagram';
import LearnFigure from '../components/learn/Figure';
import GlossaryText from '../components/learn/GlossaryText';
import { CATEGORIES, CATEGORY_OF, ALL, nextArticle, readingMinutes, searchGuides, type Article, type Category } from '../lib/learn';
import { markRead, readDone } from '../lib/learnProgress';
import { localStore } from '../lib/recent';
import { usePageMeta } from '../lib/usePageMeta';

const History = lazy(() => import('../components/learn/History'));

/** One guide button: title, summary, reading time and a tick if it has been read. */
function GuideLink({ article, done }: { article: Article; done?: boolean }) {
  return (
    <Link to={`/learn/${article.slug}`} className={`neu-raised neu-press button learn-link${done ? ' read' : ''}`}>
      <span className="learn-link-head">
        <strong>{article.title}</strong>
        {done && <span className="learn-read">✓ Read</span>}
      </span>
      <span className="muted small">{article.summary}</span>
      <span className="muted small learn-mins">{readingMinutes(article)} min read</span>
    </Link>
  );
}

/** The hub: search all guides, or open a category to see the guides inside it. */
function Hub() {
  const [open, setOpen] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [done] = useState(() => readDone(localStore()));
  const results = searchGuides(query);
  const searching = query.trim() !== '';
  const readIn = (cat: Category) => cat.articles.filter((a) => done.includes(a.slug)).length;

  return (
    <>
      <p className="label">learn</p>
      <h1>Learn Solana</h1>
      <p className="muted learn-intro">Plain-language guides to how Solana works, how to trade and stay safe, and how to read what you see on the explorer.</p>
      <div className="learn-search">
        <label className="sr-only" htmlFor="learn-q">
          Search the guides
        </label>
        <input id="learn-q" type="search" placeholder="Search the guides…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {searching ? (
        results.length === 0 ? (
          <p className="muted">No guides match “{query.trim()}”. Try a word like slippage, wallet or fees.</p>
        ) : (
          <ul className="learn-links learn-results" aria-label="Search results">
            {results.map((a) => (
              <li key={a.slug}>
                <GuideLink article={a} done={done.includes(a.slug)} />
                <span className="muted small learn-result-cat">{CATEGORY_OF.get(a.slug)?.category}</span>
              </li>
            ))}
          </ul>
        )
      ) : (
        <>
          <Link to="/learn/history-of-solana" className="neu-raised neu-press button learn-glossary-link learn-story-link">
            <strong>The history of Solana</strong>
            <span className="muted small">The people, the whitepaper, every big moment since 2017, and the numbers behind it</span>
          </Link>
          <ul className="learn-cats">
            {CATEGORIES.map((cat) => {
              const shown = open === cat.slug;
              const read = readIn(cat);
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
                      {read > 0 ? `${read} of ${cat.articles.length} read` : `${cat.articles.length} guide${cat.articles.length === 1 ? '' : 's'}`}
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
                            <GuideLink article={a} done={done.includes(a.slug)} />
                          </li>
                        ))}
                      </motion.ul>
                    )}
                  </AnimatePresence>
                </li>
              );
            })}
          </ul>
          <Link to="/learn/glossary" className="neu-raised neu-press button learn-glossary-link">
            <strong>Glossary</strong>
            <span className="muted small">Every term used in these guides, in plain English ({glossary.length} words)</span>
          </Link>
        </>
      )}
    </>
  );
}

function ArticleView({ article, category }: { article: Article; category: Category }) {
  const others = category.articles.filter((a) => a.slug !== article.slug);
  const next = nextArticle(article.slug);
  const mins = readingMinutes(article);
  let mark = 0;

  useEffect(() => {
    markRead(localStore(), article.slug);
  }, [article.slug]);

  return (
    <article className={`neu-raised card article${article.history ? ' article-wide' : ''}`}>
      <p className="label">
        <Link to="/learn">Learn</Link> · {category.category}
      </p>
      <h1>{article.title}</h1>
      <p className="muted article-summary">{article.summary}</p>
      <div className="article-meta">
        <span className="muted small">{mins} min read</span>
        <ShareButton text={`${article.title} — ${article.summary}`} />
      </div>
      {article.diagram && <LearnDiagram id={article.diagram} />}
      {(article.figures ?? []).map((figure, i) => {
        const start = mark;
        mark += figure.marks?.length ?? 0;
        return <LearnFigure key={i} figure={figure} start={start} />;
      })}
      {article.history ? (
        <Suspense fallback={<p className="muted">Loading the story…</p>}>
          <History sections={article.sections} />
        </Suspense>
      ) : (
        article.sections.map(([heading, body]) => (
          <section key={heading}>
            <h2>{heading}</h2>
            <p>
              <GlossaryText text={body} />
            </p>
          </section>
        ))
      )}
      {article.live && (
        <Link to={article.live.href} className="neu-raised neu-press button article-live">
          <span className="muted small">See it live</span>
          <strong>{article.live.label} →</strong>
        </Link>
      )}
      {article.calculator && <LearnCalculator kind={article.calculator} />}
      {next && (
        <Link to={`/learn/${next.slug}`} className="neu-raised neu-press button article-next">
          <span className="muted small">Next guide</span>
          <strong>{next.title} →</strong>
        </Link>
      )}
      {others.length > 0 && (
        <footer className="article-more">
          <h2 className="label">More in {category.category}</h2>
          <ul className="learn-links">
            {others.map((a) => (
              <li key={a.slug}>
                <GuideLink article={a} />
              </li>
            ))}
          </ul>
        </footer>
      )}
    </article>
  );
}

function Glossary() {
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'center' });
  }, [hash]);
  return (
    <article className="neu-raised card article glossary">
      <p className="label">
        <Link to="/learn">Learn</Link> · Glossary
      </p>
      <h1>Solana glossary</h1>
      <p className="muted article-summary">The words used across these guides, in plain English.</p>
      <dl className="glossary-list">
        {glossary.map((g) => (
          <div key={g.slug} id={g.slug} className={hash === `#${g.slug}` ? 'glossary-term target' : 'glossary-term'}>
            <dt>{g.term}</dt>
            <dd>{g.definition}</dd>
          </div>
        ))}
      </dl>
    </article>
  );
}

export default function LearnPage() {
  const { slug } = useParams();
  const article = slug ? ALL.find((a) => a.slug === slug) : undefined;
  const category = slug ? CATEGORY_OF.get(slug) : undefined;
  usePageMeta(
    slug === 'glossary' ? 'Solana glossary · Just Another Explorer' : article ? `${article.title} · Just Another Explorer` : 'Learn Solana · Just Another Explorer',
    article?.summary ?? (slug === 'glossary' ? 'The words used across the Just Another Explorer guides, in plain English.' : 'Plain-language guides to how Solana works, how to trade, how to stay safe, and how to read the explorer.'),
  );

  return (
    <PageTransition>
      {slug === 'glossary' ? <Glossary /> : article && category ? <ArticleView key={article.slug} article={article} category={category} /> : <Hub />}
    </PageTransition>
  );
}

import { Link, useParams } from 'react-router-dom';
import articles from '../../../lib/learn.json';
import PageTransition from '../components/PageTransition';
import { usePageMeta } from '../lib/usePageMeta';

export default function LearnPage() {
  const { slug } = useParams();
  const article = articles.find((a) => a.slug === slug);
  usePageMeta(article ? `${article.title} · SwiftExplorer` : 'Learn Solana · SwiftExplorer', article?.summary ?? 'Short, plain answers about Solana.');

  return (
    <PageTransition>
      {article ? (
        <article className="neu-raised card article">
          <p className="label">
            <Link to="/learn">Learn</Link>
          </p>
          <h1>{article.title}</h1>
          <p className="muted">{article.summary}</p>
          {article.sections.map(([heading, body]) => (
            <section key={heading}>
              <h2>{heading}</h2>
              <p>{body}</p>
            </section>
          ))}
        </article>
      ) : (
        <>
          <h1>Learn</h1>
          <p className="muted">Short, plain answers about Solana.</p>
          <ul className="steps">
            {articles.map((a) => (
              <li key={a.slug}>
                <Link to={`/learn/${a.slug}`} className="neu-raised tile">
                  <strong>{a.title}</strong>
                  <span className="muted small">{a.summary}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </PageTransition>
  );
}

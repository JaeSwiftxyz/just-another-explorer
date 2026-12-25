import { PAGES, type PagePath } from '../lib/usePageMeta';

/** The questions people ask about this page, at the bottom of it. */
export default function PageNotes({ path }: { path: PagePath }) {
  return (
    <section className="page-notes" aria-label="Questions and answers">
      {PAGES[path].about.map(([question, answer]) => (
        <div key={question}>
          <h2>{question}</h2>
          <p>{answer}</p>
        </div>
      ))}
    </section>
  );
}

import { figureUrl, type Figure } from '../../lib/learn';

/** A real screenshot with numbered labels over it and the same numbers explained below. */
export default function LearnFigure({ figure, start }: { figure: Figure; start: number }) {
  const marks = figure.marks ?? [];
  return (
    <figure className="learn-figure">
      <div className="learn-shot">
        <img src={figureUrl(figure.src)} alt={figure.alt} loading="lazy" />
        {marks.map((m, i) => (
          <span key={i} className="learn-mark" style={{ left: `${m.x}%`, top: `${m.y}%` }} aria-hidden="true">
            {start + i + 1}
          </span>
        ))}
      </div>
      {marks.length > 0 && (
        <ol className="learn-marks" start={start + 1}>
          {marks.map((m, i) => (
            <li key={i}>
              <span className="learn-mark-n" aria-hidden="true">
                {start + i + 1}
              </span>
              {m.text}
            </li>
          ))}
        </ol>
      )}
      {figure.caption && <figcaption className="muted small">{figure.caption}</figcaption>}
    </figure>
  );
}

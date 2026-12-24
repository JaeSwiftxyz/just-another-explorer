import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { clearTrail, readTrail, trailStore, visitTrail, type TrailStep } from '../lib/trail';

/** The path of wallets followed in this tab, so you can see where you came from and step back. */
export default function TrailBar({ address, label }: { address: string; label: string }) {
  const [steps, setSteps] = useState<TrailStep[]>(() => readTrail(trailStore()));

  useEffect(() => {
    setSteps(visitTrail(trailStore(), { id: address, label }));
  }, [address, label]);

  if (steps.length < 2) return null;
  return (
    <nav className="trail-bar neu-inset" aria-label="Wallet trail">
      <span className="muted small trail-label">Wallet trail</span>
      <ol>
        {steps.map((step, i) =>
          i === steps.length - 1 ? (
            <li key={step.id} aria-current="page">
              {step.label}
            </li>
          ) : (
            <li key={step.id}>
              <Link to={`/address/${step.id}`} className="hl address">
                {step.label}
              </Link>
            </li>
          ),
        )}
      </ol>
      <button
        type="button"
        className="clear muted small"
        onClick={() => {
          clearTrail(trailStore());
          setSteps([]);
        }}
      >
        Clear
      </button>
    </nav>
  );
}

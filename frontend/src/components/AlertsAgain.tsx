import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ALERTS_AGAIN } from '../lib/move';
import { localStore } from '../lib/recent';

/** Shown once to people whose alerts were on at the old address, since a browser ties them to one address. */
export default function AlertsAgain() {
  const [show, setShow] = useState(() => localStore()?.getItem(ALERTS_AGAIN) != null);
  if (!show) return null;
  const done = () => {
    localStore()?.removeItem(ALERTS_AGAIN);
    setShow(false);
  };
  return (
    <section className="neu-raised card alerts-panel" role="status">
      <div className="live-head">
        <p className="small">We have a new address, so your wallet alerts are off until you turn them on again here. Your watchlist came with you.</p>
        <Link to="/watchlist" className="button primary" onClick={done}>
          Go to alerts
        </Link>
        <button type="button" className="button" onClick={done}>
          Dismiss
        </button>
      </div>
    </section>
  );
}

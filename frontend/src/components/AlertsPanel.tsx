import { useEffect, useState } from 'react';
import { ALERT_LIMIT, alertsAreOn, alertsPossible, alertWallets, syncAlerts, turnOffAlerts, turnOnAlerts } from '../lib/alerts';
import { ApiRequestError } from '../lib/api';
import type { WatchItem } from '../lib/watchlist';

function reason(e: unknown): string {
  if (e instanceof Error && e.message === 'denied') return 'Your browser is blocking notifications from this site. Allow them in its site settings, then try again.';
  if (e instanceof ApiRequestError && e.code === 'full') return 'Alerts are full right now. Please try again another day.';
  return 'Could not turn alerts on. Try again in a moment.';
}

export default function AlertsPanel({ items }: { items: WatchItem[] }) {
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const wallets = alertWallets(items);
  const all = items.filter((i) => i.kind === 'address').length;
  const key = wallets.join();

  useEffect(() => {
    alertsAreOn().then(setOn, () => setOn(false));
  }, []);
  // removing the last wallet leaves nothing to alert about
  useEffect(() => {
    if (!on) return;
    if (key === '') void turnOffAlerts().then(() => setOn(false));
    else void syncAlerts(items);
  }, [on, key]);

  async function toggle() {
    setBusy(true);
    setProblem('');
    try {
      await (on ? turnOffAlerts() : turnOnAlerts(items));
      setOn(!on);
    } catch (e) {
      setProblem(reason(e));
    }
    setBusy(false);
  }

  return (
    <section className="neu-raised card alerts-panel" aria-labelledby="alerts-heading">
      <div className="live-head">
        <h2 id="alerts-heading" className="label live">
          {on && <span className="pulse" aria-hidden="true" />}
          Alerts
        </h2>
        <p className="small">
          {on
            ? `On for ${wallets.length} wallet${wallets.length === 1 ? '' : 's'}. You can close this page.`
            : 'Get a notification when a wallet you watch moves money, or when one of its perps trades gets close to liquidation.'}
        </p>
        {alertsPossible() && (
          <button type="button" className={on ? 'button' : 'button primary'} disabled={busy || on === null || (!on && wallets.length === 0)} onClick={toggle}>
            {busy ? 'One moment…' : on ? 'Turn off' : 'Turn on alerts'}
          </button>
        )}
      </div>
      {problem && (
        <p className="small swap-warn" role="alert">
          {problem}
        </p>
      )}
      <p className="muted small">
        {!alertsPossible()
          ? 'This browser cannot receive alerts. On an iPhone, add Just Another Explorer to your home screen first and open it from there.'
          : wallets.length === 0
            ? 'Watch a wallet first: open it and press Watch.'
            : `Checked about every 30 seconds, so treat it as a heads-up and not a safety net: a fast price move can liquidate a trade before a message arrives. Liquidation alerts cover Jupiter Perps and GUM; 1000x does not publish its liquidation price.${all > ALERT_LIMIT ? ` Only the first ${ALERT_LIMIT} of your ${all} wallets are covered.` : ''}`}
      </p>
      <p className="muted small">Turning this on saves the addresses you watch on our server, next to an anonymous code for this browser. Turning it off deletes them.</p>
    </section>
  );
}

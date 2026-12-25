import { fetchAlertKey, saveAlerts } from './api';
import type { WatchItem } from './watchlist';

const WORKER = '/explorer/app/sw.js';
/** The server keeps ten wallets per browser. */
export const ALERT_LIMIT = 10;

export const alertsPossible = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export const alertWallets = (items: WatchItem[]) => items.filter((i) => i.kind === 'address').map((i) => i.id).slice(0, ALERT_LIMIT);

async function current(): Promise<PushSubscription | null> {
  if (!alertsPossible()) return null;
  const worker = await navigator.serviceWorker.getRegistration(WORKER);
  return (await worker?.pushManager.getSubscription()) ?? null;
}

/** Tells the server which wallets this browser watches now. Does nothing while alerts are off. */
export async function syncAlerts(items: WatchItem[]): Promise<boolean> {
  try {
    const sub = await current();
    if (!sub) return false;
    await saveAlerts(sub.endpoint, alertWallets(items));
    return true;
  } catch {
    return false;
  }
}

export async function turnOnAlerts(items: WatchItem[]): Promise<void> {
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('denied');
  const { key } = await fetchAlertKey();
  const registration = await navigator.serviceWorker.register(WORKER);
  // subscribing before the worker is running is an error
  const starting = registration.installing ?? registration.waiting;
  if (!registration.active && starting) {
    await new Promise<void>((resolve) => starting.addEventListener('statechange', () => starting.state === 'activated' && resolve()));
  }
  const sub = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  try {
    await saveAlerts(sub.endpoint, alertWallets(items));
  } catch (e) {
    await sub.unsubscribe();
    throw e;
  }
}

export async function turnOffAlerts(): Promise<void> {
  const sub = await current();
  if (!sub) return;
  await saveAlerts(sub.endpoint, []).catch(() => undefined);
  await sub.unsubscribe();
}

export const alertsAreOn = async () => (await current()) !== null;

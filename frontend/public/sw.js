/* Wallet alerts. A push arrives empty; this asks the site what happened and shows it. */
const NEWS = '/explorer/api/alerts/news';

async function show() {
  let news = [];
  try {
    const sub = await self.registration.pushManager.getSubscription();
    const answer = await fetch(NEWS, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) });
    news = (await answer.json()).news;
  } catch {
    // browsers insist that every push shows something
    news = [{ title: 'Just Another Explorer', body: 'Something changed on a wallet you watch.', url: '/explorer/watchlist' }];
  }
  await Promise.all(news.map((n) => self.registration.showNotification(n.title, { body: n.body, icon: '/explorer/app/icon-192.png', tag: n.url, data: n.url })));
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('push', (event) => event.waitUntil(show()));
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(event.notification.data));
});

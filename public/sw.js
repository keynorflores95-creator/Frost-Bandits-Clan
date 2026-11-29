const CACHE_NAME = 'fbt-shell-v11';
const SHELL = ['/', '/manifest.webmanifest', '/fbt-android.svg?v=1', '/apple-touch-icon.png?v=4', '/fbt-crest.svg?v=3'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).then(response => {
      const copy = response.clone();
      caches.open(CACHE_NAME).then(cache => cache.put('/', copy));
      return response;
    }).catch(() => caches.match('/')));
  }
});
self.addEventListener('push', event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; }
  catch { data = { title: 'Frost Bandits Clan', body: event.data?.text() || 'Tienes una nueva notificación.' }; }
  const title = data.title || 'Frost Bandits Clan';
  const options = {
    body: data.body || 'Tienes una nueva notificación del clan.',
    icon: '/apple-touch-icon.png?v=4',
    badge: '/apple-touch-icon.png?v=4',
    tag: data.tag || 'fbt-notification',
    renotify: false,
    data: { url: data.url || '/' },
    vibrate: [180, 80, 180],
  };
  event.waitUntil(self.registration.showNotification(title, options));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const client of list) {
      if (client.url.startsWith(self.location.origin) && 'focus' in client) {
        client.navigate(target);
        return client.focus();
      }
    }
    return clients.openWindow(target);
  }));
});

// Service worker van IJzer: werkt offline en toont pushmeldingen.
const CACHE = 'ijzer-v1';
const SHELL = [
  '/', '/app.css', '/manifest.webmanifest',
  '/js/app.js', '/js/store.js', '/js/stats.js', '/js/charts.js', '/js/sync.js', '/js/messages.js',
  '/icons/icon.svg', '/icons/icon-192.png', '/icons/badge.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

// Eerst het netwerk (altijd de nieuwste versie), zonder netwerk uit de cache.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(e.request);
      if (res.ok) cache.put(e.request.mode === 'navigate' ? '/' : e.request, res.clone());
      return res;
    } catch {
      return (await cache.match(e.request.mode === 'navigate' ? '/' : e.request, { ignoreSearch: true })) || Response.error();
    }
  })());
});

self.addEventListener('push', (e) => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; } catch { data = { body: e.data && e.data.text() }; }
  const title = data.title || 'Vandaag is trainingsdag 💪';
  e.waitUntil(self.registration.showNotification(title, {
    body: data.body || 'Tijd om te gaan trainen.',
    icon: '/icons/icon-192.png',
    badge: '/icons/badge.png',
    tag: data.tag || 'ijzer',
    renotify: true,
    vibrate: [120, 60, 120],
    data: { url: data.url || '/', msgIdx: data.msgIdx },
    actions: [{ action: 'start', title: 'Start training' }],
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const d = e.notification.data || {};
  let url = d.url || '/';
  if (e.action === 'start') url = url.replace(/#.*$/, '') + '#/training';
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const client = all.find((c) => new URL(c.url).origin === location.origin);
    if (client) {
      await client.focus();
      if (d.msgIdx != null) client.postMessage({ type: 'motivatie', idx: d.msgIdx });
      if (e.action === 'start') client.postMessage({ type: 'goto', hash: '#/training' });
      return;
    }
    await self.clients.openWindow(url);
  })());
});

/* Offline support: newest version when online, saved copy when not. Only touches its own caches. */
const CACHE = "hardop-4", FILES = ["./", "style.css", "speech.js", "content.js", "art.js", "game.js", "content.nl.js", "app.js", "manifest.webmanifest", "icon-192.png", "icon-180.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("hardop-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url), font = /fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (e.request.method !== "GET" || (u.origin !== location.origin && !font)) return;
  const fresh = () => fetch(e.request).then(r => { if (r.ok || r.type === "opaque") { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); } return r; });
  e.respondWith(font ? caches.match(e.request).then(r => r || fresh()) : fresh().catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === "navigate" ? caches.match("./") : Response.error()))));
});

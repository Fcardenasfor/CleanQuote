// CleanQuote service worker: precache shell, SWR for static, network-first for geocode, never cache private APIs.
const VERSION = "cq-v1";
const SHELL = ["/", "/index.html", "/css/app.css", "/js/app.js", "/js/estimate.js", "/data/rates.json", "/manifest.webmanifest"];
const PRIVATE = [/^\/api\/agent/, /^\/api\/proposals/, /^\/api\/auth/, /^\/console/];

self.addEventListener("install", (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL))));
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim())));
self.addEventListener("message", (e) => { if (e.data === "SKIP_WAITING") self.skipWaiting(); });

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || PRIVATE.some((r) => r.test(url.pathname))) return; // network only
  if (url.pathname.startsWith("/api/geocode")) {            // network-first, fall back to cache
    e.respondWith(fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request).then((r) => r ?? Response.json({ error: { code: "OFFLINE", message: "You're offline. Enter the address manually." } }, { status: 503 }))));
    return;
  }
  e.respondWith(caches.match(e.request).then((cached) => {    // stale-while-revalidate
    const network = fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => cached);
    return cached ?? network;
  }));
});

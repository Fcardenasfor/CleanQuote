// CleanQuote service worker. Bump VERSION on every shell change.
const VERSION = "v5";
const SHELL_CACHE = `cq-shell-${VERSION}`;
const PAGE_CACHE = `cq-pages-${VERSION}`;
const SHELL = [
  "/", "/offline.html", "/how-it-works/", "/resources/", "/guide/",
  "/css/tokens.css", "/css/app.css", "/css/console.css",
  "/js/app.js", "/js/estimate.js", "/js/geocode.js", "/js/sw-register.js", "/js/auth.js", "/js/account.js", "/js/console.js", "/js/diff.js",
  "/data/rates.json", "/vendor/supabase.js", "/manifest.webmanifest",
  "/icons/icon.svg", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/icon-maskable-512.png", "/icons/apple-touch-icon.png",
];
const NEVER = [/^\/api\//, /^\/js\/config\.js$/, /^\/console\//, /^\/account\//];
const isNever = (url) => NEVER.some((r) => r.test(url.pathname));

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) =>
      // tolerate missing optional entries; only offline.html is mandatory
      Promise.all(SHELL.map((u) => cache.add(u).catch(() => { if (u === "/offline.html") throw new Error("offline.html missing"); }))))
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("cq-") && k !== SHELL_CACHE && k !== PAGE_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (req.headers.has("authorization") || req.headers.has("range")) return;
  if (isNever(url)) {
    // Sensitive/dynamic: never stored. Console/account navigations still get the offline page on failure.
    if (req.mode === "navigate" && !/^\/api\//.test(url.pathname)) {
      event.respondWith(fetch(req).catch(() => caches.match("/offline.html")));
    }
    return;
  }
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) { const copy = res.clone(); caches.open(PAGE_CACHE).then((c) => c.put(req, copy)); }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match("/offline.html")))
    );
    return;
  }
  // Static assets: stale-while-revalidate
  event.respondWith(
    caches.open(SHELL_CACHE).then((cache) =>
      cache.match(req).then((hit) => {
        const net = fetch(req).then((res) => {
          if (res.ok && res.type === "basic") cache.put(req, res.clone());
          return res;
        }).catch(() => hit);
        return hit || net;
      })
    )
  );
});

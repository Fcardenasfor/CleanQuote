# 2. PWA installability (iPhone and Android) and when to use Capacitor

Re-check before implementing: MDN "Making PWAs installable" — https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable and "Web app manifest", "Service Worker API".

## Baseline requirements (all browsers)

1. Served over **HTTPS** (Netlify gives this free, including `*.netlify.app` and custom domains).
2. A **web app manifest** linked from every page: `<link rel="manifest" href="/manifest.webmanifest">`.
3. A **service worker** registered from the site root (scope `/`) for offline support and fast repeat loads.

### Manifest (minimum we ship)

```json
{
  "name": "CleanQuote — Cleaning Estimates",
  "short_name": "CleanQuote",
  "id": "/",
  "start_url": "/?source=pwa",
  "scope": "/",
  "display": "standalone",
  "background_color": "#ffffff",
  "theme_color": "#0f766e",
  "description": "Transparent cleaning estimates in minutes.",
  "icons": [
    { "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png" },
    { "src": "/icons/maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ],
  "screenshots": [
    { "src": "/screens/narrow.png", "sizes": "1080x1920", "type": "image/png", "form_factor": "narrow" },
    { "src": "/screens/wide.png", "sizes": "1920x1080", "type": "image/png", "form_factor": "wide" }
  ]
}
```

Serve it with `Content-Type: application/manifest+json` (set in `netlify.toml` headers).

## Android (Chrome, Edge, Samsung Internet)

- Chromium's install criteria: HTTPS; manifest with `name` or `short_name`, **192 px and 512 px icons**, `start_url`, `display` of `standalone`/`fullscreen`/`minimal-ui` (or `window-controls-overlay`); `prefer_related_applications` not `true`.
- Chrome no longer requires a service worker with a `fetch` handler just to be installable, but we ship one for offline use.
- Install UI: browser menu "Install app", plus the **`beforeinstallprompt`** event (Chromium only). Capture it, show our own "Install CleanQuote" button, call `prompt()` on click. Listen for `appinstalled`.
- `screenshots` + `description` give the richer install dialog.
- Optional: a Trusted Web Activity (Bubblewrap) to list the same PWA in Google Play — no Capacitor needed.

## iPhone / iPad (Safari and all iOS browsers, which use WebKit)

- **No `beforeinstallprompt`** and no automatic prompt. Users install with **Share → Add to Home Screen** (Safari; recent iOS versions also offer it in other browsers). Show a small, dismissible "How to install on iPhone" hint when `navigator.standalone` is false on iOS.
- Add `<link rel="apple-touch-icon" href="/icons/apple-touch-icon-180.png">` (iOS ignores manifest icons for the home-screen icon in some versions).
- Recent iOS versions read `display` from the manifest; keep `<meta name="apple-mobile-web-app-capable" content="yes">` for older ones, plus `apple-mobile-web-app-status-bar-style` and `viewport-fit=cover` with `env(safe-area-inset-*)` padding.
- **Web Push** works only for home-screen-installed web apps (iOS/iPadOS 16.4+), after a user gesture.
- Storage of an installed web app can be cleared by the OS if unused; keep anything important (saved quotes) exportable, or on the server.
- EU note: Apple changed and then restored home-screen web apps in the EU in 2024; behaviour can change per iOS release — test on a real device.

## Service worker strategy for CleanQuote

- **Precache** the app shell (HTML, CSS, JS, icons, `rates.json`) with a versioned cache name; delete old caches in `activate`.
- **Network-first** for `/api/*` GET (geocode); never cache POSTs or anything under `/api/agent*`, `/api/admin*`.
- **Stale-while-revalidate** for static assets.
- Offline: the estimate still calculates (pure JS + cached rates); address lookup shows "offline — enter address manually".
- Update flow: new SW waits → show "Update available, reload" → `skipWaiting()` on click.
- Write by hand (~80 lines) to avoid dependencies; Workbox is fine if a build step is added later.

## When do you need a native wrapper (Capacitor)?

PWA is enough for CleanQuote. Choose **Capacitor** (wraps the same web code in a native shell) only if you need:

| Need | PWA? | Capacitor? |
|---|---|---|
| Install from home screen, offline, camera via `<input type="file" capture>`, geolocation | Yes | — |
| Listing in the **Apple App Store** (discoverability, enterprise distribution) | No | Yes |
| Push notifications on iOS < 16.4 or without home-screen install | No | Yes |
| Background location / geofencing, background tasks, Bluetooth, NFC on iOS, contacts, HealthKit | No/limited | Yes |
| In-app purchases (store billing) | No | Yes |
| Guaranteed persistent storage on iOS | Weak | Yes |

Costs of Capacitor: Apple Developer Program ($99/year) and Google Play ($25 once), Xcode on a Mac, store review cycles. That breaks the "zero required subscriptions" goal, so treat it as a later option.

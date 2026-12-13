---
name: pwa-service-worker
description: "Make CleanQuote installable and offline-capable: manifest, icons, service worker caching and updates. Use for anything in manifest.webmanifest, sw.js or install UI."
user-invocable: false
---

# pwa-service-worker

Shared by: mobile-pwa-expert, netlify-engineer, qa-engineer

- Manifest: `name`, `short_name`, `id`, `start_url`, `scope`, `display: standalone`, colours, icons 192/512 + maskable 512, screenshots (narrow/wide), description. Served as `application/manifest+json`.
- SW: versioned precache of app shell + `rates.json`; delete old caches on `activate`; stale-while-revalidate for static; network-first for `GET /api/geocode`; **never cache** `/api/agent*`, `/api/proposals*`, `/api/auth*` or any POST.
- Update flow: waiting SW → "Update available" → `skipWaiting` on click → reload.
- Offline: estimate still works; address lookup shows manual entry.
- Install button via `beforeinstallprompt` (Chromium); iOS hint for Share → Add to Home Screen. Details: `docs/02-pwa-installability.md`.

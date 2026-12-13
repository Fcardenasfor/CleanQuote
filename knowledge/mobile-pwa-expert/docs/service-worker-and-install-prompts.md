# Service worker and install prompts (Android and iOS)
Sources: https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers · https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/How_to/Trigger_install_prompt · https://web.dev/learn/pwa/installation-prompt · https://web.dev/learn/pwa/service-workers (read 2026-12-13)

Service worker
- Register from a page: `navigator.serviceWorker.register("/sw.js")`; scope defaults to the script's directory — keep `sw.js` at the root for scope `/`. HTTPS only.
- Lifecycle: `install` (precache with `caches.open(v).addAll([...])`, wrapped in `event.waitUntil`) → `activate` (delete old caches) → `fetch` (`event.respondWith(...)`).
- A new SW waits until old clients close unless it calls `self.skipWaiting()`; `clients.claim()` takes control of open pages.
- Serve `sw.js` with `Cache-Control: no-cache` so updates are picked up.

Install prompts
- Chromium browsers fire **`beforeinstallprompt`**: call `preventDefault()`, keep the event, show your own Install button, call `event.prompt()` on click, read `await event.userChoice`. The event can be used once. Listen for **`appinstalled`**.
- MDN: the browser may also show its own install icon/menu item; the prompt shows at least the app name and icon.
- **iOS/iPadOS Safari has no `beforeinstallprompt`**; users install with Share → **Add to Home Screen**. Detect standalone with `window.matchMedia('(display-mode: standalone)')` or `navigator.standalone` and show a short instruction instead. Provide `<link rel="apple-touch-icon" href="/icons/apple-touch-icon-180.png">`.

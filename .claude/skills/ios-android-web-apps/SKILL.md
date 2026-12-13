---
name: ios-android-web-apps
description: "Platform differences for installed web apps on iPhone (WebKit) and Android (Chromium). Use when testing or designing mobile behaviour."
user-invocable: false
---

# ios-android-web-apps

Shared by: mobile-pwa-expert, ux-designer-apple-hig, qa-engineer

- iOS: no `beforeinstallprompt`; install via Share → Add to Home Screen; `apple-touch-icon` 180 px; `navigator.standalone`; safe areas with `viewport-fit=cover`; web push only for home-screen apps (16.4+); storage may be evicted.
- Android: install prompt and menu install; maskable icons; richer install UI with screenshots.
- Both: test on real devices; 100vh issues → use `dvh`; respect text-size settings; `inputmode`/`autocomplete` on fields (`street-address`, `postal-code`).
- Native wrapper (Capacitor) is **out of scope** (decision).

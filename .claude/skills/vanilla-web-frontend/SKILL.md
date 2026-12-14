---
name: vanilla-web-frontend
description: "Build the CleanQuote front end with plain HTML, CSS and JavaScript ES modules, no framework or bundler. Use when writing anything under public/."
user-invocable: false
---

# vanilla-web-frontend

Shared by: supabase-auth-engineer, mobile-pwa-expert, ui-designer-apple-liquid-glass, ux-designer-apple-hig, agent-console-engineer, nominatim-integration-expert, pricing-domain-expert

- Semantic HTML, `<script type="module">`, no inline scripts or `eval` (CSP `script-src 'self'`).
- CSS: custom properties for tokens (colour, radius, blur, spacing), mobile-first, `clamp()` type scale, logical properties, `env(safe-area-inset-*)`.
- JS: small modules, no global state soup; render with `textContent`/DOM APIs. **Never `innerHTML` with user, API or agent text.**
- `fetch` only to same-origin `/api/*`. Handle loading, error and offline states.
- Format money with `Intl.NumberFormat`; units labelled.
- No dependencies in the browser unless the architect approves.

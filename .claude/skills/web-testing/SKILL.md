---
name: web-testing
description: "Test CleanQuote with Vitest, Playwright and axe, mocking all external APIs. Use when writing or running tests."
user-invocable: false
---

# web-testing

Shared by: qa-engineer, mobile-pwa-expert, agent-console-engineer, nominatim-integration-expert, supabase-auth-engineer

- Unit/function: Vitest. Call function handlers with `new Request(...)`; mock `fetch`, the Anthropic client and Blobs (in-memory fake).
- E2E: Playwright against `npx netlify dev`; devices `iPhone 15` and `Pixel 7`; Chromium + WebKit; run with `--trace off`.
- Accessibility: `@axe-core/playwright` on each page/state; fail on serious/critical.
- Offline: `context.setOffline(true)` after first load → estimate still works.
- **Never call real Nominatim, Claude or GitHub in automated tests.**
- Must-have cases: pricing rules; geocode cache/throttle/UA; login lockout; chat refuses without session and never calls Claude without a user message; allow-list; approve → stale sha; one commit for multi-file.
- Keep tests fast; one command `npm test`.

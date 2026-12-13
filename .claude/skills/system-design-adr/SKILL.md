---
name: system-design-adr
description: "Architecture rules and decision records for CleanQuote. Use when designing modules, APIs, data shapes or changing a fixed decision."
user-invocable: false
---

# system-design-adr

Shared by: software-architect, netlify-engineer, security-expert

- Fixed architecture: **static front end in `public/` + Netlify Functions in `netlify/functions/` + Netlify Blobs. No other servers, no database service.** See `docs/03-architecture-netlify.md` and `docs/decisions.md`.
- Keep boundaries: `public/js/estimate.js` (pure pricing), `public/js/geocode.js` (client for `/api/geocode`), `shared/` (server helpers: auth, ratelimit, allowlist, github, agents), one function per endpoint.
- Function APIs: JSON in/out, `{ error: { code, message } }` on failure, correct status codes (400/401/403/404/409/429/5xx).
- Record any new or changed decision as an ADR in `docs/adr/NNNN-title.md`: Context, Decision, Consequences, Status. Never silently break a decision in `docs/decisions.md`; ask the orchestrator to raise it with the user.

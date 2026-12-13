---
name: external-http-apis
description: "Call third-party HTTP APIs safely from Netlify Functions: timeouts, one retry, caching, identification. Use for Nominatim and GitHub calls."
user-invocable: false
---

# external-http-apis

Shared by: nominatim-integration-expert, agent-console-engineer, netlify-engineer

- Always set a timeout (`AbortSignal.timeout(5000)` for Nominatim, 10000 for GitHub).
- Retry at most **once**, only on network error/5xx, with a short delay. Never retry 4xx. No loops.
- Send an identifying `User-Agent` (`GEOCODER_UA` / `CleanQuote-AgentConsole`).
- Cache successful GET results (Blobs + CDN headers) keyed by a normalised request.
- Trim responses to the fields the client needs; never pass raw upstream errors or headers to the browser.
- Base URLs come from env vars so providers can be swapped without a code change.

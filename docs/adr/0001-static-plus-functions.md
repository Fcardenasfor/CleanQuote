# 0001. Static PWA plus Netlify Functions and Blobs, no other servers

Status: accepted (implements D1–D9)

## Context
CleanQuote needs a public estimator (no login, D3), Nominatim lookups that must be proxied, throttled to 1 req/s and cached (D2), and a password-gated Agent Console (D4) that calls the Claude API (only on a user message, D8) and commits approved changes to `main` with a repo-scoped PAT (D5, D6). Budget: Netlify Free plan, no paid services (D7, D9).

## Decision
We will serve the app as static files from `public/`, run all server logic in Netlify Functions (`netlify/functions/*.mts`, one per endpoint, JSON in/out, errors as `{ error: { code, message } }`), and keep all state in Netlify Blobs stores: `geocode-cache`, `ratelimit`, `sessions`, `proposals` (strong consistency), `jobs` (strong), `usage`. Pricing (`estimate()`) is pure and runs in the browser. Approved proposals are committed as one commit through the GitHub Git Data API; the push to `main` triggers the Netlify production deploy.

## Consequences
+ Free-plan hosting, CDN, Deploy Previews, instant rollback, no server ops; secrets stay in Functions-scoped env vars.
+ Estimator works offline after first load (service worker + cached `rates.json`); only address search needs the network.
− Each request ≤ 60 s; long agent work needs a `-background` function (≤ 15 min) and client polling of `jobs`.
− No shared memory: rate limits and the 1 req/s Nominatim gate use Blobs and are approximate under concurrency.
− Approve-to-`main` means a bad approved change ships to production; mitigated by the server-side allow-list, CI tests and Netlify rollback.

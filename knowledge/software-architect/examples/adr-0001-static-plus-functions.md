# 0001. Static PWA plus Netlify Functions, no other servers

Status: accepted (implements D1, D7)

## Context
CleanQuote needs a public estimator (no login), an address lookup that must be proxied and cached (Nominatim policy), and a login-gated console (D12 later replaced the password with Supabase Auth + super_admin) that calls the Claude API and GitHub with secrets. Budget: free tiers.

## Decision
We will serve the app as static files from `public/`, run all server logic in Netlify Functions (`netlify/functions/*.mts`), and store state in Netlify Blobs. We will not run any other server or database.

## Consequences
+ Free-plan hosting, global CDN, Deploy Previews, rollbacks, no server ops.
+ Secrets stay in Functions-scoped env vars.
− Each request ≤ 60 s; long agent jobs need a background function (≤ 15 min) and polling.
− No shared memory between invocations: rate limits and caches use Blobs (approximate under concurrency).

# 3. Architecture: static Netlify site + Netlify Functions

Re-check: https://docs.netlify.com/build/functions/configuration/ (limits), /build/functions/background-functions/, /build/data-and-storage/netlify-blobs/, /build/functions/environment-variables/.

## Netlify facts that shape the design (read Dec 2026)

| Limit / feature | Value |
|---|---|
| Synchronous function execution limit | **60 s** (not configurable) |
| Background function limit | **15 min** (file name ends in `-background`; caller gets `202` immediately, no response body) |
| Streamed response payload | **20 MB** |
| Scheduled functions | **30 s** limit (use them to *kick* background functions) |
| Function API | `export default async (req: Request, context: Context) => Response` plus `export const config = { path, method }` |
| Blobs | `getStore(name)`, `set / get / setJSON / get(key,{type:'json'}) / delete / list`, metadata per key; no extra service to provision |
| Env vars | Set in UI/CLI, scope to **Functions** only, mark **secret**; read with `Netlify.env.get("NAME")` or `process.env.NAME` |
| Deploys | Every push to the production branch auto-builds and deploys; branches/PRs get Deploy Previews; instant rollback |

Plan/pricing: the Free plan is credit-based; check current monthly allowances at https://www.netlify.com/pricing/ before launch. The app's own traffic (static files, a few function calls) is small.

## Repository layout

```
/
├─ public/                      # published as-is (no build framework)
│  ├─ index.html                # estimator (wizard)
│  ├─ console/index.html        # Agent Console (Supabase login, super_admin only, D12)
│  ├─ account/{login,signup,reset}.html  # Supabase Auth pages (optional for customers)
│  ├─ css/app.css
│  ├─ js/{app.js, estimate.js, geocode.js, console.js, auth.js, sw-register.js}
│  ├─ data/rates.json           # pricing config
│  ├─ data/agents.json          # generated at build from .claude/agents
│  ├─ manifest.webmanifest, sw.js, icons/
├─ netlify/functions/
│  ├─ geocode.mts               # GET  /api/geocode?q=        Nominatim proxy + cache
│  ├─ reverse.mts               # GET  /api/reverse?lat=&lon=
│  ├─ agents.mts                # GET  /api/agents            (or use static agents.json)
│  ├─ agent-chat.mts            # POST /api/agent/chat        streams Claude reply
│  ├─ agent-job-background.mts  # long agent jobs (≤15 min)
│  ├─ agent-job-status.mts      # GET  /api/agent/job/:id
│  ├─ proposals.mts             # GET/POST list, reject
│  └─ proposal-approve.mts      # POST /api/proposals/:id/approve → GitHub commit
├─ shared/                      # code used by functions (allow-list, auth, rate limit)
├─ scripts/build-agents.mjs     # reads .claude/agents/*.md → public/data/agents.json
├─ tests/ (unit + e2e)
├─ .claude/agents/*.md          # agent definitions
├─ netlify.toml, package.json, docs/
```

## netlify.toml (sketch)

```toml
[build]
  publish = "public"
  command = "node scripts/build-agents.mjs"

[functions]
  node_bundler = "esbuild"
  included_files = [".claude/agents/**"]

[[headers]]
  for = "/*"
  [headers.values]
    Content-Security-Policy = "default-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'"
    X-Content-Type-Options = "nosniff"
    Referrer-Policy = "strict-origin-when-cross-origin"
    Permissions-Policy = "geolocation=(self), camera=(), microphone=()"

[[headers]]
  for = "/manifest.webmanifest"
  [headers.values]
    Content-Type = "application/manifest+json"

[[headers]]
  for = "/sw.js"
  [headers.values]
    Cache-Control = "no-cache"
```

The browser only ever calls `'self'` (the functions), so the CSP can stay strict: no third-party origins.

## Environment variables (all Functions-scoped; secrets marked secret)

| Name | Purpose | Secret |
|---|---|---|
| `ANTHROPIC_API_KEY` | Claude API (Agent Console only) | yes |
| `GITHUB_TOKEN` | fine-grained PAT, this repo only | yes |
| `GITHUB_REPO` | `owner/name` | no |
| `GITHUB_BRANCH` | `main` | no |
| `SUPABASE_URL` | `https://<ref>.supabase.co` (also public in the browser) | no |
| `SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…` (public by design; RLS protects data). **Never** the secret/service_role key (D14) | no |
| `GEOCODER_URL` | `https://nominatim.openstreetmap.org` (switchable) | no |
| `GEOCODER_UA` | `CleanQuote/1.0 (+https://<site>)` | no |
| `AGENT_DAILY_MESSAGE_CAP`, `AGENT_MAX_TOKENS` | cost guards | no |

## Blobs stores

| Store | Keys | Notes |
|---|---|---|
| `geocode-cache` | sha256(normalised query) | value = trimmed result; metadata `{ fetchedAt }` |
| `ratelimit` | `nominatim:last`, `chat:<session>:<hour>`, `login:<ip>:<hour>` | approximate counters (eventual consistency is acceptable at this scale) |
| `sessions` | session id | optional server-side revocation list |
| `proposals` | proposal id | `{ agent, files[{path, content, baseSha}], summary, status, createdAt }` |
| `jobs` | job id | progress + result of background agent jobs |

Use `getStore({ name, consistency: "strong" })` for proposals and jobs (read-after-write needed).

## Request flow

```
Browser (static PWA) ──► /api/geocode ──► Blobs cache? ──► Nominatim (≤1 rps)
                    ──► estimate.js (in browser, no network)
Console (cookie) ───► /api/agent/chat ──► Claude API (stream) ──► proposal → Blobs
                    ──► /api/proposals/:id/approve ──► GitHub Contents/Git Data API
                                                          └─► push to main ─► Netlify build & deploy
```

Local development: `npx netlify dev` runs the static site, functions and a local Blobs sandbox together; `netlify env:import` / linked site env for secrets (never commit `.env`).

## Auth with Supabase (D12–D14)

- **Supabase Auth** (Free plan) is the only external service besides Nominatim, Claude and GitHub. It's managed, so we still run no servers of our own.
- The browser uses `supabase-js` with `SUPABASE_URL` and the **publishable key** for sign up, log in, log out, forgot password and Continue with Google.
- `public.profiles(id → auth.users, role default 'user')` has RLS that only lets a user select their own row. There are no insert/update/delete grants, and a trigger blocks role changes. The first `super_admin` is set by hand in the SQL editor.
- Every console Function (`agent-chat`, `agent-job-*`, `proposals`, `approve`) runs `shared/supabase-guard.ts` on **every request**. The guard:
  - verifies the Bearer access token against JWKS (`/auth/v1/.well-known/jwks.json`) with iss/aud/exp checks;
  - reads the caller's role through `/rest/v1/profiles` using the publishable key plus the user's token;
  - returns 401 or 403 unless the role is `super_admin`.
- Estimator endpoints (`geocode`, `reverse`) stay **open, with no token** (D3).
- CSP gets `connect-src 'self' https://<ref>.supabase.co`, plus `https://accounts.google.com` only if a Google button script is ever used. We use the redirect flow, so no extra script is needed.
- Coverage is nationwide US (D13). There is no base location or radius env var.

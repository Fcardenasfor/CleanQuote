# CleanQuote build contracts (v1.1, 2026-12-14, Vera; v1.1 records accepted builder deviations)

Binding for the parallel build. If a contract is wrong, **do not improvise across a boundary**: implement your side as written and report it in your Handoff. `docs/decisions.md` wins over this file.

## 1. Layout and ownership (exactly one owner per file)
| Owner | Files |
|---|---|
| **Penny** | `public/js/estimate.js`, `public/data/rates.json`, `tests/unit/estimate.test.mjs` |
| **Atlas** | `netlify/functions/geocode.mts`, `netlify/functions/reverse.mts`, `shared/geocode.ts`, `public/js/geocode.js`, `tests/unit/geocode*.test.mjs`, `tests/mocks/nominatim-mock.mjs`, `tests/fixtures/nominatim/**` |
| **Wren** | every `public/**/*.html` except `offline.html` (`index.html`, `how-it-works/`, `resources/`, `guide/`, `console/`, `account/{login,signup,reset}/`, `404.html`), `public/js/app.js`, `tests/e2e/estimator.spec.mjs`, `tests/e2e/pages.spec.mjs` |
| **Sable** | `public/css/tokens.css`, `public/css/app.css`, `public/css/console.css` (header/footer visuals live in `app.css`) |
| **Pip** | `public/manifest.webmanifest`, `public/sw.js`, `public/js/sw-register.js`, `public/offline.html`, `public/icons/**`, `tests/e2e/pwa.spec.mjs` |
| **Sol** | `supabase/migrations/0001_profiles.sql`, `public/js/auth.js`, `public/js/account.js`, `shared/supabase-guard.ts`, `netlify/functions/me.mts`, `scripts/build-config.mjs` (writes `public/js/config.js`), `tests/mocks/supabase-mock.mjs`, `tests/unit/guard.test.mjs`, `tests/e2e/helpers.mjs`, `tests/e2e/auth.spec.mjs` |
| **Kit** | `scripts/build-agents.mjs` (writes `shared/generated/agents.json`), `netlify/functions/{agents,agent-chat,proposals,proposal-approve}.mts`, `shared/{agents,allowlist,ratelimit,github,anthropic,diff,proposals}.ts` (`proposals.ts` = shared proposal store/validation helpers, accepted v1.1), `public/js/console.js`, `public/js/diff.js`, `tests/mocks/{anthropic,github}-mock.mjs`, `tests/unit/{allowlist,ratelimit,chat,proposals,approve,build-agents}.test.mjs`, `tests/e2e/console.spec.mjs` |
| **Juno** | `netlify.toml`, `package.json`, `.gitignore`, `.env.example`, `README.md` (deploy/run section), `scripts/build.mjs`, `scripts/dev.mjs`, `scripts/check-secrets.mjs`, `shared/{http,blobs}.ts`, `playwright.config.mjs`, `tests/mocks/serve-e2e.mjs`, `tests/unit/{http,blobs,config}.test.mjs` |

**`shared/` lives at the repo root.** Functions import it by relative path **with the `.ts` extension**: `import { requireSuperAdmin } from "../../shared/supabase-guard.ts";`. esbuild (`node_bundler = "esbuild"`) bundles it; Node ≥22.18 runs it in unit tests by type stripping. Therefore: **erasable TypeScript only** (types/interfaces/`as`; no `enum`, `namespace`, parameter properties, decorators); no path aliases. Generated JSON is imported with `import data from "../../shared/generated/agents.json" with { type: "json" };`.
Function rules: `export default async (req: Request, context: Context) => Response` + `export const config = { path, method }`. Read env **inside the handler via `process.env`** (never `Netlify.env`, never at module top level), so tests can set it. From `context` use only `context.ip` and `context.params`. No SDKs for Anthropic/GitHub/Supabase on the server (plain `fetch`); allowed runtime deps: `jose`, `@netlify/blobs`.
Generated / git-ignored: `shared/generated/`, `public/vendor/`, `public/js/config.js`, `.netlify/`, `test-results/`, `playwright-report/`.

## 2. Commands (Juno)
- `npm run build` → `node scripts/build.mjs`: runs `scripts/build-agents.mjs`, `scripts/build-config.mjs`, copies `node_modules/@supabase/supabase-js/dist/umd/supabase.js` → `public/vendor/supabase.js`. Netlify `[build] command = "npm run build"`, `publish = "public"`.
- `npm run dev` → `npm run build && npx --yes netlify-cli dev` (netlify-cli is **not** a devDependency, fetched via npx, accepted v1.1; `[dev] framework="#static"`, `publish="public"`, `port=8888`, `autoLaunch=false`). Real local Blobs sandbox; env from shell/`.env`.
- `npm run dev:lite` (documented fallback, also the default e2e server) → `npm run build && node scripts/dev.mjs`: zero-dependency Node server on `PORT` (8888): serves `public/` (dir → `index.html`, 404 → `404.html`), routes requests to `netlify/functions/*.mts` by their `config.path` (string or array, `:param` segments, method check), passes `{ ip, params }` as context, applies the `[[headers]]` from `netlify.toml` (parsed with `smol-toml`, devDependency), appends env `CSP_EXTRA_CONNECT` (space-separated origins) to `connect-src`, sets `CQ_BLOBS=memory`.
- `npm test` → `node --test "tests/unit/**/*.test.mjs"` (no network; mocks started in-process). `pretest` runs `node scripts/build-agents.mjs` so `shared/generated/agents.json` exists.
- `npm run test:e2e` → `playwright test` · `npm run check:secrets` → greps repo + `public/` for `sk-ant-`, `ghp_`, `github_pat_`, `sb_secret_`, `service_role`.
- `engines.node: ">=22.18"`. devDeps: `@playwright/test` (pinned), `@axe-core/playwright`, `smol-toml` (netlify-cli via npx). deps: `jose`, `@netlify/blobs`, `@supabase/supabase-js` (vendored to the browser only).

## 3. Shared server modules (signatures are fixed)
```ts
// shared/http.ts (Juno)
json(status: number, body: unknown, headers?: Record<string,string>): Response   // content-type json, cache-control no-store; caller headers override defaults case-insensitively (Headers.set)
apiError(status: number, code: ErrorCode, message: string, headers?): Response   // body { error: { code, message } }
sameOrigin(req: Request): boolean  // POST guard: Origin header === new URL(req.url).origin, or listed in env ALLOWED_ORIGINS (comma list)
type ErrorCode = "BAD_REQUEST"|"UNAUTHORIZED"|"FORBIDDEN"|"NOT_FOUND"|"METHOD_NOT_ALLOWED"|"PAYLOAD_TOO_LARGE"|"RATE_LIMITED"
  |"NOT_PENDING"|"STALE"|"PATH_NOT_ALLOWED"|"UPSTREAM"|"NOT_CONFIGURED"|"AUTH_UNAVAILABLE"|"INTERNAL"
// shared/blobs.ts (Juno): Netlify Blobs, or an in-memory Map when process.env.CQ_BLOBS === "memory"
store(name: "geocode-cache"|"ratelimit"|"proposals"): { get(key, {type:"json"}): Promise<any|null>; setJSON(key, v): Promise<void>;
  delete(key): Promise<void>; list({prefix?}): Promise<{ blobs: {key:string}[] }> }   // proposals uses consistency "strong"
resetMemoryStores(): void   // tests only
// shared/supabase-guard.ts (Sol)
requireSuperAdmin(req: Request, opts?: { fetchImpl?: typeof fetch }): Promise<
  { ok: true; userId: string; email: string|null; role: "super_admin" } | { ok: false; response: Response }>
// shared/ratelimit.ts (Kit)
hit(key: string, limit: number, windowSec: number): Promise<{ ok: boolean; count: number; retryAfter: number }>
```
Guard behaviour (knowledge/supabase-auth-engineer/examples/verify-token.mjs, adapted): Bearer token → `jose.jwtVerify` with `createRemoteJWKSet(${SUPABASE_URL}/auth/v1/.well-known/jwks.json)` cached **per SUPABASE_URL**, `issuer ${SUPABASE_URL}/auth/v1`, `audience "authenticated"`, alg ES256/RS256, `role==="authenticated"`, not anonymous → else **401 UNAUTHORIZED**. Then `GET ${SUPABASE_URL}/rest/v1/profiles?id=eq.<sub>&select=role` with `apikey: SUPABASE_PUBLISHABLE_KEY` + `Authorization: Bearer <token>` → 401 from PostgREST → 401; other failure/network → **503 AUTH_UNAVAILABLE** (fail closed); role ≠ `super_admin` → **403 FORBIDDEN**. Env missing → 503 NOT_CONFIGURED. Every console function calls it **first**, before body parsing, rate limits or Blobs.

## 4. HTTP API (all JSON errors: `{ "error": { "code", "message" } }`; messages are user-safe, never upstream text)
Every response from a console endpoint has `Cache-Control: no-store`. Any guarded endpoint: 401/403/503 per §3. Wrong method → 405. POSTs: `sameOrigin` false → 403 FORBIDDEN.

**Public (no auth, D3)** — Atlas
- `GET /api/geocode?q=<5..200 chars>` → 200 `{ "candidates": Address[] (≤5), "attribution": "© OpenStreetMap contributors" }` (`[]` if none). Non-US results are **returned with `covered:false`** so the UI can say "US addresses only" (upstream search does **not** send `countrycodes=us`, accepted v1.1). 400 BAD_REQUEST · 429 RATE_LIMITED + `Retry-After` · 502 UPSTREAM. `Cache-Control: public, max-age=86400`.
- `GET /api/reverse?lat=<-90..90>&lon=<-180..180>` → 200 `{ "candidate": Address|null, "attribution" }`; same errors.
- Upstream: `${GEOCODER_URL}/search?format=jsonv2&addressdetails=1&limit=5&q=…` (no `countrycodes`) / `/reverse?format=jsonv2&addressdetails=1&lat&lon`, header `User-Agent: GEOCODER_UA`, 8 s timeout. Cache in `geocode-cache` 30 days. Global upstream throttle 1 req/s (key `nominatim:last`); per-IP `hit("geo:"+sha256(ip).slice(0,16), 30, 600)`.
```ts
type Address = { label: string; lat: number; lon: number; countryCode: string /* lowercase iso2 */; state: string|null;
  locality: string|null; postcode: string|null; precision: "house"|"street"|"area"; covered: boolean /* countryCode in ["us"] */ }
```
**Guarded (super_admin)**
- `GET /api/me` (Sol) → 200 `{ "userId", "email", "role": "super_admin" }`. Used by the console to decide gate vs app.
- `GET /api/agents` (Kit) → 200 `{ "agents": AgentPublic[] }` sorted by name.
```ts
type AgentPublic = { name: string /* front-matter name = file basename */; displayName: string /* "Vera" from "Your name is **Vera**" */;
  description: string; personality: string /* "## Who you are" paragraph, else description */; model: "opus"|"sonnet"|"haiku"|string;
  modelId: "claude-opus-5-5"|"claude-sonnet-5-5"|"claude-haiku-5-5"; color: string|null; file: string /* ".claude/agents/x.md" */;
  knowledgeDir: string /* "knowledge/<name>/" */; knowledgeFiles: string[] /* repo-relative */ }
// shared/generated/agents.json = AgentPublic & { system: string /* md body */; knowledge: string /* "=== path ===\n<text>" joined, ≤60 000 chars, truncation noted */ }
```
Model map (one place, `shared/agents.ts`): opus→`claude-opus-5-5`, sonnet→`claude-sonnet-5-5`, haiku→`claude-haiku-5-5`, inherit/missing/unknown→`claude-opus-5-5`.
- `POST /api/agent/chat` (Kit). Request `{ "agent": "<name>", "messages": [{ "role": "user"|"assistant", "content": string }] }` — ≤10 messages, ≤20 000 chars total, last is `user`. Pre-stream errors as JSON: 400 BAD_REQUEST, 404 NOT_FOUND (agent), 413 PAYLOAD_TOO_LARGE, 429 RATE_LIMITED + `Retry-After` (per user `hit("chat:"+userId, 20, 3600)`, global `hit("chat:global", AGENT_DAILY_MESSAGE_CAP||100, 86400)`), 503 NOT_CONFIGURED (no ANTHROPIC_API_KEY). Success: `200 text/event-stream`, each event one line `data: <json>\n\n`:
```
{"type":"text","text":"…"}                                  // assistant text delta (any round)
{"type":"tool","name":"read_file"|"propose_change","path":"…"}  // status line; path optional
{"type":"proposal","proposal":ProposalSummary}               // after a propose_change was validated and stored
{"type":"done","stopReason":"end_turn"|"max_tokens"|"refusal"|"tool_limit"|"time_limit","usage":{"inputTokens":n,"outputTokens":n}}
{"type":"error","code":"UPSTREAM"|"RATE_LIMITED"|"INTERNAL","message":"…"}   // terminal; stream then closes
```
Claude call (`shared/anthropic.ts`): `POST ${ANTHROPIC_BASE_URL||"https://api.anthropic.com"}/v1/messages`, headers `x-api-key`, `anthropic-version: 2023-06-01`, `content-type`; body `{ model: modelId, max_tokens: AGENT_MAX_TOKENS||4000, stream: true, system: [{type:"text",text:<agent system + console rules>},{type:"text",text:<knowledge>,cache_control:{type:"ephemeral"}}], tools:[propose_change, read_file], messages }` (no forced `tool_choice`, no prefill, no thinking budget). Parse standard Anthropic SSE (`message_start`, `content_block_start/delta/stop`, `message_delta`, `message_stop`, `error`). Tool loop server-side within the same request: ≤4 rounds, stop at 50 s wall clock. Tools:
  - `read_file {path}` → current file on `main` via GitHub contents API, ≤50 000 chars; path must pass `canAccess` else tool_result error text (is_error).
  - `propose_change {summary, files:[{path, content}]}` → validate (§6) → store → tool_result `"Proposal <id> saved; awaiting human approval."` or the validation errors (is_error).
- `GET /api/proposals?status=pending|all` (default pending) → `{ "proposals": ProposalSummary[] }` newest first, max 50.
- `GET /api/proposals/:id` → `{ "proposal": Proposal }` · 404.
- `POST /api/proposals/:id/reject` → `{ "proposal": Proposal }` (status `rejected`) · 404 · 409 NOT_PENDING.
- `POST /api/proposals/:id/approve` (`proposal-approve.mts`), body `{}`. Rate `hit("approve:"+userId, 10, 3600)`. 503 NOT_CONFIGURED without GITHUB_TOKEN. Flow:
  1. load; status must be `pending` and age ≤7 days → else 409 NOT_PENDING. Set status `approving` (lock).
  2. re-validate every file (§6) → fail: back to `pending`, 422 PATH_NOT_ALLOWED.
  3. per file `GET contents/{path}?ref=$GITHUB_BRANCH`: current sha must equal `baseSha` (404 required when `baseSha` is null). Mismatch → status `stale`, **409 STALE** `{error, proposal}`.
  4. Git Data API (always, 1..10 files): `GET git/ref/heads/main` → `GET git/commits/{head}` (tree) → `POST git/blobs` per file (`encoding:"utf-8"`) → `POST git/trees {base_tree, tree:[{path,mode:"100644",type:"blob",sha}]}` → `POST git/commits {message, tree, parents:[head]}` → `PATCH git/refs/heads/main {sha, force:false}`. PATCH 409/422 (main moved) → redo step 3 once with fresh head; still conflicting → `stale` + 409 STALE. Other GitHub errors → status `failed`, 502 UPSTREAM.
  5. Success → status `approved`, `commitSha`, `commitUrl`; 200 `{ "proposal": Proposal }`. Netlify redeploys from the push.
  Commit message: `<summary>\n\nProposed-by: <agent> via CleanQuote Agent Console\nApproved-by: <email or userId>`.
  GitHub headers: `Authorization: Bearer $GITHUB_TOKEN`, `Accept: application/vnd.github+json`, `X-GitHub-Api-Version: 2026-03-10`, `User-Agent: CleanQuote-AgentConsole`; base `GITHUB_API_URL||"https://api.github.com"`; 10 s timeout.
```ts
type ProposalStatus = "pending"|"approving"|"approved"|"rejected"|"stale"|"failed"|"expired" /* expired = computed on read, >7 days pending */
type Proposal = { id: string /* crypto.randomUUID() */; agent: string; summary: string /* ≤120, one line */; status: ProposalStatus;
  createdAt: string /* ISO */; createdBy: string /* userId */; baseCommit: string|null /* main head when proposed */;
  files: { path: string; content: string; oldContent: string|null /* null = new file */; baseSha: string|null }[];
  decidedAt: string|null; decidedBy: string|null; commitSha: string|null; commitUrl: string|null; error: string|null; warnings: string[] }
type ProposalSummary = Omit<Proposal,"files"> & { files: { path: string; isNew: boolean }[] }
```

## 5. Storage (Netlify Blobs)
| Store | Keys | Value |
|---|---|---|
| `geocode-cache` | `q:<sha256(lowercased, trimmed, single-spaced q)>`, `r:<lat.toFixed(5)>,<lon.toFixed(5)>` | `{ fetchedAt: ms, data }` |
| `ratelimit` | `nominatim:last`, `<hit-key>:<floor(now/window)>` | `{ t }` / `{ count }` (approximate; fine) |
| `proposals` (strong) | `<id>` | `Proposal` |

## 6. Path allow-list and content checks (`shared/allowlist.ts`, Kit)
`canAccess(path): { ok: true } | { ok: false; reason: string }` used by read_file, propose_change and again on Approve.
- Path syntax: string ≤200 chars, `^[A-Za-z0-9._/-]+$`, no leading `/`, no `//`, no `..` or `.` segment, no segment starting with `.`, `path.posix.normalize(p) === p`, extension in `.html .css .js .mjs .ts .mts .json .md .txt .svg .webmanifest`.
- Allow: `public/**`, `docs/**`, `knowledge/**`, `tests/**`, `shared/geocode.ts`, `README.md`.
- Deny (wins): `public/_headers`, `public/_redirects`, `public/vendor/**`, `public/js/config.js`, `public/js/auth.js`, `shared/**` (except the allowed file), `netlify/**`, `netlify.toml`, `scripts/**`, `supabase/**`, `.claude/**`, `.github/**`, `package.json`, `package-lock.json`, `.env*`.
- Content: UTF-8 string, no NUL, ≤200 000 bytes/file, ≤10 files, no duplicate paths; reject `sk-ant-`, `ghp_`, `github_pat_`, `sb_secret_`, `service_role`, `-----BEGIN`. Warn (in `warnings`) when an added `<script src=` / `import` points to another origin.

## 7. Pricing contract (Penny)
`public/js/estimate.js` (pure ES module, no DOM/fetch/Date):
```js
export function estimate(input, rates) → Estimate
export function formatMoney(amount, currency = "USD") → string   // Intl en-US, whole dollars
export const DEFAULTS = { type: "standard", condition: "normal", frequency: "once" }
// input = { address: Address, type, condition, rooms: { [roomKey]: int≥0 }, areaSqFt: number|null, addOns: { [addOnKey]: int≥0 /* 1 for flat */ }, frequency }
// Estimate = { status: "ok"|"not_covered", currency: "USD", lines: { id, label, amount, detail }[], total: number|null,
//   range: { low, high }|null, crewHours: number|null, validityDays: number, warnings: string[], ratesVersion: string }
```
`not_covered` iff `input.address?.countryCode` (lowercased) ∉ `rates.coverage.countryCodes` → `lines: []`, `total/range/crewHours: null`, warning "CleanQuote covers US addresses only for now." Unknown keys are ignored (with a warning), negatives clamp to 0. Amounts are numbers in dollars, rounded to cents; range rounded to whole dollars.
`public/data/rates.json` schema (app.js renders all controls from it; labels are user-facing copy):
```json
{ "version": "2026-12-14", "currency": "USD", "coverage": { "countryCodes": ["us"] },
  "rooms": { "bedroom": { "label": "Bedrooms", "price": 25, "default": 2, "max": 10 }, "bathroom": {…}, "kitchen": {…}, "living": {…}, "office": {…}, "other": {…} },
  "perSqFt": 0.12, "sqft": { "min": 200, "max": 10000 },
  "types": { "standard": { "label": "Standard", "description": "…", "multiplier": 1 }, "deep": {…}, "moveInOut": {…}, "postConstruction": {…} },
  "conditions": { "light": { "label": "Light", "multiplier": 0.9 }, "normal": {…}, "heavy": {…} },
  "addOns": { "oven": { "label": "Inside oven", "price": 30, "perUnit": false }, "windows": { "label": "Interior windows", "price": 6, "perUnit": true, "unitLabel": "windows", "max": 40 }, … },
  "frequencies": { "once": { "label": "One time", "discount": 0 }, "weekly": {…}, "biweekly": {…}, "monthly": {…} },
  "minimumCharge": 120, "hourlyRate": 45, "rangePct": 0.12, "validityDays": 14 }
```
`public/js/geocode.js` (Atlas): `searchAddress(q) → Promise<{candidates: Address[], attribution}>`, `reverseLookup(lat, lon) → Promise<{candidate: Address|null, attribution}>`; on 429 waits `Retry-After` and retries once; errors throw `GeocodeError { code, message, retryAfter? }`. Search only on explicit submit (no autocomplete, D2).

## 8. Browser modules
- `public/js/config.js` (generated, Sol): `export const SUPABASE_URL = "…"; export const SUPABASE_PUBLISHABLE_KEY = "…";` (empty strings if env unset → auth UI shows "Sign-in isn't set up yet").
- `public/js/auth.js` (Sol), requires `window.supabase` from `/vendor/supabase.js`: `getClient()`, `getAccessToken(): Promise<string|null>` (refreshes), `getUser()`, `onAuthChange(cb)`, `signOut()`, `authFetch(url, init)` (adds Bearer). Client options: `flowType:"pkce"`, `persistSession`, `autoRefreshToken`, `detectSessionInUrl: true`. `?next=` is honoured only for same-origin paths starting with `/` (default `/console/`).
- `public/js/console.js` (Kit) imports `auth.js` + `diff.js`; on load calls `GET /api/me` → 401: gate "Sign in to use the Agent Console" · 403: gate "Your account doesn't have console access" · 200: app. Reads SSE via `fetch` + `body.getReader()`. **Never `innerHTML` with agent/user/file text** (use `textContent`/DOM nodes).

## 9. DOM contract (Wren writes, Sable styles, JS binds; ids are unique per page)
Every page: `<body data-page="home|how-it-works|resources|guide|console|login|signup|reset|offline|not-found">`; no inline `<script>`/`<style>`/`style=""`/`on*=` (CSP); toggle visibility with the `hidden` attribute only. Head includes:
```html
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0a84ff"><link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" href="/icons/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<link rel="stylesheet" href="/css/tokens.css"><link rel="stylesheet" href="/css/app.css">
<script type="module" src="/js/sw-register.js"></script>
```
Page scripts: `/` → `/js/app.js`; `/console/` → `<link …/css/console.css>`, `<script src="/vendor/supabase.js"></script>`, `/js/console.js`; account pages → `/vendor/supabase.js` + `/js/account.js`.
Shared header/footer (copy verbatim; set `aria-current="page"` on the current link):
```html
<a class="skip-link" href="#main">Skip to content</a>
<header class="site-header"><a class="brand" href="/">CleanQuote</a>
 <nav class="site-nav" aria-label="Main"><a class="nav-link" href="/">Estimate</a><a class="nav-link" href="/how-it-works/">How it works</a>
  <a class="nav-link" href="/resources/">Resources</a><a class="nav-link" href="/guide/">Guide</a><a class="nav-link" href="/console/">Agents</a>
  <a class="nav-link" id="nav-account" href="/account/login/">Sign in</a></nav>
 <button type="button" id="install-btn" class="btn btn-secondary" hidden>Install app</button></header>
<main id="main" class="page"> … </main>
<div id="update-banner" class="toast" role="status" hidden>A new version is ready. <button type="button" id="update-reload-btn" class="btn btn-small">Reload</button></div>
<div id="ios-install-hint" class="toast" role="note" hidden>To install, tap Share, then Add to Home Screen. <button type="button" id="ios-install-close" class="btn btn-small">Close</button></div>
<footer class="site-footer"><nav class="footer-nav" aria-label="Footer"><a href="/">Estimate</a><a href="/how-it-works/">How it works</a>
  <a href="/resources/">Resources</a><a href="/guide/">Guide</a><a href="/console/">Agents</a><a href="/account/login/">Sign in</a>
  <a href="/account/signup/">Create account</a><a href="https://github.com/Fcardenasfor/SunshineQuotes" rel="noopener">GitHub</a></nav>
 <p class="attribution">Address data © <a href="https://www.openstreetmap.org/copyright" rel="noopener">OpenStreetMap contributors</a>, via Nominatim.</p></footer>
```
Shared classes (Sable): `.btn .btn-primary .btn-secondary .btn-small .card .glass .field .field-label .field-hint .error-text .status-text .toast .visually-hidden .page .stack`.
**Estimator `/`** (app.js): `form#address-form` > `input#address-input[type=search][name=address][autocomplete=street-address]`, `button#address-search-btn[type=submit]`; `button#use-location-btn`; `p#address-status[aria-live=polite]`; `ul#address-results` (app.js renders `li > button.address-option[data-index]`); `div#address-selected[hidden]` > `span#address-selected-label`, `button#address-change-btn`; `div#not-covered[hidden]` (US-only message). `form#details-form[hidden until address chosen]` > `fieldset#type-options`, `fieldset#condition-options` (radios `name=type` / `name=condition`, rendered), `div#room-counters` (rendered `.counter[data-room=<key>]` > `button.counter-dec`, `output.counter-value`, `button.counter-inc`), `input#area-input[type=number][name=areaSqFt]`, `fieldset#addon-options` (rendered checkbox `name=addon value=<key>`; perUnit adds `input.addon-qty[data-addon=<key>][type=number]`), `fieldset#frequency-options` (`name=frequency`), `button#get-estimate-btn[type=submit]`. `section#estimate-result[hidden][aria-live=polite]` > `h2#result-title`, `p#result-total`, `p#result-range`, `p#result-hours`, `table#result-lines > tbody` (rows `tr > th[scope=row] + td.amount`), `ul#result-warnings`, `p#result-validity`; `section#next-steps` (static copy) > `button#share-quote-btn`, `button#print-quote-btn`, `button#start-over-btn`.
**Console `/console/`** (console.js): `section#console-gate[hidden]` > `p#console-gate-message`, `a#console-login-link[href="/account/login/?next=/console/"]`; `section#console-app[hidden]` > toolbar `span#user-email`, `button#signout-btn`; `aside#agent-list` > `ul#agent-list-items` (rendered `li.agent-card[data-agent]` > `button.agent-select[aria-pressed]` containing `.agent-name .agent-display-name .agent-model .agent-personality` + `details.agent-knowledge > ul`); `section#chat-panel` > `h2#chat-agent-name`, `div#chat-log[role=log][aria-live=polite]` (rendered `.msg.msg-user|.msg-assistant|.msg-tool|.msg-error`), `form#chat-form` > `textarea#chat-input`, `button#chat-send-btn[type=submit]`, `p#chat-status`; `section#proposals-panel` > `button#proposals-refresh-btn`, `ul#proposal-list` (rendered `li.proposal-item[data-id][data-status] > button`), `div#proposal-detail[hidden]` > `h3#proposal-summary`, `p#proposal-meta`, `div#proposal-diff` (diff.js renders `.diff-file > h4.diff-path + table.diff` with rows `tr.diff-add|.diff-del|.diff-ctx` of `td.diff-ln-old, td.diff-ln-new, td.diff-code`), `p#proposal-warnings`, `button#proposal-approve-btn.btn-primary`, `button#proposal-reject-btn`, `p#proposal-result[aria-live=polite]`.
**Account** (account.js; all show `p#auth-message[role=status][aria-live=polite]` and `button#google-btn` on login/signup): login `form#login-form` > `input#login-email[type=email][autocomplete=username]`, `input#login-password[type=password][autocomplete=current-password]`, `button#login-submit`, links to signup + reset; signup `form#signup-form` > `#signup-email`, `#signup-password[autocomplete=new-password][minlength=8]`, `#signup-submit`; reset `form#reset-request-form` > `#reset-email`, `#reset-submit` and `form#reset-update-form[hidden]` > `#new-password[autocomplete=new-password]`, `#update-submit` (shown on `PASSWORD_RECOVERY`). Signed-in state on login page: `div#signed-in[hidden]` > `span#signed-in-email`, `button#signout-btn`.
Content pages: `/resources/` lists (Wren verifies each URL): Nominatim Search API + usage policy, OSM copyright, Netlify Functions/Blobs/env vars/headers/pricing, Supabase Auth/RLS/Google login/JWT signing keys/supabase-js, Claude API docs (platform.claude.com/docs), GitHub REST contents + git database + fine-grained PATs, MDN PWA + manifest + service worker, Apple HIG, https://github.com/Fcardenasfor/SunshineQuotes, https://mcp-api.netlify.app/, `/guide/`. `/guide/` = the manual steps of `docs/build-plan.md` + `README` run/deploy steps, with redirect URLs `/account/reset/`, `/account/login/`, `/console/`.

## 10. PWA (Pip)
Manifest: `start_url "/"`, `scope "/"`, `display "standalone"`, icons 192/512 + maskable 512 PNG + `icon.svg` + `apple-touch-icon.png` (180). SW: precache shell (`/`, pages, CSS, `/js/*.js` except `config.js`, `/data/rates.json`, `/offline.html`, icons, `/vendor/supabase.js`); navigations network-first → `/offline.html`; **never cache** `/api/**`, `/js/config.js`; versioned cache name; update flow shows `#update-banner`. `sw-register.js` also handles `#install-btn` (`beforeinstallprompt`) and `#ios-install-hint` (iOS Safari, not standalone, dismiss stored in `localStorage`).

## 11. Env vars (all Functions-scoped; set in Netlify UI; `.env.example` lists them with fake values)
| Name | Secret | Used by |
|---|---|---|
| `ANTHROPIC_API_KEY` | **yes** | agent-chat |
| `GITHUB_TOKEN` | **yes** (fine-grained PAT, this repo, Contents RW) | agent-chat (read_file, baseSha), proposal-approve |
| `GITHUB_REPO` (`Fcardenasfor/SunshineQuotes`), `GITHUB_BRANCH` (`main`) | no | github.ts |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | no (public) | guard, build-config (browser) |
| `GEOCODER_URL` (`https://nominatim.openstreetmap.org`), `GEOCODER_UA` (`CleanQuote/1.0 (+https://<site>)`) | no | geocode, reverse |
| `AGENT_DAILY_MESSAGE_CAP` (100), `AGENT_MAX_TOKENS` (4000) | no | agent-chat |
| `ANTHROPIC_BASE_URL`, `GITHUB_API_URL`, `ALLOWED_ORIGINS`, `CSP_EXTRA_CONNECT`, `CQ_BLOBS` | no; **tests/local only** | anthropic.ts, github.ts, http.ts, dev.mjs, blobs.ts |
Never: Supabase secret/service_role key, `CONSOLE_PASSWORD_HASH`, `SESSION_SECRET`, `BASE_LAT/LON`, `SERVICE_RADIUS_KM`.

## 12. Headers (Juno, `netlify.toml`)
`/*`: `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://*.supabase.co; manifest-src 'self'; worker-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: geolocation=(self), camera=(), microphone=()`, `X-Frame-Options: DENY`. `/manifest.webmanifest` content-type; `/sw.js` + `/js/config.js` `Cache-Control: no-cache`; `/console/*`, `/account/*`: `X-Robots-Tag: noindex`, `Cache-Control: no-store` (Juno added the `/account/*` no-store block; accepted v1.1, and the SW never caches `/console/` or `/account/`). No redirects needed (functions own `/api/*` via `config.path`). `[functions] directory="netlify/functions"`, `node_bundler="esbuild"`.

## 13. Tests
- **Unit** (`node --test`, each file self-contained): set `process.env.CQ_BLOBS="memory"` and env vars before calling handlers; call `handler(new Request(url, init), { ip: "203.0.113.7", params })`; start the needed mock in-process via its exported `start(port=0)`. Required: estimate (covered/not_covered/minimum/discounts/rounding), geocode (trim/validate, cache hit, throttle 429, non-US `covered:false`), guard (missing/garbage/expired/wrong-key/wrong-iss/wrong-aud → 401, `user`/no row → 403, PostgREST down → 503, super_admin → ok), every guarded endpoint returns 401 and 403 **without calling Anthropic/GitHub**, allow-list (traversal, dotfiles, deny-wins, secrets), chat (SSE sequence, model id per agent, system contains the agent's .md body + knowledge, propose_change → proposal stored, caps → 429), approve (happy multi-file, STALE on baseSha mismatch, STALE after ref moved twice, NOT_PENDING, Origin mismatch 403), build-agents (every `.claude/agents/*.md` present with name/model/displayName/knowledgeFiles), CSP has no `unsafe-inline`.
- **Mocks** (each: `export async function start(port = 0) → { url, close() }`, runnable standalone, CORS for browser use, `GET /__mock/requests`, `POST /__mock/reset`):
  - `nominatim-mock` :9101 — fixtures: "1600 Pennsylvania Ave NW, Washington, DC" (US house), "350 5th Ave, New York, NY" (US house), "10 Downing Street, London" (gb), "zzzz nowhere" (`[]`); `/reverse` returns the DC house.
  - `supabase-mock` :9102 — ES256 keypair; `/auth/v1/.well-known/jwks.json`, `/auth/v1/token?grant_type=password|refresh_token|pkce`, `/auth/v1/signup`, `/auth/v1/recover`, `GET|PUT /auth/v1/user`, `/auth/v1/logout`, `/auth/v1/authorize` (302 to `redirect_to?code=mock-code`), `GET /rest/v1/profiles?id=eq.<id>&select=role` (role from token sub; requires `apikey`). Users: `admin@example.test` (super_admin), `user@example.test` (user), password `correct-horse-42`. Exports `mintToken({ sub, email, exp?, iss?, aud?, key? })`, `USERS`.
  - `anthropic-mock` :9103 — `POST /v1/messages` streams real-format SSE; scripted by the last user text: contains `[[propose]]` → `tool_use propose_change` for `docs/mock-change.md`, then final text after the tool_result; `[[read]]` → `tool_use read_file` `public/data/rates.json`; `[[forbidden]]` → propose `netlify.toml`; otherwise text `Hello from <model>.`; 401 without `x-api-key`.
  - `github-mock` :9104 — in-memory repo seeded from the working tree for allow-listed paths; contents GET, git ref/commits/blobs/trees/refs PATCH (fast-forward check, 422 if `parents[0]` ≠ head); `POST /__mock/files {path, content}` simulates a concurrent commit on main.
- **E2E** (Playwright, real Chromium): projects `desktop` (Desktop Chrome) and `iphone` (`devices["iPhone 15"]` with `browserName: "chromium"`). `webServer.command = "node tests/mocks/serve-e2e.mjs"` (Juno): starts the four mocks on 9101–9104, runs `npm run build` with `SUPABASE_URL=http://127.0.0.1:9102 SUPABASE_PUBLISHABLE_KEY=sb_publishable_test`, then the app on :8888 via `scripts/dev.mjs` (or `netlify dev` when `E2E_SERVER=netlify`) with `GEOCODER_URL=http://127.0.0.1:9101`, `ANTHROPIC_BASE_URL=http://127.0.0.1:9103`, `ANTHROPIC_API_KEY=test-key`, `GITHUB_API_URL=http://127.0.0.1:9104`, `GITHUB_TOKEN=test-token`, `GITHUB_REPO=Fcardenasfor/SunshineQuotes`, `CSP_EXTRA_CONNECT=http://127.0.0.1:9102`; `url: http://127.0.0.1:8888/`, `baseURL` same. `tests/e2e/helpers.mjs` (Sol) exports `login(page, "admin"|"user")`, `mockUrl(name)`. Specs run axe on every page they visit (no serious/critical violations). Never touch real Nominatim, Supabase, Claude or GitHub.

## 14. Handoff
Each builder ends with the standard `## Handoff` block, listing any contract deviation explicitly.

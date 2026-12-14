# CleanQuote

Instant, accurate cleaning estimates for homes and commercial spaces: pick a US address, describe the rooms, get a clear quote in seconds. A static installable PWA (`public/`) plus a few Netlify Functions (address lookup, Supabase-guarded Agent Console). Hosted on Netlify Free, sign-in by Supabase Auth.

## Run locally

Requires Node >= 22.18 (runs TypeScript functions via built-in type stripping).

```bash
npm install
cp .env.example .env      # fill in values you need; none are required for the estimator itself
npm run dev:lite          # build + zero-dependency server on http://127.0.0.1:8888 (in-memory Blobs)
# or, closer to production (needs network for npx to fetch netlify-cli):
npm run dev               # build + `netlify dev` (real local Blobs sandbox)
npm test                  # unit tests (no network)
npm run test:e2e          # Playwright (starts mocks on 9101-9104 + app on 8888)
npm run check:secrets     # fails if secret-looking strings are committed
```

`dev:lite` reads env from the shell (`set -a; . ./.env; set +a`). `netlify dev` reads `.env` itself.

Notes for tests:
- If Playwright can't find Chromium, point it at your install, e.g. `PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers npm run test:e2e`.
- E2E uses only local mocks (Nominatim, Supabase, Anthropic, GitHub). `CQ_BLOBS`, `ANTHROPIC_BASE_URL` and `GITHUB_API_URL` are **test-only** and are ignored on the Netlify runtime.
- Agent chat is limited to 20 messages per user per hour, so start a fresh dev server for each full e2e run.

Last verified run: 70/70 unit tests, 85 Playwright tests passed on desktop and iPhone viewports (5 skipped by design), `check:secrets` clean. Phone screenshots are in `docs/screenshots/`.

## Deploy (Netlify Free, from GitHub)

1. Push this repo to GitHub. In Netlify: **Add new site > Import an existing project > GitHub**, pick the repo.
2. Build settings are read from `netlify.toml` (`npm run build`, publish `public`, functions `netlify/functions`). Leave the UI fields empty.
3. **Site configuration > Environment variables**: add the variables below. Mark the secrets as "Contains secret values". Scope secrets to **Functions** only.
4. Do the manual Supabase and Google steps below, then trigger a deploy. Every push to `main` redeploys.
5. Verify: `/` estimates an address, `/console/` asks you to sign in, response headers show the CSP (browser dev tools).

### Environment variables

| Name | Secret | Purpose |
|---|---|---|
| `ANTHROPIC_API_KEY` | **yes** | Agent chat (Claude API) |
| `GITHUB_TOKEN` | **yes** | Fine-grained PAT, this repo only, Contents read/write; used to read files and commit approved proposals |
| `GITHUB_REPO` / `GITHUB_BRANCH` | no | `Fcardenasfor/SunshineQuotes` / `main` |
| `SUPABASE_URL` | no | `https://<ref>.supabase.co` (also baked into the browser config at build time) |
| `SUPABASE_PUBLISHABLE_KEY` | no (public) | `sb_publishable_...` key. Never use the secret / `service_role` key anywhere |
| `GEOCODER_URL` / `GEOCODER_UA` | no | `https://nominatim.openstreetmap.org` / `CleanQuote/1.0 (+https://<your-site>)` (Nominatim policy requires an identifying UA) |
| `AGENT_DAILY_MESSAGE_CAP` / `AGENT_MAX_TOKENS` | no | Global daily chat cap (100) and max tokens per reply (4000) |
| `ANTHROPIC_BASE_URL`, `GITHUB_API_URL`, `ALLOWED_ORIGINS`, `CSP_EXTRA_CONNECT`, `CQ_BLOBS` | no | Tests / local only. Leave unset in production |

`SUPABASE_*` must be available at **build time** (the build writes `public/js/config.js`), so keep the "Builds" scope on those two.

### Manual steps (Supabase and Google)

These cannot be automated; the full walkthrough with screenshots-level detail is in [`docs/build-plan.md`](docs/build-plan.md) and, once deployed, at `/guide/`.

- **Supabase**: create a project, run `supabase/migrations/0001_profiles.sql` in the SQL editor, enable Email auth, add Site URL = your Netlify URL and Redirect URLs `/account/login/`, `/account/reset/`, `/console/`. Promote yourself: `update profiles set role = 'super_admin' where id = '<your user id>';`.
- **Google sign-in** (optional): create an OAuth client in Google Cloud Console, set the Supabase callback URL as its authorized redirect URI, paste client ID and secret into Supabase > Authentication > Providers > Google.
- **GitHub PAT**: Settings > Developer settings > Fine-grained tokens, only this repository, permission *Contents: Read and write*, short expiry.

## Security notes

Strict CSP (no inline script or style), HSTS, no-store on `/console/*`, `/account/*` and `/api/*`. The server never holds a Supabase secret key: console functions verify the user's JWT against the project JWKS and check `profiles.role` through PostgREST. Agent proposals are only committed after a human clicks Approve.

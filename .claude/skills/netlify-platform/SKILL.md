---
name: netlify-platform
description: "Netlify Free-plan platform facts for CleanQuote: netlify.toml, limits, Blobs, environment variables, deploys. Use for config, deploy or limit questions."
user-invocable: false
---

# netlify-platform

Shared by: netlify-engineer, agent-console-engineer, software-architect, nominatim-integration-expert

- **Plan: Netlify Free.** Stay within its credit allowance; no paid add-ons.
- Limits: synchronous function **60 s**; background function **15 min**; scheduled function **30 s**; streamed response **20 MB**.
- `netlify.toml`: `publish = "public"`, build command `node scripts/build-agents.mjs`, `[functions] included_files = [".claude/agents/**"]`, security headers, manifest content type, `sw.js` no-cache.
- Blobs: `getStore({ name, consistency: "strong" })` for proposals/jobs; eventual is fine for caches/counters.
- Env vars: Functions scope, secrets marked secret: `ANTHROPIC_API_KEY`, `GITHUB_TOKEN`, `CONSOLE_PASSWORD_HASH`, `SESSION_SECRET`; plain: `GITHUB_REPO`, `GITHUB_BRANCH=main`, `GEOCODER_URL`, `GEOCODER_UA`, `BASE_LAT`, `BASE_LON`, `SERVICE_RADIUS_KM`, `AGENT_DAILY_MESSAGE_CAP`, `AGENT_MAX_TOKENS`.
- Deploys: push to `main` → production build. PRs/branches → Deploy Previews. Rollback in the UI.
- Re-check: https://docs.netlify.com/build/functions/configuration/

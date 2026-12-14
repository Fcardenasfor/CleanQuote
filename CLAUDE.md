# CleanQuote

An installable PWA on Netlify that turns an address, rooms/spaces, a cleaning type and add-ons into a transparent cleaning estimate, plus an **Agent Console** (Supabase login, `super_admin` only) where this agent team can be chatted with and can propose code changes.

**Read first:** `docs/decisions.md` (fixed decisions; never break them), then `docs/README.md` for the research docs.

## Non-negotiables (summary of docs/decisions.md)
- Static front end + Netlify Functions + Netlify Blobs. No other servers. Netlify **Free plan**.
- Customers need **no password, account or API key** for estimates of valid US addresses. Coverage is **nationwide US** (`country_code == "us"`, `rates.json → coverage.countryCodes`), with no radius cutoffs (D13).
- **Agent Console = Supabase Auth + `super_admin` role** (D12). Only `super_admin` opens Agents, chats or Approves. **Every** console Netlify Function verifies the Supabase access token and the role on every request.
- Supabase: **project URL + publishable key only; never the secret/service_role key** (D14). Roles live in `profiles` with RLS (read own row; role never user-editable).
- Nominatim for geocoding, within its usage policy: ≤1 req/s, attribution, **no autocomplete**, proxied and cached.
- Claude API and GitHub calls happen **only in Netlify Functions**. Secrets live only in env vars. Claude is called **only when a user sends a console message**.
- Console **Approve commits straight to `main`** using a fine-grained PAT scoped to this repo. Nothing is committed without a human Approve.
- Use as few credits as possible: read only what you need, no re-reads, no loops, short reports.

## The team (`.claude/agents/`): names, models and personalities in `docs/agent-brains.md`
| Agent | Role |
|---|---|
| `orchestrator` (Conrad) | Runs the team, plans, dispatches, routes handoffs, reports |
| `meta-agent` (Mira) | Builds and improves agents and skills |
| `software-architect` (Vera) | Architecture, interfaces, ADRs |
| `nominatim-integration-expert` (Atlas) | Address search, validation, caching, service areas |
| `mobile-pwa-expert` (Pip) | Manifest, service worker, install, offline |
| `security-expert` (Rook) | Auth, secrets, allow-list, CSP, rate limits, reviews |
| `agent-console-engineer` (Kit) | Console: Claude chat, proposals, Approve → GitHub → deploy |
| `ui-designer-apple-liquid-glass` (Sable) | Liquid Glass visual design |
| `ux-designer-apple-hig` (Wren) | HIG flows, microcopy, accessibility |
| `qa-engineer` (Tess) | Tests, accessibility, CI, sign-off |
| `netlify-engineer` (Juno) | Netlify config, env, deploys, Free-plan limits |
| `pricing-domain-expert` (Penny) | Pricing model, `rates.json`, `estimate()` |
| `supabase-auth-engineer` (Sol) | Supabase Auth flows, `profiles` + RLS, token/role guard (reviewed by Rook) |

Each agent has its own knowledge in `knowledge/<agent>/` (`docs/` = official reference notes with sources, `examples/` = worked examples) and must read it before answering; see `knowledge/README.md`.

Skills live in `.claude/skills/<name>/SKILL.md`. Each agent preloads its skills through the `skills:` front-matter field. Who shares what: `docs/expert-roster.md`.

## How the team works
- **The orchestrator runs the experts.** Start it as the main session with `claude --agent orchestrator`, or ask Claude to "use the orchestrator agent" for a goal.
- **The orchestrator runs experts in parallel**: independent tasks are dispatched together in one message (for example pricing + Nominatim + UX). Dependent tasks run in later waves: architect → builders → security review → QA → Netlify deploy.
- **Agents hand work to each other through the orchestrator only.** Experts can't spawn agents (`disallowedTools: Agent`). Each expert ends its run with a `## Handoff` block (status, changed files, summary, "Needs next", open questions). The orchestrator reads it and dispatches the next step.
- Only the orchestrator asks the user questions, and it batches them.

## Repo conventions
- `public/` static app (vanilla HTML/CSS/JS modules), `netlify/functions/*.mts`, `shared/` server helpers, `tests/`, `docs/` (ADRs in `docs/adr/`).
- `npx netlify dev` to run locally; `npm test` for tests. Never call real Nominatim, Claude or GitHub from tests.

# Team routing table
Source: this repo — `docs/expert-roster.md`, `docs/decisions.md`, `CLAUDE.md`

| Work | Owner | Always also |
|---|---|---|
| New feature design, endpoint/data shapes | software-architect | — |
| Pricing rules, rates.json, estimate() | pricing-domain-expert | qa-engineer |
| Sign up/log in/Google, profiles + RLS, token/role guard | supabase-auth-engineer | security-expert (always), qa-engineer |
| Address search, geocode/reverse functions, service area | nominatim-integration-expert | security-expert (rate limits), qa-engineer |
| Manifest, service worker, install/offline | mobile-pwa-expert | qa-engineer |
| Flows, copy, states | ux-designer-apple-hig (Wren) | then ui-designer (Sable) |
| Visual styling, tokens | ui-designer-apple-liquid-glass (Sable) | qa-engineer (contrast/axe) |
| Console, Claude API, GitHub commits | agent-console-engineer | security-expert review |
| Auth, secrets, headers, allow-list | security-expert | — |
| netlify.toml, env, deploy | netlify-engineer | security-expert for headers |
| Tests, CI, sign-off | qa-engineer | — |
| Agent/skill quality | meta-agent | — |

Waves: 1) architect → 2) builders in parallel → 3) security review → 4) QA → 5) netlify deploy.

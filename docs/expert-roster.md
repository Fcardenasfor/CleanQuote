# CleanQuote — Expert Roster

**Fixed decisions:** a PWA on Netlify. The front end is static; Netlify Functions are the only server code, and they make the Claude and GitHub calls. No other servers. Free tiers wherever possible. Agents work to spend as few credits as possible. **Customers asking for an estimate never need a password or API key.** **The Agent Console requires a Supabase login with the `super_admin` role (D12).**

## Agents (13)

| # | Agent (file name) | Persona | One-line job |
|---|---|---|---|
| 1 | `orchestrator` | — | Runs the team: splits the goal into tasks, assigns them to the right agent, orders the dependencies, merges the results and enforces the credit budget and the definition of done. |
| 2 | `meta-agent` | — | Builds and improves the agents in `.claude/agents/`: writes their prompts, models and tool lists, and tunes them using what went wrong in past work. |
| 3 | `software-architect` | — | Owns the overall design: folder layout, module boundaries, function APIs, data in Netlify Blobs, and the decision records, keeping everything static plus Functions. |
| 4 | `nominatim-integration-expert` | — | Builds the address lookup through a Function: validation, caching, the 1-request-per-second throttle, service-area checks and OpenStreetMap attribution, all within the Nominatim usage policy. |
| 5 | `mobile-pwa-expert` | — | Makes the app installable and offline-capable on iPhone and Android: app manifest, icons, service worker, update flow and mobile performance. |
| 6 | `security-expert` | — | Threat-models and reviews everything: the console password and sessions, the GitHub token scope, the list of paths agents may change, CSP headers, rate limits, prompt injection, and no secrets in the browser. |
| 7 | `agent-console-engineer` | — | Builds the Agent Console: agent list, streamed chat to the Claude API, propose → diff → Approve → GitHub commit → redeploy, and background jobs, all inside Netlify Functions. |
| 8 | `ui-designer-apple-liquid-glass` | **Sable** | Visual design in an Apple Liquid Glass style: translucent layers, depth, typography, colour and motion, with real contrast and reduced-motion fallbacks. |
| 9 | `ux-designer-apple-hig` | **Wren** | Interaction design following Apple's Human Interface Guidelines: the estimate wizard flow, wording, error and empty states, and accessible patterns that suit one-handed phone use. |
| 10 | `qa-engineer` | — | Owns quality: test plan, unit, function and Playwright tests, axe accessibility checks, real-device checks, and release sign-off. |
| 11 | `netlify-engineer` | — | Owns the platform: `netlify.toml`, Functions setup and limits, Blobs, environment variables, deploys and Deploy Previews, headers, and keeping usage inside the free plan. |
| 13 | `supabase-auth-engineer` *(added)* | **Sol** | Builds Supabase Auth: email+password sign up/log in/log out/forgot password, Continue with Google, the `profiles` table with role + RLS, and the per-request token + `super_admin` guard used by every console Function. |
| 12 | `pricing-domain-expert` *(added)* | — | Designs the cleaning pricing model and `rates.json`: room and size rates, cleaning-type multipliers, add-ons, travel fees, minimum charges, price ranges and quote wording. It is the app's core logic and needs cleaning-industry knowledge. |

**Not added, and why:** a backend or database engineer (there are no servers; Blobs covers storage), DevOps or SRE (the Netlify engineer covers it), a separate accessibility specialist (shared by Wren, Sable and QA), a technical writer (each agent documents its own work), and a mobile-native developer (no Capacitor; see `02-pwa-installability.md`).

## Skills, and which agents share them

Agent short names: ORC orchestrator · META meta-agent · ARCH software-architect · NOM nominatim-integration-expert · PWA mobile-pwa-expert · SEC security-expert · ACE agent-console-engineer · SABLE ui-designer-apple-liquid-glass · WREN ux-designer-apple-hig · QA qa-engineer · NET netlify-engineer · PRICE pricing-domain-expert · SOL supabase-auth-engineer

| Skill | Agents |
|---|---|
| Task breakdown, planning and handoffs | ORC, ARCH, META |
| Saving credits: small context, no re-reads, short loops | ORC, META, ACE, all agents |
| Writing agent definitions and prompts (`.claude/agents` format) | META, ORC, ACE |
| Claude API: Messages, models, tool use, streaming, effort settings | ACE, META, SEC |
| System design and decision records | ARCH, NET, SEC |
| Vanilla HTML, CSS and JS (ES modules), no framework | PWA, SABLE, WREN, ACE, NOM, PRICE |
| TypeScript Netlify Functions (`Request`/`Response`, `config.path`) | NET, ACE, NOM, ARCH |
| Netlify platform: `netlify.toml`, environment variables, Blobs, function limits, background functions, deploys | NET, ACE, ARCH, NOM |
| Calling external HTTP APIs: timeouts, retries, caching, rate limits | NOM, ACE, NET |
| Nominatim search/reverse and the usage policy | NOM, QA |
| US coverage rules (country_code == "us") | NOM, PRICE |
| GitHub REST: contents API, Git Data API, fine-grained tokens | ACE, SEC, NET |
| App manifest, service workers, caching strategies, installability | PWA, NET, QA |
| iPhone and Android web-app behaviour | PWA, WREN, QA |
| Web security: auth, sessions, CSRF, CSP, secrets, prompt injection, path allow-lists | SEC, ACE, NET, ARCH |
| Rate limiting and cost guards | SEC, ACE, NOM, NET |
| Apple HIG interaction patterns | WREN, SABLE, PWA |
| Liquid Glass visual design: materials, depth, motion, type | SABLE, WREN |
| Accessibility to WCAG 2.2 AA | WREN, SABLE, QA, PWA |
| Content and microcopy (quote guidance, errors) | WREN, PRICE |
| Pricing model and estimate rules for cleaning services | PRICE, WREN, QA |
| Pure-function domain logic and config (`estimate()`, `rates.json`) | PRICE, ARCH, QA |
| Testing: Vitest, Playwright, axe, Lighthouse, mocking | QA, PWA, ACE, NOM |
| CI on GitHub Actions free tier | QA, NET |
| Code review | SEC, ARCH, QA, ORC |
| Free-tier and cost awareness | NET, ORC, ARCH, ACE, SOL |
| Supabase Auth client flows (email/password, Google) | SOL, ACE, WREN, QA |
| Profiles table, RLS, role lock | SOL, SEC, ARCH |
| Per-request token + super_admin guard in Functions | SOL, SEC, ACE, NET, QA |

## How the team works

1. **ORC** receives the goal, reads `docs/`, and hands out tasks. **META** builds or tunes any agent the task needs.
2. **ARCH** fixes the interfaces. **PRICE**, **NOM**, **PWA**, **ACE** and **NET** build their parts, with **WREN** and then **SABLE** designing the screens.
3. **SEC** reviews anything that touches auth, secrets, GitHub or the Claude API. **QA** tests everything and signs off.
4. **NET** deploys: Deploy Preview first, then production. In the Agent Console, every change an agent proposes needs a human to click **Approve**.

## Implementation

- Agents: `.claude/agents/<agent>.md`. Skills: `.claude/skills/<skill>/SKILL.md`, wired to agents through the `skills:` field. Every agent also preloads `credit-efficiency` and `task-planning-handoffs`.
- Skill files for the table above, in order: `task-planning-handoffs`, `credit-efficiency`, `agent-authoring`, `claude-messages-api`, `system-design-adr`, `vanilla-web-frontend`, `netlify-functions-ts`, `netlify-platform`, `external-http-apis`, `nominatim-geocoding`, `geo-service-areas`, `github-commits-api`, `pwa-service-worker`, `ios-android-web-apps`, `web-security`, `rate-limiting-cost-guards`, `apple-hig-patterns`, `liquid-glass-visual-design`, `accessibility-wcag22`, `ux-microcopy`, `cleaning-pricing-model`, `pure-domain-logic`, `web-testing`, `github-actions-ci`, `cleanquote-code-review`, `free-tier-cost-awareness`, `supabase-auth-flows`, `supabase-rls-profiles`, `supabase-jwt-role-guard`.
- Decisions: `docs/decisions.md`.

# CleanQuote — Research Docs

Background research for **CleanQuote**, an installable, mobile-first web app (PWA) on Netlify that turns an address, room/space details, a cleaning type and add-ons into a transparent cleaning estimate with clear quote guidance. These docs are the shared context for the team of expert agents that will build it.

| # | Topic | File |
|---|---|---|
| 1 | Use case, estimate model, Nominatim `/search` fields, validation, rate limits, service areas | [01-use-case-and-nominatim.md](01-use-case-and-nominatim.md) |
| 2 | PWA installability on iPhone and Android; when you need Capacitor | [02-pwa-installability.md](02-pwa-installability.md) |
| 3 | Architecture: static Netlify site + Netlify Functions, Blobs, env vars, limits | [03-architecture-netlify.md](03-architecture-netlify.md) |
| 4 | Agent Console: agents list, chat via Claude API, approve-to-commit via GitHub, security, long jobs | [04-agent-console.md](04-agent-console.md) |
| 5 | Testing and accessibility | [05-testing-and-accessibility.md](05-testing-and-accessibility.md) |
| 6 | Expert roster: agents, roles and shared skills | [expert-roster.md](expert-roster.md) |
| 7 | **Decisions (fixed)** | [decisions.md](decisions.md) |
| 8 | Agent brains: names, models, personalities | [agent-brains.md](agent-brains.md) |
| 9 | Build plan: waves (incl. Supabase Auth), manual dashboard steps, auth done-criteria | [build-plan.md](build-plan.md) |

## Key decisions at a glance

- **Free tiers only by default.** Netlify Free plan (static hosting, Functions, Blobs), the public Nominatim server, GitHub, GitHub Actions. The one paid item is Claude API usage, and it is spent **only when a user sends a message in the Agent Console**.
- **No build framework is required.** Plain HTML/CSS/vanilla JS (ES modules) for the app. Functions in TypeScript (`.mts`) using the `@netlify/functions`, `@netlify/blobs` and `@anthropic-ai/sdk` packages.
- **All third-party calls go through Netlify Functions.** Nominatim is proxied and cached (its policy asks for that); the Claude API key and GitHub token live only in Netlify environment variables.
- **Nominatim is used for submit-triggered search only — never autocomplete** (autocomplete is banned by the usage policy).
- **Agents never commit on their own.** An agent proposes a change, the change is stored, and a human clicks **Approve** before anything is written to GitHub, which then triggers the Netlify redeploy.

## Sources read (December 2026)

- Nominatim usage policy: https://operations.osmfoundation.org/policies/nominatim/
- Nominatim Search API (v5.3.x manual): https://nominatim.org/release-docs/latest/api/Search/ and /api/Overview/
- Netlify Functions overview, configuration (limits table), Background Functions, Scheduled Functions: https://docs.netlify.com/build/functions/
- Claude API reference (Messages API, models, tool use, streaming) via Anthropic's official SDK documentation
- MDN PWA guides and GitHub REST "repository contents" docs: summarised from current knowledge; the sandbox could not reach those hosts directly. Re-check the links in each file before implementing.

> Numbers (limits, prices, model IDs) change. Each file lists the official page to re-check before relying on a number.

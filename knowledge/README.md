# Agent knowledge

One folder per agent in `.claude/agents/`. Each agent's "Before you answer" section tells it to read its whole folder first and prefer it over memory.

- `docs/`: reference notes taken from official documentation. Every file starts with its source links and the date read.
- `examples/`: small worked examples of what good looks like. Code examples are self-checking and were run on 2026-12-13 (Node 22). Nothing calls real Nominatim, Claude or GitHub.

| Agent | Main sources | Runnable examples |
|---|---|---|
| orchestrator | Claude Code subagents docs | — (plans, handoffs) |
| meta-agent | Claude Code subagents + skills docs | `python3 knowledge/meta-agent/examples/validate_frontmatter.py .` |
| software-architect | Netlify Functions/Blobs docs, ADR (Nygard) | `node …/error-shape.mjs` |
| nominatim-integration-expert | Nominatim Search API + Overview, OSMF usage policy | `build-search-url.mjs`, `parse-and-validate.mjs`, `throttle-cache.mjs` |
| mobile-pwa-expert | MDN PWA guides, web.dev install criteria / prompts | `check-manifest.mjs` (+ `sw.js`, `install-prompt.js` syntax-checked) |
| security-expert | OWASP cheat sheets, OWASP LLM Top 10, GitHub fine-grained PAT docs | `session-cookie.mjs (superseded by D12)`, `password-hash.mjs (superseded by D12)`, `path-allowlist.mjs` |
| agent-console-engineer | Claude API docs (Messages, models, streaming, tool use), GitHub REST contents + Git Data | `chat-request.mjs`, `github-commit.mjs`, `sse-stream.mjs` |
| netlify-engineer | Netlify Functions, env vars, Blobs, headers, limits | `geocode-function.mjs`, `netlify.toml` (parsed) |
| ui-designer-apple-liquid-glass (Sable) | Apple HIG Materials/Color/Buttons/Layout/Accessibility, WWDC25 Liquid Glass | `contrast-check.mjs` |
| ux-designer-apple-hig (Wren) | Apple HIG Layout/Accessibility/Entering data/Writing | `address-step.html` (checked with Playwright) |
| qa-engineer | Playwright docs | `estimator-e2e.mjs` (Playwright, Pixel 7) |
| pricing-domain-expert | MDN Intl.NumberFormat / rounding, repo pricing model | `node --test estimate.test.mjs` |
| supabase-auth-engineer | Supabase Auth (passwords, reset, rate limits), supabase-js auth reference, Login with Google, RLS, JWT signing keys | `cd supabase-auth-engineer/examples && npm ci && node rls-test.mjs && node verify-token.mjs && node auth-client.mjs` |

Run everything: `bash knowledge/run-examples.sh`

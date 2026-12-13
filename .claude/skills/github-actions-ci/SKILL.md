---
name: github-actions-ci
description: "Free-tier CI on GitHub Actions for CleanQuote. Use when creating or changing .github/workflows."
user-invocable: false
---

# github-actions-ci

Shared by: qa-engineer, netlify-engineer

- One workflow `ci.yml` on `push` and `pull_request`: `actions/checkout`, `actions/setup-node` (LTS, npm cache), `npm ci`, lint, `npm test`, Playwright (`npx playwright install --with-deps chromium webkit`, `--trace off`).
- No secrets needed (all external APIs mocked).
- Keep minutes low: cache deps, run e2e only when `public/`, `netlify/` or `tests/` change, cancel superseded runs (`concurrency`).
- Netlify builds Deploy Previews itself; CI does not deploy.
- `.github/**` is outside the agent allow-list: humans change it, or agents propose via a normal PR in Claude Code, not via the console.

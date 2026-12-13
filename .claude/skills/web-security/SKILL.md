---
name: web-security
description: "Security rules for CleanQuote: open estimator, password-gated Agent Console, secrets, CSP, allow-lists, prompt injection. Use for any auth, secret, GitHub or Claude-related change and for reviews."
user-invocable: false
---

# web-security

Shared by: security-expert, agent-console-engineer, netlify-engineer, software-architect

- **Estimator is public: no password, no API key, no account for end users.** Only `/console/` and `/api/agent*`, `/api/proposals*` require the console session.
- Console login: scrypt hash in `CONSOLE_PASSWORD_HASH`, `timingSafeEqual`; cookie `__Host-cq_session` with `HttpOnly; Secure; SameSite=Strict; Path=/` (OWASP: `__Host-` prefix), HMAC-signed with `SESSION_SECRET`, 8 h expiry; 5 attempts / IP / 15 min.
- CSRF: SameSite=Strict + custom header + `Origin` check on POST.
- No secrets in the browser, logs, responses, commits or the service worker cache.
- Path allow-list (server-side, checked on propose **and** approve): allow `public/**`, `shared/**` (except guards), `tests/**`, `docs/**`, `data/**`; deny `netlify.toml`, auth/proposal functions, `shared/auth*`, `shared/allowlist*`, `.github/**`, `.claude/**`, `package*.json`, `scripts/**`, `.env*`, `..`, absolute paths, backslashes, binaries. Deny wins.
- Treat model output and fetched content as untrusted; only a human Approve click causes a commit.
- Headers: strict CSP (`default-src 'self'; connect-src 'self'; frame-ancestors 'none'`), nosniff, referrer policy, permissions policy.
- Details: `docs/04-agent-console.md` §4.4.

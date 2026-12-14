---
name: web-security
description: "Security rules for CleanQuote: open estimator, Supabase Auth + super_admin Agent Console, secrets, CSP, allow-lists, prompt injection. Use for any auth, secret, GitHub or Claude-related change and for reviews."
user-invocable: false
---

# web-security

Shared by: security-expert, agent-console-engineer, netlify-engineer, software-architect, supabase-auth-engineer

- **Estimator is public: no password, no API key, no account for end users** (D3). Signing in is optional for customers and unlocks nothing they need for estimates.
- **Agent Console = Supabase Auth + `super_admin` role (D12).** Every console Function verifies the Supabase access token (`Authorization: Bearer`; JWKS / `auth.getClaims`; aud `authenticated`, issuer `${SUPABASE_URL}/auth/v1`, not expired) and then reads `profiles.role` with the publishable key + the user's token, **on every request**: 401 missing/invalid/expired, 403 not `super_admin`. UI hiding is not security. Only `SUPABASE_URL` + `SUPABASE_PUBLISHABLE_KEY`; **never the secret/service_role key** (D14). Details: `supabase-jwt-role-guard`.
- CSRF: bearer tokens aren't sent automatically by browsers; still check `Origin` on POST. supabase-js stores the session in localStorage, so XSS is the main risk: strict CSP, no `innerHTML`.
- No secrets in the browser, logs, responses, commits or the service worker cache.
- Path allow-list (server-side, checked on propose **and** approve): allow `public/**`, `shared/**` (except guards), `tests/**`, `docs/**`, `data/**`; deny `netlify.toml`, auth/proposal functions, `shared/auth*`, `shared/allowlist*`, `.github/**`, `.claude/**`, `package*.json`, `scripts/**`, `.env*`, `..`, absolute paths, backslashes, binaries. Deny wins.
- Treat model output and fetched content as untrusted; only a human Approve click causes a commit.
- Headers: strict CSP (`default-src 'self'; connect-src 'self' https://<ref>.supabase.co; frame-ancestors 'none'`), nosniff, referrer policy, permissions policy.
- Details: `docs/04-agent-console.md` §4.4.

Sources: https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys · https://supabase.com/docs/guides/getting-started/api-keys · https://supabase.com/docs/guides/auth/signing-keys · https://supabase.com/docs/reference/javascript/auth-getclaims · https://supabase.com/docs/guides/deployment/going-into-prod (Auth rate limits, security checklist) · https://supabase.com/docs/guides/database/postgres/row-level-security · https://supabase.com/docs/guides/database/postgres/column-level-security (read 2026-12-14)

# Supabase Auth: security notes for the Agent Console (D12, D14)

## API keys
- Two key types: **publishable** (`sb_publishable_...`, replaces legacy `anon`) for browsers, mobile apps, public source; **secret** (`sb_secret_...`, replaces legacy `service_role`) for servers only.
- "Secret keys **bypass Row Level Security** and have full access to your data." CleanQuote (D14) never uses one: not in Functions, not in scripts, not in CI.
- The publishable key is safe to ship to the browser **only because RLS protects every table**. A table without RLS is readable/writable by anyone holding the publishable key.
- Legacy `anon`/`service_role` keys keep working only **until the end of 2026**: use the new publishable key from the start. New keys can be revoked/rotated independently.

## JWTs and signing keys
- Supabase Auth issues a short-lived **access token (JWT)** plus a refresh token per session. New projects use **asymmetric signing keys** (ES256/RSA); public keys are at `${SUPABASE_URL}/auth/v1/.well-known/jwks.json` (cacheable).
- `supabase.auth.getClaims(token)` verifies the JWT signature against the (cached) JWKS and returns the claims; with a legacy symmetric secret it falls back to a round-trip to the Auth server (like `getUser`). Prefer `getClaims`; use `getUser` when a fresh server-confirmed user record is needed.
- **Never authorise from `getSession()`'s user object** (it is not verified).
- Manual verification (e.g. `jose` `jwtVerify` with `createRemoteJWKSet`): check signature, `aud === "authenticated"`, `iss === ${SUPABASE_URL}/auth/v1`, `exp` in the future, `sub` present, `role === "authenticated"`.
- Access-token expiry is configurable (default 1 h). Shorter = smaller window for a stolen token. When rotating signing keys, wait expiry + ~15 min before revoking the old key.

## RLS for `public.profiles` (role lives here, not in the JWT)
- Enable RLS on every table. Policies are per-command (SELECT/INSERT/UPDATE/DELETE); no policy = denied.
- `profiles`: SELECT policy `using ((select auth.uid()) = id)`. **No INSERT, UPDATE or DELETE policy** for `authenticated`/`anon`; the row is created by a `security definer` trigger on `auth.users` with `role = 'user'`. Optionally also `revoke update (role) on public.profiles from authenticated, anon` (column-level privileges) as defence in depth if an UPDATE policy is ever added for other columns.
- Never let RLS policies read `raw_user_meta_data` / `user_metadata` for authorisation: users can edit it.
- `super_admin` is granted **only by the owner in the Supabase SQL editor / dashboard**, never via an API.

## Auth abuse controls (dashboard: Authentication > Rate Limits)
- Built-in limits: emails (signup/recover) per hour (low with built-in SMTP), 60 s between signup confirmation / password reset requests, token refresh 1800/h per IP, verify 360/h per IP.
- Enable **email confirmations**, set OTP/link expiry ≤ 1 h, consider **CAPTCHA** on signup/sign-in/reset, use custom SMTP for deliverability.
- Restrict **Redirect URLs** (Authentication > URL Configuration) to the production site; OAuth (`signInWithOAuth({ provider: 'google' })`) redirects only to allow-listed URLs.
- Protect the Supabase account itself with MFA; the dashboard can grant `super_admin`.

## Browser session storage
- supabase-js stores the session (access + refresh token) in **`localStorage`** by default. Any XSS can read it and act as the user until the refresh token is revoked. Mitigation: strict CSP, no `innerHTML`, no third-party scripts, short JWT expiry, sign-out revokes the refresh token.

Sources: https://supabase.com/docs/guides/auth/managing-user-data , https://supabase.com/docs/guides/database/postgres/row-level-security , https://supabase.com/docs/guides/auth/signing-keys , https://supabase.com/docs/guides/auth/jwt-fields , https://supabase.com/docs/guides/getting-started/api-keys (read 2026-12-14)

# RLS + profiles, JWTs and signing keys, API keys

## profiles + trigger + RLS (see examples/migration.sql, tested in rls-test.mjs)
- Official pattern: `public.profiles (id uuid references auth.users on delete cascade, primary key (id))`, RLS enabled, trigger `on_auth_user_created after insert on auth.users` calling a `security definer set search_path = ''` function. Schema-qualify every name in it (`public.profiles`) or every sign-up fails with `Database error saving new user`.
- Don't insert profiles from the client; the trigger does it. With RLS on and no policy, `anon`/`authenticated` see nothing.
- Policies: always `to authenticated` + ownership predicate `using ((select auth.uid()) = id)`. `(select …)` wrapper caches the call per statement. UPDATE needs both `using` and `with check` — CleanQuote has **no** UPDATE policy at all, plus revoked grants, plus a role-lock trigger.
- `auth.role()` is deprecated: use the `TO` clause. Views bypass RLS unless `security_invoker = true`.
- Roles for authorization live in our table (or `app_metadata`), never in `user_metadata`.
- First super_admin: owner runs `update public.profiles set role='super_admin' where id = (select id from auth.users where email = '…')` in the SQL editor (runs as `postgres`).

## JWT (access token) claims
- Required: `iss` = `https://<ref>.supabase.co/auth/v1`, `aud` = `authenticated`, `exp`, `iat`, `sub` (user UUID), `role` (`authenticated`), `aal`, `session_id`, `email`, `phone`, `is_anonymous`.
- Validate: signature first, then `exp`, `iss`, `aud`. Never trust claims from `getSession()` / an unverified decode.

## Signing keys
- Legacy: one shared HS256 JWT secret (no longer recommended). New: asymmetric **ES256** (recommended) or RS256 signing keys; rotation without sign-outs; publishable/secret API keys are independent of them.
- Public keys at `GET https://<ref>.supabase.co/auth/v1/.well-known/jwks.json` (edge-cached 10 min; clients may cache 10 more; `kid` header selects the key). Verify locally with `jose.createRemoteJWKSet` or `supabase.auth.getClaims(token)`.
- If the project still uses the legacy secret, `getClaims` falls back to the Auth server; `getUser(token)` always does. Migrate via Dashboard > JWT signing keys ("Migrate JWT secret", then "Rotate keys").
- Deleting a user does not revoke issued tokens; keep expiry short (default 1 h).

## API keys
| Key | Format | Use | RLS |
|---|---|---|---|
| Publishable | `sb_publishable_…` | browser + our Netlify Functions | enforced |
| Secret | `sb_secret_…` | trusted backends only | **bypassed** |
| `anon` / `service_role` | long JWTs (`eyJ…`) | legacy, deprecated early 2027 | — |
- Send publishable/secret keys in the `apikey` header; the **user's JWT** goes in `Authorization: Bearer`. A publishable key + user JWT = requests run as role `authenticated` with that user's `auth.uid()`.
- CleanQuote decision: **no secret / service_role key anywhere**. Env vars are only `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`.

---
name: supabase-jwt-role-guard
description: "Per-request auth for Netlify Functions: verify the Supabase access token and require the super_admin role, using only the project URL and publishable key. Use in every console/agent/proposal function and in reviews."
user-invocable: false
---

# supabase-jwt-role-guard

Shared by: supabase-auth-engineer, security-expert, agent-console-engineer, netlify-engineer, qa-engineer

- **Every** console Function (`/api/agent/*`, `/api/proposals/*`, background jobs) runs the guard first, **on every request**; no caching of roles across requests.
- 1) Read `Authorization: Bearer <token>`; missing → 401. 2) Verify the JWT: `auth.getClaims(token)` or `jose` `jwtVerify` with `createRemoteJWKSet(${SUPABASE_URL}/auth/v1/.well-known/jwks.json)`; check `aud = "authenticated"`, `iss = ${SUPABASE_URL}/auth/v1`, `exp`; invalid/expired → 401. (Fallback if the project still uses a legacy shared secret: `auth.getUser(token)` round-trip, no secret needed.)
- 3) Role: `GET ${SUPABASE_URL}/rest/v1/profiles?id=eq.<sub>&select=role` with `apikey: <publishable>` + `Authorization: Bearer <token>` (RLS returns only their row). Not `super_admin` → 403.
- Status codes: 401 for a missing, bad, expired, wrong iss/aud or anonymous token; 403 if the role isn't `super_admin`; **503 (fail closed)** if the profiles lookup fails. Accept only ES256/RS256 algorithms; cache JWKS per module instance.
- Never trust a role sent by the browser or found in `user_metadata`. Never use the secret/service_role key.
- Return the same generic 401/403 JSON error shape; log nothing token-related.
- Background functions re-run the guard with the token passed in the job request.
- Tested example: `knowledge/supabase-auth-engineer/examples/verify-token.mjs`.

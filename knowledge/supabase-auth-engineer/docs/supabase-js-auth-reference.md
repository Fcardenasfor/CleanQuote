Sources: https://supabase.com/docs/reference/javascript/auth-signinwithoauth , https://supabase.com/docs/reference/javascript/auth-onauthstatechange , https://supabase.com/docs/reference/javascript/auth-getclaims , https://supabase.com/docs/guides/auth/passwords , https://supabase.com/docs/guides/auth/managing-user-data (read 2026-12-14). Request paths verified with examples/auth-client.mjs against @supabase/supabase-js 2.120.0.

# supabase-js auth cheat sheet (browser, static PWA)

```js
import { createClient } from '@supabase/supabase-js'
const supabase = createClient(SUPABASE_URL, 'sb_publishable_...', {
  auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
})
```
Pin the version and commit the lockfile (or vendor an ESM build into `public/`).

| Call | HTTP (verified) | Notes |
|---|---|---|
| `signUp({ email, password, options: { emailRedirectTo } })` | `POST /auth/v1/signup?redirect_to=…` | `session` is null until email confirmed |
| `signInWithPassword({ email, password })` | `POST /auth/v1/token?grant_type=password` | returns `session.access_token` |
| `signOut()` | `POST /auth/v1/logout` | default scope `global`; clears storage, emits `SIGNED_OUT` |
| `resetPasswordForEmail(email, { redirectTo })` | `POST /auth/v1/recover?redirect_to=…` | never says if the email exists |
| `updateUser({ password })` | `PUT /auth/v1/user` (Bearer user token) | after `PASSWORD_RECOVERY`; emits `USER_UPDATED` |
| `signInWithOAuth({ provider: 'google', options: { redirectTo } })` | browser redirect to `/auth/v1/authorize?provider=google&redirect_to=…` (+ `code_challenge` with PKCE) | `skipBrowserRedirect: true` returns `data.url` instead |
| `getSession()` | none (reads storage) | **not verified**: don't trust it for authorization |
| `getClaims(jwt?)` | `GET /auth/v1/.well-known/jwks.json` (cached) | verifies JWT locally with asymmetric keys; with legacy HS256 it calls the Auth server |
| `getUser(jwt?)` | `GET /auth/v1/user` | always a round-trip to Auth; authoritative fallback |

## onAuthStateChange
Events: `INITIAL_SESSION`, `SIGNED_IN`, `SIGNED_OUT`, `PASSWORD_RECOVERY`, `TOKEN_REFRESHED`, `USER_UPDATED`. Register right after `createClient`. Callback may be sync; don't `await` other supabase calls inside it. Returns `{ data: { subscription } }` -> `subscription.unsubscribe()`.

```js
supabase.auth.onAuthStateChange((event, session) => {
  if (event === 'PASSWORD_RECOVERY') showNewPasswordForm()   // then updateUser({ password })
  if (event === 'SIGNED_OUT') location.assign('/')
})
```

## Calling CleanQuote Functions
```js
const { data: { session } } = await supabase.auth.getSession()
await fetch('/api/agent/chat', { method: 'POST',
  headers: { Authorization: `Bearer ${session.access_token}`, 'content-type': 'application/json' }, body })
```
UI hiding of the Agents page is cosmetic; the Function re-checks token + role every request.

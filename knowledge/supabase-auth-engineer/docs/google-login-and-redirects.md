Sources: https://supabase.com/docs/guides/auth/social-login/auth-google , https://supabase.com/docs/guides/auth/redirect-urls , https://supabase.com/docs/reference/javascript/auth-signinwithoauth (read 2026-12-14)

# "Continue with Google" for CleanQuote

## Google Cloud (Google Auth Platform console)
1. Create/choose a Google Cloud project. Configure **Audience**, **Data Access (Scopes)**: `openid` (add manually), `.../auth/userinfo.email`, `.../auth/userinfo.profile` (defaults). Extra sensitive scopes trigger slow verification — don't add any.
2. **Branding** (name, logo, privacy policy + terms links); brand verification takes days. Without a Supabase custom domain users see `<ref>.supabase.co` on the consent screen (custom domain is a paid add-on).
3. **Clients > Create OAuth client ID > Web application**:
   - Authorized JavaScript origins: `https://<site>.netlify.app` (and custom domain); `http://localhost:8888` only for dev, remove for prod.
   - Authorized redirect URIs: `https://<ref>.supabase.co/auth/v1/callback` (copy from Dashboard > Auth > Providers > Google). Local CLI: `http://127.0.0.1:54321/auth/v1/callback`.
4. Save the Client ID and Client Secret.

## Supabase Dashboard
- Auth > Providers > **Google**: enable, paste Client ID + Client Secret (the secret lives only in Supabase, never in Netlify or the browser).
- Auth > **URL Configuration**: **Site URL** = production origin; **Redirect URLs** allow list = every `redirectTo` you use (e.g. `https://<site>/agents`, `https://<site>/account/update-password`, deploy-preview pattern if needed). A non-listed `redirectTo` is ignored and the user lands on the Site URL.

## Client code
```js
await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${location.origin}/agents` } })
```
- Browser redirects: app -> `/auth/v1/authorize?provider=google` -> Google -> `https://<ref>.supabase.co/auth/v1/callback` -> `redirectTo` with tokens (implicit) or `?code=` (PKCE). `detectSessionInUrl: true` finishes it; listen for `SIGNED_IN`.
- A Google sign-in creates an `auth.users` row like any other sign-up, so the profiles trigger gives it role `user`. Google users count toward "third-party MAU" (50k on Free).
- One email = one user: Supabase links identities with the same verified email.

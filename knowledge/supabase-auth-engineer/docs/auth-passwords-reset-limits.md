Sources: https://supabase.com/docs/guides/auth/passwords , https://supabase.com/docs/guides/auth/rate-limits , https://supabase.com/docs/guides/platform/billing-on-supabase , https://supabase.com/docs/guides/platform/free-project-pausing , https://supabase.com/docs/guides/auth/managing-user-data (read 2026-12-14)

# Supabase Auth: email + password, password reset, Free-plan limits

## Email + password
- Email auth is on by default. Hosted projects require email confirmation by default (Auth > Providers).
- `signUp({ email, password, options: { emailRedirectTo } })`. With confirmation on, it returns `user` and `session: null` until the link is clicked. `emailRedirectTo` must be in the **Redirect URLs** allow list; if omitted, the user goes to the **Site URL**.
- `signInWithPassword({ email, password })` -> `POST /auth/v1/token?grant_type=password` -> session (access + refresh token).
- Implicit flow = client-only apps (tokens in URL fragment); PKCE = code exchange (`?code=`), required for server-side auth. In a static PWA, supabase-js with `detectSessionInUrl: true` handles both.

## Forgot password
1. Public "reset" page: `resetPasswordForEmail(email, { redirectTo: 'https://<site>/account/update-password' })` -> `POST /auth/v1/recover`. `redirectTo` must be allow-listed.
2. It does **not** reveal whether the account exists (no email sent, no error) — show the same message either way.
3. The email link signs the user in and fires `onAuthStateChange` event `PASSWORD_RECOVERY`; show the new-password form, then `updateUser({ password })` (`PUT /auth/v1/user`). The change-password page is for authenticated users only.
4. PKCE variant: email template uses `{{ .TokenHash }}` + `type=recovery` and a confirm route calls `verifyOtp`.

## User data rules (managing-user-data)
- `auth` schema is not exposed by the API: keep app data in `public.profiles` keyed by `auth.users.id` with `on delete cascade`.
- `user_metadata` is user-editable (`updateUser({ data })`): **never** use it for roles/authorization.
- Deleting a user does not kill already issued access tokens; they stay valid until `exp` (keep expiry short).

## Free plan limits (relevant to CleanQuote)
- 2 free projects; **50,000 MAU** (and 50,000 third-party MAU, e.g. Google); 500 MB DB per project; 5 GB egress.
- **Pausing:** Free projects with low activity over 7 days are paused (warning email ~1 week before). Restore from the Dashboard within 90 days. Pro plan is never paused. While paused, login and all role checks fail -> Functions must fail closed (401/503), estimates keep working (no Supabase dependency).
- **Email rate limit:** built-in email provider sends only **2 emails per hour per project** (sign-up confirmations, password resets). Configure **custom SMTP** (Auth > SMTP) before real users; then the limit is configurable.
- Other defaults: `/signup`, `/recover`, `/user` 30 req / 5 min per IP; `/token` 150 req / 5 min per IP; `/recover` and `/signup` 60 s per user between requests. Errors: `429`, `over_email_send_rate_limit`, `over_request_rate_limit`.

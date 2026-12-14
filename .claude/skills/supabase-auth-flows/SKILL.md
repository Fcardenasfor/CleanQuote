---
name: supabase-auth-flows
description: "Supabase Auth client flows for CleanQuote: email+password sign up, log in, log out, forgot password, and Continue with Google. Use when building or reviewing login screens or auth state handling."
user-invocable: false
---

# supabase-auth-flows

Shared by: supabase-auth-engineer, agent-console-engineer, ux-designer-apple-hig, qa-engineer

- Client: `createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { auth: { flowType: "pkce", detectSessionInUrl: true } })` from a pinned `@supabase/supabase-js`. The publishable key is public by design; RLS protects data. **Never ship or use the secret/service_role key** (D14).
- Sign up: `auth.signUp({ email, password, options: { emailRedirectTo } })` (email confirmation on). Log in: `auth.signInWithPassword({ email, password })`. Log out: `auth.signOut()`.
- Forgot password: `auth.resetPasswordForEmail(email, { redirectTo: <site>/account/reset })`; on the `PASSWORD_RECOVERY` event from `onAuthStateChange`, call `auth.updateUser({ password })`.
- Google: `auth.signInWithOAuth({ provider: "google", options: { redirectTo: <site>/console/ } })`. Setup: Google Cloud OAuth client (Web), authorized redirect URI `https://<ref>.supabase.co/auth/v1/callback`; enable Google in Supabase Auth Providers with client ID/secret (stored in Supabase, not our env); add the Site URL and allow-list only the exact Redirect URLs we use (no wide wildcards).
- Calls to our Functions send `Authorization: Bearer ${session.access_token}` from `auth.getSession()`; supabase-js refreshes tokens automatically.
- Customers never need to log in for estimates (D3). Errors: generic messages ("Email or password is incorrect"), never reveal whether an email exists.
- Free plan: built-in email sends only ~2 emails/hour, so set up custom SMTP before launch. Projects pause after 7 inactive days.
- Knowledge: `knowledge/supabase-auth-engineer/`.

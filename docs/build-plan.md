# Build plan (not started; nothing is built yet)

The orchestrator (Conrad) runs these waves. Experts within a wave work **in parallel** on separate files. Handoffs go through Conrad. Every wave ends with Tess (QA) and, for anything security-related, Rook.

| Wave | Who (parallel) | Output | Gate |
|---|---|---|---|
| 0. Design | Vera (architecture, ADRs), Wren + Sable (flows, tokens), Penny (`rates.json`) | Interfaces, `endpoint-contract`, screens | Conrad sign-off |
| 1. Estimator | Atlas (`geocode`/`reverse` proxy, US-only validation), Penny (`estimate.js`), Pip (manifest, SW, icons), Wren/Sable (wizard UI) | Open estimator, no login (D3, D13) | Tess: unit + e2e + axe |
| 2. Auth | **Sol** (`supabase/migrations/0001_profiles.sql`, `public/js/auth.js`, `public/account/*`, `shared/supabase-guard.ts`), Juno (env vars, CSP headers) | Sign up / log in / log out / forgot password / Google; profiles + RLS; guard | **Rook reviews every migration and the guard**; Tess A-10..A-13 |
| 3. Console | Kit (agents list, chat SSE, proposals, Approve → GitHub, all behind the guard), Rook (path allow-list, rate limits) | super_admin-only console | Rook + Tess |
| 4. Ship | Juno (deploy, Free-plan limits), Tess (regression, Lighthouse PWA) | Live on Netlify | Human approves |

## Manual steps (a human, once, in dashboards)
1. Create a Supabase project (Free). Copy the **Project URL** and the **publishable key** to Netlify env (`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`). Don't copy the secret key anywhere.
2. Auth → URL Configuration: Site URL = the Netlify URL. Allow-list only the exact redirect URLs (`/account/reset.html`, `/console/`).
3. Auth → Providers → Google:
   - create an OAuth client in Google Cloud with authorized redirect URI `https://<ref>.supabase.co/auth/v1/callback`;
   - paste the client ID and secret into Supabase. That secret stays in Supabase and never touches our code.
4. Turn on email confirmation and CAPTCHA (hCaptcha/Turnstile free). Turn on MFA for the dashboard account.
5. Run the migration in the SQL editor. Sign up yourself, then set the role in the SQL editor: `update public.profiles set role='super_admin' where id='<your user id>';`. The role-lock trigger lets the SQL editor (`postgres` role) do this, but never an `authenticated` user.
6. Netlify env:
   - secrets: `ANTHROPIC_API_KEY`, `GITHUB_TOKEN` (fine-grained, this repo only);
   - non-secret: `GITHUB_REPO`, `GITHUB_BRANCH=main`, `GEOCODER_*`, cost guards.

## Definition of done for auth
- A non-logged-in user and a `user`-role user both get 401/403 from every console Function. Tested by calling each Function directly, not only through the UI.
- An authenticated user can't update `profiles.role` via REST (tested), and there is no INSERT/UPDATE policy on `profiles`.
- No secret key in the repo, the browser bundle or Netlify env. A grep check runs in CI.
- Estimates for US addresses still work with no login. Non-US addresses get no price.

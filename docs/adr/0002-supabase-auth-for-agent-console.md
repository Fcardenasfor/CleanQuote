# 0002. Supabase Auth with a super_admin role for the Agent Console

Status: accepted (implements D12, D14; supersedes the console password gate in D4)

## Context
The console needs real accounts (sign up, password reset, Google sign-in) and one privileged role, without running our own auth server or paying for it. Public estimates must stay open.

## Decision
We will use Supabase Auth (Free plan) from the browser with the publishable key, store roles in `public.profiles` protected by RLS, and have every console Netlify Function verify the Supabase access token (JWKS) and read the caller's role on every request. Only `super_admin` passes. We will never use the secret/service_role key.

## Consequences
+ Managed, free email/password + Google login; no password hashes or session secrets in our env.
+ Roles can't be self-assigned: RLS allows reading your own row only, and a trigger blocks role changes.
− New external dependency (supabase.co) in CSP `connect-src`; free projects pause after inactivity.
− Sessions live in localStorage (supabase-js default): XSS is the main risk, so strict CSP and no `innerHTML` are mandatory.
− One extra REST call per console request for the role (acceptable at this scale).

---
name: supabase-rls-profiles
description: "The profiles table, its trigger and row level security: role column default 'user', users read only their own row and can never change their role. Use when writing or reviewing SQL, policies or role changes."
user-invocable: false
---

# supabase-rls-profiles

Shared by: supabase-auth-engineer, security-expert, software-architect

- `public.profiles(id uuid primary key references auth.users(id) on delete cascade, role text not null default 'user' check (role in ('user','super_admin')), created_at timestamptz default now())`.
- Row created by an `after insert on auth.users` trigger calling a `security definer` function with `set search_path = ''`.
- `alter table public.profiles enable row level security;` one SELECT policy `to authenticated using ((select auth.uid()) = id)`. **No insert/update/delete policies**; also `revoke insert, update, delete on public.profiles from anon, authenticated;` and a `before update` trigger that raises if `role` changes unless run by the owner/postgres role (defense in depth).
- First `super_admin`: the project owner runs `update public.profiles set role = 'super_admin' where id = (select id from auth.users where email = '...')` in the SQL editor. Never via the app or an agent.
- Migrations live in `supabase/migrations/` and are reviewed by the security expert. Tested example: `knowledge/supabase-auth-engineer/examples/`.

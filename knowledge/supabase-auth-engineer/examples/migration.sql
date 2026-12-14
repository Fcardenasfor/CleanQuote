-- CleanQuote: profiles + role for Supabase Auth users.
-- Run once in the Supabase SQL editor (or as a migration). Verified locally with rls-test.mjs (PGlite + stub auth schema).
-- Sources: supabase.com/docs/guides/auth/managing-user-data, /guides/database/postgres/row-level-security (read 2026-12-14).

-- 1. Table: one row per auth user. Role is 'user' unless the owner promotes it.
create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  role       text not null default 'user' check (role in ('user', 'super_admin')),
  created_at timestamptz not null default now()
);

-- 2. RLS on, and least privilege: clients may only SELECT; no insert/update/delete grants or policies.
alter table public.profiles enable row level security;
revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;

create policy "Users can read their own profile"
  on public.profiles for select
  to authenticated
  using ( (select auth.uid()) = id );

-- 3. Create the profile row when a user signs up (email/password or Google).
--    security definer so it can insert despite RLS; empty search_path => schema-qualify everything.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 4. Role lock (defense in depth): even if an UPDATE grant/policy is added later by mistake,
--    API roles can never change role. The owner (postgres, SQL editor) still can.
create function public.prevent_role_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role is distinct from old.role and current_user in ('anon', 'authenticated') then
    raise exception 'role can only be changed by the project owner' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function public.prevent_role_change() from public, anon, authenticated;

create trigger profiles_lock_role
  before update on public.profiles
  for each row execute function public.prevent_role_change();

-- 5. First super_admin: the OWNER runs this by hand in the SQL editor after signing up once.
-- update public.profiles set role = 'super_admin'
--   where id = (select id from auth.users where email = 'owner@example.com');

// Loads migration.sql into PGlite (real Postgres in WASM) with a minimal stub of Supabase's auth schema,
// then checks RLS + grants + role lock as the `authenticated` / `anon` roles. Run: node rls-test.mjs
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';

const db = new PGlite();
const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';

// Stub of what Supabase provides: roles, auth.users, auth.uid().
await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema public, auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
`);
await db.exec(readFileSync(new URL('./migration.sql', import.meta.url), 'utf8'));

// Sign-ups (Supabase Auth inserts into auth.users) -> trigger creates profiles.
await db.exec(`insert into auth.users (id, email) values ('${A}', 'a@example.com'), ('${B}', 'b@example.com');`);
// Owner promotes B in the SQL editor (runs as postgres): must be allowed.
await db.exec(`update public.profiles set role = 'super_admin' where id = '${B}';`);

// Run SQL as an API role with a given JWT sub, inside a transaction that is rolled back.
async function as(role, sub, sql) {
  await db.exec(`begin; set local role ${role}; select set_config('request.jwt.claim.sub', '${sub ?? ''}', true);`);
  try { return { rows: (await db.query(sql)).rows }; }
  catch (e) { return { error: e.message }; }
  finally { await db.exec('rollback;'); }
}

const all = await db.query('select id, role from public.profiles order by id');
console.assert(all.rows.length === 2, 'trigger created one profile per user');
console.assert(all.rows[0].role === 'user', "default role is 'user'");
console.assert(all.rows[1].role === 'super_admin', 'owner can promote in SQL editor');

let r = await as('authenticated', A, 'select id, role from public.profiles');
console.assert(r.rows?.length === 1 && r.rows[0].id === A && r.rows[0].role === 'user', 'A reads only own row', r);

r = await as('authenticated', B, 'select role from public.profiles');
console.assert(r.rows?.length === 1 && r.rows[0].role === 'super_admin', 'B reads own super_admin role', r);

r = await as('anon', null, 'select * from public.profiles');
console.assert(/permission denied/.test(r.error ?? ''), 'anon cannot read profiles', r);

r = await as('authenticated', A, `update public.profiles set role = 'super_admin' where id = '${A}'`);
console.assert(/permission denied/.test(r.error ?? ''), 'A cannot update role', r);

r = await as('authenticated', A, `insert into public.profiles (id, role) values ('${A}', 'super_admin')`);
console.assert(/permission denied/.test(r.error ?? ''), 'A cannot insert', r);

r = await as('authenticated', A, `delete from public.profiles where id = '${A}'`);
console.assert(/permission denied/.test(r.error ?? ''), 'A cannot delete', r);

// Defense in depth: simulate a later mistake (UPDATE grant + policy). The role-lock trigger still blocks.
await db.exec('begin;');
await db.exec(`grant update on public.profiles to authenticated;
  create policy "oops" on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
  set local role authenticated; select set_config('request.jwt.claim.sub', '${A}', true);`);
let lockErr = '';
try { await db.query(`update public.profiles set role = 'super_admin' where id = '${A}'`); } catch (e) { lockErr = e.message; }
await db.exec('rollback;');
console.assert(/only be changed by the project owner/.test(lockErr), 'role-lock trigger blocks role change', lockErr);

const after = await db.query(`select role from public.profiles where id = '${A}'`);
console.assert(after.rows[0].role === 'user', 'A is still user');

// Deleting the auth user cascades to profiles.
await db.exec(`delete from auth.users where id = '${A}';`);
console.assert((await db.query('select count(*)::int n from public.profiles')).rows[0].n === 1, 'on delete cascade');

console.log('rls-test OK');

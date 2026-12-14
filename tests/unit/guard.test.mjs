import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPair } from "jose";
import { start, mintToken, USERS } from "../mocks/supabase-mock.mjs";

const mock = await start(0);
process.env.SUPABASE_URL = mock.url;
process.env.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
const { requireSuperAdmin } = await import("../../shared/supabase-guard.ts");
const admin = USERS["admin@example.test"], user = USERS["user@example.test"];
const call = (token, opts) =>
  requireSuperAdmin(new Request("http://x/api/me", { headers: token ? { authorization: `Bearer ${token}` } : {} }), opts);
const mint = (u, o = {}) => mintToken({ sub: u.id, email: u.email, base: mock.url, ...o });
const status = async (r) => (r.ok ? 200 : r.response.status);

test.after(() => mock.close());

test("no token / garbage -> 401", async () => {
  assert.equal(await status(await call(null)), 401);
  assert.equal(await status(await call("garbage")), 401);
  assert.equal(await status(await call("a.b.c")), 401);
});
test("bad signature (wrong key) -> 401", async () => {
  const { privateKey } = await generateKeyPair("ES256");
  assert.equal(await status(await call(await mint(admin, { key: privateKey }))), 401);
});
test("expired -> 401", async () => {
  assert.equal(await status(await call(await mint(admin, { exp: Math.floor(Date.now() / 1000) - 60 }))), 401);
});
test("wrong aud / wrong iss -> 401", async () => {
  assert.equal(await status(await call(await mint(admin, { aud: "other" }))), 401);
  assert.equal(await status(await call(await mint(admin, { iss: "https://evil.example/auth/v1" }))), 401);
});
test("role user -> 403", async () => {
  const r = await call(await mint(user));
  assert.equal(r.ok, false);
  assert.equal(r.response.status, 403);
  assert.equal((await r.response.json()).error.code, "FORBIDDEN");
});
test("super_admin -> ok; sends publishable key + user token only", async () => {
  const token = await mint(admin);
  let seen;
  const r = await call(token, { fetchImpl: (u, i) => ((seen = { u, i }), fetch(u, i)) });
  assert.deepEqual(r, { ok: true, userId: admin.id, email: admin.email, role: "super_admin" });
  assert.equal(seen.i.headers.apikey, "sb_publishable_test");
  assert.equal(seen.i.headers.Authorization, `Bearer ${token}`);
  assert.match(seen.u, /\/rest\/v1\/profiles\?id=eq\.[\w-]+&select=role$/);
});
test("PostgREST 401 -> 401; failure / network error -> 503 (fail closed)", async () => {
  const t = await mint(admin);
  assert.equal(await status(await call(t, { fetchImpl: async () => new Response("{}", { status: 401 }) })), 401);
  assert.equal(await status(await call(t, { fetchImpl: async () => new Response("{}", { status: 500 }) })), 503);
  assert.equal(await status(await call(t, { fetchImpl: async () => { throw new Error("down"); } })), 503);
  assert.equal(await status(await call(t, { fetchImpl: async () => new Response("not json", { status: 200 }) })), 503);
});
test("missing env -> 503 NOT_CONFIGURED", async () => {
  const k = process.env.SUPABASE_PUBLISHABLE_KEY;
  delete process.env.SUPABASE_PUBLISHABLE_KEY;
  try {
    const r = await call(await mint(admin));
    assert.equal(r.response.status, 503);
    assert.equal((await r.response.json()).error.code, "NOT_CONFIGURED");
  } finally { process.env.SUPABASE_PUBLISHABLE_KEY = k; }
});
test("/api/me handler", async () => {
  const { default: me } = await import("../../netlify/functions/me.mts");
  const ok = await me(new Request("http://x/api/me", { headers: { authorization: `Bearer ${await mint(admin)}` } }), {});
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { userId: admin.id, email: admin.email, role: "super_admin" });
  assert.equal((await me(new Request("http://x/api/me"), {})).status, 401);
});
test("alg none / HS256 / anonymous / no profile row", async () => {
  const { SignJWT, UnsecuredJWT } = await import("jose");
  const claims = { role: "authenticated", sub: admin.id, aud: "authenticated", iss: `${mock.url}/auth/v1` };
  const none = new UnsecuredJWT(claims).setExpirationTime("1h").encode();
  assert.equal(await status(await call(none)), 401);
  const hs = await new SignJWT(claims).setProtectedHeader({ alg: "HS256" }).setExpirationTime("1h")
    .sign(new TextEncoder().encode("sb_publishable_test-padding-padding-32b"));
  assert.equal(await status(await call(hs)), 401);
  const { mockPrivateKey } = await import("../mocks/supabase-mock.mjs");
  const anon = await new SignJWT({ ...claims, is_anonymous: true }).setProtectedHeader({ alg: "ES256", kid: "mock-key-1" })
    .setExpirationTime("1h").sign(mockPrivateKey);
  assert.equal(await status(await call(anon)), 401);
  const t = await mint(admin);
  const r = await call(t, { fetchImpl: async () => new Response("[]", { status: 200 }) });
  assert.equal(r.response.status, 403);
});

import test from "node:test";
import assert from "node:assert/strict";
import { start as startSupabase, mintToken, USERS } from "../mocks/supabase-mock.mjs";

const sb = await startSupabase(0);
Object.assign(process.env, { CQ_BLOBS: "memory", SUPABASE_URL: sb.url, SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test" });
const { default: proposals } = await import("../../netlify/functions/proposals.mts");
const { default: agents } = await import("../../netlify/functions/agents.mts");
const { resetMemoryStores, store } = await import("../../shared/blobs.ts");
test.after(() => sb.close());
test.beforeEach(() => resetMemoryStores());

const admin = USERS["admin@example.test"], user = USERS["user@example.test"];
const ORIGIN = "http://app.test";
async function call(fn, method, path, { u = admin, params = {}, origin = ORIGIN } = {}) {
  const headers = { origin };
  if (u) headers.authorization = `Bearer ${await mintToken({ sub: u.id, email: u.email, base: sb.url })}`;
  return fn(new Request(ORIGIN + path, { method, headers, ...(method === "POST" ? { body: "{}" } : {}) }), { ip: "203.0.113.7", params });
}
const mk = (id, over = {}) => ({
  id, agent: "qa-engineer", summary: `Proposal ${id.slice(0, 4)}`, status: "pending", createdAt: new Date().toISOString(), createdBy: admin.id,
  baseCommit: "abc", files: [{ path: "docs/a.md", content: "new", oldContent: null, baseSha: null }, { path: "docs/b.md", content: "x", oldContent: "y", baseSha: "s" }],
  decidedAt: null, decidedBy: null, commitSha: null, commitUrl: null, error: null, warnings: [], ...over,
});
const ID1 = "11111111-aaaa-4aaa-8aaa-111111111111", ID2 = "22222222-aaaa-4aaa-8aaa-222222222222", ID3 = "33333333-aaaa-4aaa-8aaa-333333333333";

test("guarded: 401 / 403 on every route, agents too", async () => {
  for (const [fn, m, p, params] of [[proposals, "GET", "/api/proposals", {}], [proposals, "GET", `/api/proposals/${ID1}`, { id: ID1 }],
    [proposals, "POST", `/api/proposals/${ID1}/reject`, { id: ID1 }], [agents, "GET", "/api/agents", {}]]) {
    assert.equal((await call(fn, m, p, { u: null, params })).status, 401);
    assert.equal((await call(fn, m, p, { u: user, params })).status, 403);
  }
});

test("GET /api/agents lists public agent data only", async () => {
  const r = await call(agents, "GET", "/api/agents");
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("cache-control"), "no-store");
  const { agents: list } = await r.json();
  assert.ok(list.length >= 13);
  for (const a of list) { assert.ok(!("system" in a) && !("knowledge" in a)); assert.ok(a.displayName && a.modelId && a.personality); }
  assert.equal((await call(agents, "POST", "/api/agents")).status, 405);
});

test("list (pending default / all, newest first, summaries), get, expired", async () => {
  const s = store("proposals");
  await s.setJSON(ID1, mk(ID1, { createdAt: new Date(Date.now() - 3600e3).toISOString() }));
  await s.setJSON(ID2, mk(ID2, { createdAt: new Date().toISOString() }));
  await s.setJSON(ID3, mk(ID3, { status: "rejected" }));
  const pending = (await (await call(proposals, "GET", "/api/proposals")).json()).proposals;
  assert.deepEqual(pending.map((p) => p.id), [ID2, ID1]);
  assert.deepEqual(pending[0].files, [{ path: "docs/a.md", isNew: true }, { path: "docs/b.md", isNew: false }]);
  const all = (await (await call(proposals, "GET", "/api/proposals?status=all")).json()).proposals;
  assert.equal(all.length, 3);
  assert.equal((await call(proposals, "GET", "/api/proposals?status=bogus")).status, 400);
  const one = await call(proposals, "GET", `/api/proposals/${ID2}`, { params: { id: ID2 } });
  assert.equal((await one.json()).proposal.files[1].oldContent, "y");
  assert.equal((await call(proposals, "GET", "/api/proposals/nope", { params: { id: "nope" } })).status, 404);
  await s.setJSON(ID1, mk(ID1, { createdAt: new Date(Date.now() - 8 * 864e5).toISOString() }));
  assert.equal((await (await call(proposals, "GET", `/api/proposals/${ID1}`, { params: { id: ID1 } })).json()).proposal.status, "expired");
});

test("reject: pending → rejected; again → 409; origin mismatch → 403; GET → 405", async () => {
  await store("proposals").setJSON(ID1, mk(ID1));
  const path = `/api/proposals/${ID1}/reject`, params = { id: ID1 };
  assert.equal((await call(proposals, "POST", path, { params, origin: "https://evil.example" })).status, 403);
  assert.equal((await call(proposals, "GET", path, { params })).status, 405);
  const r = await call(proposals, "POST", path, { params });
  assert.equal(r.status, 200);
  const { proposal } = await r.json();
  assert.equal(proposal.status, "rejected");
  assert.equal(proposal.decidedBy, admin.email);
  const again = await call(proposals, "POST", path, { params });
  assert.equal(again.status, 409);
  assert.equal((await again.json()).error.code, "NOT_PENDING");
  assert.equal((await call(proposals, "POST", `/api/proposals/${ID2}/reject`, { params: { id: ID2 } })).status, 404);
});

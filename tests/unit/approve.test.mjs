import test from "node:test";
import assert from "node:assert/strict";
import { start as startSupabase, mintToken, USERS } from "../mocks/supabase-mock.mjs";
import { start as startGitHub } from "../mocks/github-mock.mjs";

const sb = await startSupabase(0);
const gh = await startGitHub(0, { seed: { "README.md": "# CleanQuote\n", "public/data/rates.json": '{"v":1}\n', "docs/other.md": "other\n" } });
Object.assign(process.env, {
  CQ_BLOBS: "memory", SUPABASE_URL: sb.url, SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
  GITHUB_API_URL: gh.url, GITHUB_TOKEN: "test-token", GITHUB_REPO: "Fcardenasfor/SunshineQuotes", GITHUB_BRANCH: "main",
});
const { default: approve } = await import("../../netlify/functions/proposal-approve.mts");
const { resetMemoryStores, store } = await import("../../shared/blobs.ts");
const { githubConfig, getFile } = await import("../../shared/github.ts");
test.after(async () => { await sb.close(); await gh.close(); });
test.beforeEach(async () => { resetMemoryStores(); await fetch(`${gh.url}/__mock/reset`, { method: "POST" }); });

const admin = USERS["admin@example.test"], user = USERS["user@example.test"];
const ORIGIN = "http://app.test";
async function doApprove(id, { u = admin, origin = ORIGIN } = {}) {
  const headers = { origin, "content-type": "application/json" };
  if (u) headers.authorization = `Bearer ${await mintToken({ sub: u.id, email: u.email, base: sb.url })}`;
  return approve(new Request(`${ORIGIN}/api/proposals/${id}/approve`, { method: "POST", headers, body: "{}" }), { ip: "203.0.113.7", params: { id } });
}
async function makeProposal(files, over = {}) {
  const cfg = githubConfig();
  const full = [];
  for (const f of files) { const cur = await getFile(cfg, f.path); full.push({ ...f, oldContent: cur?.content ?? null, baseSha: cur?.sha ?? null }); }
  const p = { id: crypto.randomUUID(), agent: "pricing-domain-expert", summary: "Update rates and docs", status: "pending", createdAt: new Date().toISOString(),
    createdBy: admin.id, baseCommit: gh.head, files: full, decidedAt: null, decidedBy: null, commitSha: null, commitUrl: null, error: null, warnings: [], ...over };
  await store("proposals").setJSON(p.id, p);
  return p;
}
const stored = (id) => store("proposals").get(id, { type: "json" });
const writes = () => gh.requests.filter((r) => r.method !== "GET");

test("401 / 403 / Origin mismatch → no GitHub calls", async () => {
  const p = await makeProposal([{ path: "README.md", content: "x\n" }]);
  gh.requests.length = 0;
  assert.equal((await doApprove(p.id, { u: null })).status, 401);
  assert.equal((await doApprove(p.id, { u: user })).status, 403);
  const r = await doApprove(p.id, { origin: "https://evil.example" });
  assert.equal(r.status, 403);
  assert.equal((await r.json()).error.code, "FORBIDDEN");
  assert.equal(gh.requests.length, 0);
  assert.equal((await stored(p.id)).status, "pending");
});

test("happy path: multi-file atomic commit on main via Git Data API, never forced", async () => {
  const before = gh.head;
  const p = await makeProposal([{ path: "README.md", content: "# CleanQuote v2\n" }, { path: "public/data/rates.json", content: '{"v":2}\n' }, { path: "docs/new.md", content: "new\n" }]);
  gh.requests.length = 0;
  const r = await doApprove(p.id);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("cache-control"), "no-store");
  const { proposal } = await r.json();
  assert.equal(proposal.status, "approved");
  assert.equal(proposal.commitSha, gh.head);
  assert.equal(proposal.commitUrl, `https://github.com/Fcardenasfor/SunshineQuotes/commit/${gh.head}`);
  assert.equal(proposal.decidedBy, admin.email);
  assert.ok(!("lock" in proposal));
  assert.equal(gh.fileAt("README.md"), "# CleanQuote v2\n");
  assert.equal(gh.fileAt("public/data/rates.json"), '{"v":2}\n');
  assert.equal(gh.fileAt("docs/new.md"), "new\n");
  assert.equal(gh.fileAt("docs/other.md"), "other\n");
  const state = await (await fetch(`${gh.url}/__mock/state`)).json();
  assert.deepEqual(state.parents, [before]);
  assert.equal(state.message, "Update rates and docs\n\nProposed-by: pricing-domain-expert via CleanQuote Agent Console\nApproved-by: admin@example.test");
  const w = writes();
  assert.deepEqual(w.map((x) => x.method + " " + x.path.replace("/repos/Fcardenasfor/SunshineQuotes/", "")),
    ["POST git/blobs", "POST git/blobs", "POST git/blobs", "POST git/trees", "POST git/commits", "PATCH git/refs/heads/main"]);
  assert.equal(w.at(-1).body.force, false);
  assert.ok(w.every((x) => x.body.encoding === undefined || x.body.encoding === "utf-8"));
  assert.ok(gh.requests.every((x) => x.headers["x-github-api-version"] === "2026-03-10" && x.headers["user-agent"] === "CleanQuote-AgentConsole"));
  // approving again → NOT_PENDING
  const again = await doApprove(p.id);
  assert.equal(again.status, 409);
  assert.equal((await again.json()).error.code, "NOT_PENDING");
});

test("STALE when a file changed on main since the proposal (baseSha mismatch)", async () => {
  const p = await makeProposal([{ path: "README.md", content: "mine\n" }]);
  gh.commitOnMain("README.md", "someone else\n");
  const head = gh.head;
  const r = await doApprove(p.id);
  assert.equal(r.status, 409);
  const body = await r.json();
  assert.equal(body.error.code, "STALE");
  assert.equal(body.proposal.status, "stale");
  assert.equal((await stored(p.id)).status, "stale");
  assert.equal(gh.head, head);
  assert.equal(writes().length, 0);
});

test("STALE when a new file now exists (baseSha null requires 404)", async () => {
  const p = await makeProposal([{ path: "docs/brand-new.md", content: "a\n" }]);
  gh.commitOnMain("docs/brand-new.md", "b\n");
  assert.equal((await doApprove(p.id)).status, 409);
});

test("main moves during commit: retried once, then STALE after the ref moved twice", async (t) => {
  const p = await makeProposal([{ path: "README.md", content: "mine\n" }]);
  const realFetch = globalThis.fetch;
  let patches = 0;
  globalThis.fetch = async (url, init) => {
    if (init?.method === "PATCH") { patches++; gh.commitOnMain("docs/other.md", `moved ${patches}\n`); }
    return realFetch(url, init);
  };
  t.after(() => { globalThis.fetch = realFetch; });
  const r = await doApprove(p.id);
  globalThis.fetch = realFetch;
  assert.equal(patches, 2);
  assert.equal(r.status, 409);
  assert.equal((await r.json()).error.code, "STALE");
  assert.equal(gh.fileAt("README.md"), "# CleanQuote\n");
});

test("main moves once: retry succeeds on the fresh head", async (t) => {
  const p = await makeProposal([{ path: "README.md", content: "mine\n" }]);
  const realFetch = globalThis.fetch;
  let patches = 0;
  globalThis.fetch = async (url, init) => {
    if (init?.method === "PATCH" && ++patches === 1) gh.commitOnMain("docs/other.md", "moved\n");
    return realFetch(url, init);
  };
  t.after(() => { globalThis.fetch = realFetch; });
  const r = await doApprove(p.id);
  globalThis.fetch = realFetch;
  assert.equal(r.status, 200);
  assert.equal(gh.fileAt("README.md"), "mine\n");
  assert.equal(gh.fileAt("docs/other.md"), "moved\n");
});

test("NOT_PENDING for rejected and expired; 404 unknown; PATH_NOT_ALLOWED keeps pending", async () => {
  const rej = await makeProposal([{ path: "README.md", content: "x\n" }], { status: "rejected" });
  assert.equal((await (await doApprove(rej.id)).json()).error.code, "NOT_PENDING");
  const old = await makeProposal([{ path: "README.md", content: "x\n" }], { createdAt: new Date(Date.now() - 8 * 864e5).toISOString() });
  assert.equal((await doApprove(old.id)).status, 409);
  assert.equal((await doApprove(crypto.randomUUID())).status, 404);
  const bad = await makeProposal([{ path: "README.md", content: "x\n" }]);
  await store("proposals").setJSON(bad.id, { ...bad, files: [{ path: "netlify.toml", content: "[build]\n", oldContent: null, baseSha: null }] });
  const r = await doApprove(bad.id);
  assert.equal(r.status, 422);
  assert.equal((await r.json()).error.code, "PATH_NOT_ALLOWED");
  assert.equal((await stored(bad.id)).status, "pending");
  assert.equal(writes().length, 0);
});

test("GitHub failure → failed + 502; no token → 503", async () => {
  const p = await makeProposal([{ path: "README.md", content: "x\n" }]);
  const tok = process.env.GITHUB_TOKEN;
  delete process.env.GITHUB_TOKEN;
  try { assert.equal((await doApprove(p.id)).status, 503); } finally { process.env.GITHUB_TOKEN = tok; }
  process.env.GITHUB_API_URL = "http://127.0.0.1:9";
  try {
    const r = await doApprove(p.id);
    assert.equal(r.status, 502);
    assert.equal((await r.json()).error.code, "UPSTREAM");
    assert.equal((await stored(p.id)).status, "failed");
  } finally { process.env.GITHUB_API_URL = gh.url; }
});

test("approve rate limit: 10/hour per user", async () => {
  const p = await makeProposal([{ path: "README.md", content: "x\n" }], { status: "rejected" });
  for (let i = 0; i < 10; i++) assert.equal((await doApprove(p.id)).status, 409);
  const r = await doApprove(p.id);
  assert.equal(r.status, 429);
  assert.ok(Number(r.headers.get("retry-after")) > 0);
});

test("approving lock: fresh lock → NOT_PENDING; lock older than 2 min is recovered and approve succeeds", async () => {
  const fresh = await makeProposal([{ path: "README.md", content: "fresh\n" }], { status: "approving", lock: "x", lockedAt: new Date().toISOString() });
  assert.equal((await (await doApprove(fresh.id)).json()).error.code, "NOT_PENDING");
  const stuck = await makeProposal([{ path: "README.md", content: "stuck\n" }], { status: "approving", lock: "y", lockedAt: new Date(Date.now() - 3 * 60_000).toISOString() });
  const r = await doApprove(stuck.id);
  assert.equal(r.status, 200);
  const s = await stored(stuck.id);
  assert.equal(s.status, "approved");
  assert.equal(s.lock, undefined);
  assert.equal(s.lockedAt, undefined);
});

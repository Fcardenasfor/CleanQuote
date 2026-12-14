import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { start as startSupabase, mintToken, USERS } from "../mocks/supabase-mock.mjs";
import { start as startAnthropic } from "../mocks/anthropic-mock.mjs";
import { start as startGitHub } from "../mocks/github-mock.mjs";

execFileSync(process.execPath, [new URL("../../scripts/build-agents.mjs", import.meta.url).pathname], { stdio: "ignore" });
const sb = await startSupabase(0), ai = await startAnthropic(0), gh = await startGitHub(0, { seed: { "public/data/rates.json": '{"version":"x"}\n', "docs/readme.md": "# Docs\n" } });
Object.assign(process.env, {
  CQ_BLOBS: "memory", SUPABASE_URL: sb.url, SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
  ANTHROPIC_BASE_URL: ai.url, ANTHROPIC_API_KEY: "test-key", GITHUB_API_URL: gh.url, GITHUB_TOKEN: "test-token",
  GITHUB_REPO: "Fcardenasfor/SunshineQuotes", GITHUB_BRANCH: "main",
});
delete process.env.AGENT_DAILY_MESSAGE_CAP;
const { default: chat } = await import("../../netlify/functions/agent-chat.mts");
const { resetMemoryStores, store } = await import("../../shared/blobs.ts");
const { getAgent } = await import("../../shared/agents.ts");
test.after(async () => { await sb.close(); await ai.close(); await gh.close(); });
test.beforeEach(() => { resetMemoryStores(); ai.requests.length = 0; gh.requests.length = 0; });

const admin = USERS["admin@example.test"], user = USERS["user@example.test"];
const tokenFor = (u) => mintToken({ sub: u.id, email: u.email, base: sb.url });
const ORIGIN = "http://app.test";
async function post(body, { token, origin = ORIGIN, raw } = {}) {
  const headers = { "content-type": "application/json", origin };
  if (token !== null) headers.authorization = `Bearer ${token ?? (await tokenFor(admin))}`;
  return chat(new Request(`${ORIGIN}/api/agent/chat`, { method: "POST", headers, body: raw ?? JSON.stringify(body) }), { ip: "203.0.113.7", params: {} });
}
async function events(res) {
  const text = await res.text();
  return text.split("\n\n").filter(Boolean).map((chunk) => { assert.match(chunk, /^data: /); return JSON.parse(chunk.slice(6)); });
}
const say = (agent, content) => ({ agent, messages: [{ role: "user", content }] });

test("401 / 403 / cross-origin without calling Anthropic or GitHub", async () => {
  assert.equal((await post(say("qa-engineer", "hi"), { token: null })).status, 401);
  const r403 = await post(say("qa-engineer", "hi"), { token: await tokenFor(user) });
  assert.equal(r403.status, 403);
  assert.equal(r403.headers.get("cache-control"), "no-store");
  assert.equal((await post(say("qa-engineer", "hi"), { origin: "https://evil.example" })).status, 403);
  assert.equal(ai.requests.length, 0);
  assert.equal(gh.requests.length, 0);
});

test("validation: 400 / 404 / 413 / 503", async () => {
  assert.equal((await post(null, { raw: "{nope" })).status, 400);
  assert.equal((await post({ agent: "qa-engineer", messages: [{ role: "assistant", content: "x" }] })).status, 400);
  assert.equal((await post({ agent: "qa-engineer", messages: [{ role: "user", content: "a" }, { role: "assistant", content: "b" }] })).status, 400);
  assert.equal((await post(say("nobody", "hi"))).status, 404);
  assert.equal((await post(say("qa-engineer", "x".repeat(20_001)))).status, 413);
  const many = Array.from({ length: 11 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: "x" }));
  assert.equal((await post({ agent: "qa-engineer", messages: many })).status, 413);
  assert.equal((await post(null, { raw: JSON.stringify(say("qa-engineer", "y".repeat(70_000))) })).status, 413);
  const key = process.env.ANTHROPIC_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;
  try { assert.equal((await post(say("qa-engineer", "hi"))).status, 503); } finally { process.env.ANTHROPIC_API_KEY = key; }
  assert.equal(ai.requests.length, 0);
});

test("SSE sequence, model id per agent, system = agent body + knowledge, no forbidden params", async () => {
  const res = await post(say("netlify-engineer", "hello"));
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /^text\/event-stream/);
  assert.equal(res.headers.get("cache-control"), "no-store");
  const ev = await events(res);
  assert.equal(ev.filter((e) => e.type === "text").map((e) => e.text).join(""), "Hello from claude-haiku-5-5.");
  assert.deepEqual(ev.at(-1), { type: "done", stopReason: "end_turn", usage: { inputTokens: 125, outputTokens: 12 } });
  assert.equal(ai.requests.length, 1);
  const { body, headers } = ai.requests[0];
  assert.equal(headers["anthropic-version"], "2023-06-01");
  assert.equal(body.model, "claude-haiku-5-5");
  assert.equal(body.stream, true);
  assert.equal(body.max_tokens, 4000);
  for (const k of ["temperature", "thinking", "tool_choice", "top_p"]) assert.ok(!(k in body), k);
  const agent = getAgent("netlify-engineer");
  assert.ok(body.system[0].text.startsWith(agent.system));
  assert.equal(body.system[1].text, agent.knowledge);
  assert.ok(agent.knowledge.includes("=== knowledge/netlify-engineer/"));
  assert.deepEqual(body.system[1].cache_control, { type: "ephemeral" });
  assert.deepEqual(body.tools.map((t) => t.name), ["propose_change", "read_file"]);
  assert.ok(body.tools.every((t) => t.strict === true));
  // opus agent
  await events(await post(say("security-expert", "hi")));
  assert.equal(ai.requests[1].body.model, "claude-opus-5-5");
});

test("propose_change → proposal stored, tool_result returned, thinking block passed back", async () => {
  const ev = await events(await post(say("software-architect", "please [[propose]]")));
  const types = ev.map((e) => e.type);
  assert.deepEqual([...new Set(types)], ["text", "tool", "proposal", "done"]);
  const tool = ev.find((e) => e.type === "tool");
  assert.deepEqual(tool, { type: "tool", name: "propose_change", path: "docs/mock-change.md" });
  const { proposal } = ev.find((e) => e.type === "proposal");
  assert.equal(proposal.status, "pending");
  assert.equal(proposal.agent, "software-architect");
  assert.deepEqual(proposal.files, [{ path: "docs/mock-change.md", isNew: true }]);
  assert.equal(proposal.createdBy, admin.id);
  assert.equal(proposal.baseCommit, gh.head);
  const stored = await store("proposals").get(proposal.id, { type: "json" });
  assert.equal(stored.files[0].content, "# Mock change\n\nProposed by the anthropic mock.\n");
  assert.equal(stored.files[0].baseSha, null);
  assert.equal(stored.files[0].oldContent, null);
  assert.equal(ev.at(-1).stopReason, "end_turn");
  assert.equal(ai.requests.length, 2);
  const second = ai.requests[1].body.messages;
  assert.equal(second.length, 3);
  assert.equal(second[1].role, "assistant");
  assert.equal(second[1].content[0].type, "thinking");
  assert.match(second[1].content[0].signature, /^sig-/);
  const tr = second[2].content[0];
  assert.equal(tr.type, "tool_result");
  assert.match(tr.content, new RegExp(`^Proposal ${proposal.id} saved; awaiting human approval\\.$`));
  assert.ok(!tr.is_error);
  assert.ok(gh.requests.every((r) => r.method === "GET"), "chat never writes to GitHub");
});

test("forbidden path → is_error tool_result, nothing stored", async () => {
  const ev = await events(await post(say("software-architect", "[[forbidden]]")));
  assert.ok(!ev.some((e) => e.type === "proposal"));
  const tr = ai.requests[1].body.messages[2].content[0];
  assert.equal(tr.is_error, true);
  assert.match(tr.content, /netlify\.toml/);
  assert.equal((await store("proposals").list()).blobs.length, 0);
  assert.equal(gh.requests.length, 0);
});

test("read_file reads main via the contents API", async () => {
  const ev = await events(await post(say("pricing-domain-expert", "[[read]]")));
  assert.deepEqual(ev.find((e) => e.type === "tool"), { type: "tool", name: "read_file", path: "public/data/rates.json" });
  const tr = ai.requests[1].body.messages[2].content[0];
  assert.equal(tr.content, '{"version":"x"}\n');
  const g = gh.requests[0];
  assert.equal(g.path, "/repos/Fcardenasfor/SunshineQuotes/contents/public/data/rates.json?ref=main");
  assert.equal(g.headers["x-github-api-version"], "2026-03-10");
  assert.equal(g.headers.accept, "application/vnd.github+json");
});

test("stop reasons: refusal, max_tokens, tool_limit; stream error → error event", async () => {
  assert.equal((await events(await post(say("qa-engineer", "[[refuse]]")))).at(-1).stopReason, "refusal");
  assert.equal((await events(await post(say("qa-engineer", "[[long]]")))).at(-1).stopReason, "max_tokens");
  ai.requests.length = 0;
  assert.equal((await events(await post(say("qa-engineer", "[[loop]]")))).at(-1).stopReason, "tool_limit");
  assert.equal(ai.requests.length, 4);
  const err = (await events(await post(say("qa-engineer", "[[error]]")))).at(-1);
  assert.equal(err.type, "error");
  assert.equal(err.code, "RATE_LIMITED");
  const key = process.env.ANTHROPIC_API_KEY;
  process.env.ANTHROPIC_BASE_URL = "http://127.0.0.1:9"; // closed port
  try { const e = (await events(await post(say("qa-engineer", "hi")))).at(-1); assert.deepEqual([e.type, e.code], ["error", "UPSTREAM"]); }
  finally { process.env.ANTHROPIC_BASE_URL = ai.url; process.env.ANTHROPIC_API_KEY = key; }
});

test("caps → 429 with Retry-After (global daily cap and per-user hourly)", async () => {
  process.env.AGENT_DAILY_MESSAGE_CAP = "2";
  try {
    assert.equal((await post(say("qa-engineer", "1"))).status, 200);
    assert.equal((await post(say("qa-engineer", "2"))).status, 200);
    const r = await post(say("qa-engineer", "3"));
    assert.equal(r.status, 429);
    assert.equal((await r.json()).error.code, "RATE_LIMITED");
    assert.ok(Number(r.headers.get("retry-after")) > 0);
    assert.equal(ai.requests.length, 2);
  } finally { delete process.env.AGENT_DAILY_MESSAGE_CAP; }
  resetMemoryStores();
  for (let i = 0; i < 20; i++) await (await post(say("qa-engineer", `m${i}`))).text();
  const r = await post(say("qa-engineer", "21st"));
  assert.equal(r.status, 429);
  assert.ok(Number(r.headers.get("retry-after")) > 0);
});

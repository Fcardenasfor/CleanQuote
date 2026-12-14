import test from "node:test";
import assert from "node:assert/strict";
process.env.CQ_BLOBS = "memory";
const { hit } = await import("../../shared/ratelimit.ts");
const { resetMemoryStores } = await import("../../shared/blobs.ts");

test.beforeEach(() => resetMemoryStores());

test("allows up to the limit, then blocks with retryAfter", async () => {
  for (let i = 1; i <= 3; i++) assert.deepEqual((await hit("k", 3, 60)).count, i);
  const r = await hit("k", 3, 60);
  assert.equal(r.ok, false);
  assert.equal(r.count, 3);
  assert.ok(r.retryAfter >= 1 && r.retryAfter <= 60);
});

test("keys are independent", async () => {
  assert.equal((await hit("a", 1, 60)).ok, true);
  assert.equal((await hit("a", 1, 60)).ok, false);
  assert.equal((await hit("b", 1, 60)).ok, true);
});

test("a new window resets the count", async (t) => {
  const real = Date.now;
  t.after(() => { Date.now = real; });
  Date.now = () => 1_000_000_000_000;
  assert.equal((await hit("w", 1, 60)).ok, true);
  assert.equal((await hit("w", 1, 60)).ok, false);
  Date.now = () => 1_000_000_000_000 + 60_000;
  assert.equal((await hit("w", 1, 60)).ok, true);
});

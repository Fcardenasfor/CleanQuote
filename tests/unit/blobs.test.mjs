import { test } from "node:test";
import assert from "node:assert/strict";
process.env.CQ_BLOBS = "memory";
const { store, resetMemoryStores } = await import("../../shared/blobs.ts");

test("memory store set/get/list/delete and isolation", async () => {
  resetMemoryStores();
  const a = store("proposals"), b = store("ratelimit");
  await a.setJSON("p:1", { x: 1 });
  await a.setJSON("q:1", { x: 2 });
  assert.deepEqual(await a.get("p:1", { type: "json" }), { x: 1 });
  assert.equal(await b.get("p:1", { type: "json" }), null);
  assert.deepEqual((await a.list({ prefix: "p:" })).blobs, [{ key: "p:1" }]);
  assert.equal((await a.list()).blobs.length, 2);
  await a.delete("p:1");
  assert.equal(await a.get("p:1", { type: "json" }), null);
  resetMemoryStores();
  assert.equal(await a.get("q:1", { type: "json" }), null);
});

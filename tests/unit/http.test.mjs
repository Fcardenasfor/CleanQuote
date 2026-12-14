import { test } from "node:test";
import assert from "node:assert/strict";
import { json, apiError, sameOrigin } from "../../shared/http.ts";

test("json sets content-type and no-store, allows override", async () => {
  const r = json(201, { a: 1 });
  assert.equal(r.status, 201);
  assert.match(r.headers.get("content-type"), /application\/json/);
  assert.equal(r.headers.get("cache-control"), "no-store");
  assert.deepEqual(await r.json(), { a: 1 });
  assert.equal(json(200, {}, { "cache-control": "public, max-age=60" }).headers.get("cache-control"), "public, max-age=60");
});

test("apiError body shape and headers", async () => {
  const r = apiError(429, "RATE_LIMITED", "Slow down", { "retry-after": "5" });
  assert.equal(r.status, 429);
  assert.equal(r.headers.get("retry-after"), "5");
  assert.deepEqual(await r.json(), { error: { code: "RATE_LIMITED", message: "Slow down" } });
});

test("sameOrigin", () => {
  const mk = (origin) => new Request("https://x.test/api/a", { method: "POST", headers: origin ? { origin } : {} });
  delete process.env.ALLOWED_ORIGINS;
  assert.equal(sameOrigin(mk("https://x.test")), true);
  assert.equal(sameOrigin(mk("https://evil.test")), false);
  assert.equal(sameOrigin(mk(null)), false);
  process.env.ALLOWED_ORIGINS = "http://localhost:8888, https://y.test";
  assert.equal(sameOrigin(mk("https://y.test")), true);
  delete process.env.ALLOWED_ORIGINS;
});

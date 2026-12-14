import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { start } from "../mocks/nominatim-mock.mjs";
import { geocode, reverse, GeoError, mapResult, normalizeQuery } from "../../shared/geocode.ts";

const mem = () => { const m = new Map(); return { get: async (k) => m.get(k) ?? null, setJSON: async (k, v) => void m.set(k, v), m }; };
const mk = (env, clock = { t: 1_000_000 }) => ({ cache: mem(), throttle: mem(), env, now: () => clock.t, clock });
let mock, requests;
test.before(async () => { mock = await start(0); requests = async () => (await fetch(mock.url + "/__mock/requests")).json(); });
test.after(() => mock.close());
const env = () => ({ GEOCODER_URL: mock.url, GEOCODER_UA: "CleanQuote-test/1.0" });

test("validation trims and bounds", async () => {
  assert.equal(normalizeQuery("  1  Main   St "), "1 Main St");
  assert.throws(() => normalizeQuery("abc"), (e) => e instanceof GeoError && e.status === 400);
  assert.throws(() => normalizeQuery("x".repeat(201)), GeoError);
  await assert.rejects(reverse(mk(env()), "91", "0"), (e) => e.status === 400);
  await assert.rejects(reverse(mk(env()), "abc", "0"), (e) => e.status === 400);
});

test("US result covered, params and UA sent, cache hit avoids upstream", async () => {
  await fetch(mock.url + "/__mock/reset", { method: "POST" });
  const d = mk(env());
  const r = await geocode(d, "1600 Pennsylvania Ave NW, Washington, DC");
  assert.equal(r.attribution, "© OpenStreetMap contributors");
  assert.equal(r.candidates.length, 1);
  assert.deepEqual({ cc: r.candidates[0].countryCode, cov: r.candidates[0].covered, p: r.candidates[0].precision, s: r.candidates[0].state, z: r.candidates[0].postcode },
    { cc: "us", cov: true, p: "house", s: "District of Columbia", z: "20500" });
  const rq = await requests();
  assert.equal(rq.length, 1);
  assert.equal(rq[0].headers["user-agent"], "CleanQuote-test/1.0");
  assert.deepEqual([rq[0].query.countrycodes, rq[0].query.layer, rq[0].query.addressdetails, rq[0].query.limit], [undefined, "address", "1", "5"]);
  d.clock.t += 5000;
  const again = await geocode(d, "1600  pennsylvania ave nw, washington, dc");
  assert.deepEqual(again, r);
  assert.equal((await requests()).length, 1);
});

test("non-US returned with covered:false; no results gives []", async () => {
  const d = mk(env());
  const r = await geocode(d, "10 Downing Street, London");
  assert.equal(r.candidates[0].covered, false);
  assert.equal(r.candidates[0].countryCode, "gb");
  d.clock.t += 2000;
  assert.deepEqual((await geocode(d, "zzzz nowhere")).candidates, []);
});

test("global throttle: second uncached call within 1s is 429, ok after", async () => {
  const d = mk(env());
  await geocode(d, "350 5th Ave, New York, NY");
  await assert.rejects(geocode(d, "10 Downing Street, London"), (e) => e.status === 429 && e.code === "RATE_LIMITED" && e.retryAfter >= 1);
  d.clock.t += 1001;
  await geocode(d, "10 Downing Street, London");
});

test("reverse maps and caches", async () => {
  await fetch(mock.url + "/__mock/reset", { method: "POST" });
  const d = mk(env());
  const r = await reverse(d, "38.8977", "-77.0366");
  assert.equal(r.candidate.covered, true);
  d.clock.t += 2000;
  await reverse(d, "38.8977", "-77.0366");
  assert.equal((await requests()).length, 1);
});

test("upstream failure -> 502; stale cache (>30d) refetched", async () => {
  const bad = mk({ GEOCODER_URL: "http://127.0.0.1:1" });
  await assert.rejects(geocode(bad, "1600 Pennsylvania Ave"), (e) => e.status === 502 && e.code === "UPSTREAM");
  const fe = mk(env(), { t: 1_000_000 });
  let calls = 0;
  fe.fetchImpl = async () => { calls++; return Response.json([]); };
  await geocode(fe, "some address here");
  fe.clock.t += 31 * 24 * 3600 * 1000;
  await geocode(fe, "some address here");
  assert.equal(calls, 2);
});

test("mapResult drops bad coords", () => assert.equal(mapResult({ lat: "x", lon: "1" }), null));

const have = ["http", "blobs", "ratelimit"].every((n) => existsSync(new URL(`../../shared/${n}.ts`, import.meta.url)));
test("handlers end-to-end (needs Juno/Kit shared modules)", { skip: !have && "shared/http|blobs|ratelimit.ts not present yet" }, async () => {
  process.env.CQ_BLOBS = "memory"; process.env.GEOCODER_URL = mock.url; process.env.GEOCODER_UA = "CleanQuote-test/1.0";
  const g = await import("../../netlify/functions/geocode.mts");
  const ctx = { ip: "203.0.113.7", params: {} };
  assert.equal((await g.default(new Request("http://x/api/geocode?q=ab"), ctx)).status, 400);
  const ok = await g.default(new Request("http://x/api/geocode?q=1600+Pennsylvania+Ave+NW"), ctx);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("cache-control"), "public, max-age=86400");
});

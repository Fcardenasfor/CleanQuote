// Cache-first lookup with an app-wide 1 req/s throttle (policy: max 1 rps, cache results).
// In production `store` is a Netlify Blobs store; here an in-memory fake with the same get/setJSON shape.
// Run: node throttle-cache.mjs
import { createHash } from "node:crypto";
export async function cachedGeocode(query, { store, fetchFn, now = Date.now, ttlMs = 30 * 864e5 }) {
  const key = "q:" + createHash("sha256").update(query.trim().toLowerCase()).digest("hex");
  const hit = await store.get(key, { type: "json" });
  if (hit && now() - hit.fetchedAt < ttlMs) return { source: "cache", data: hit.data };
  const last = (await store.get("nominatim:last", { type: "json" }))?.t ?? -Infinity;
  if (now() - last < 1000) return { source: "throttled", retryAfter: 1 };   // -> HTTP 429 + Retry-After: 1
  await store.setJSON("nominatim:last", { t: now() });
  const data = await fetchFn(query);
  await store.setJSON(key, { fetchedAt: now(), data });
  return { source: "upstream", data };
}
const mem = new Map();
const store = { get: async (k) => mem.get(k) ?? null, setJSON: async (k, v) => void mem.set(k, v) };
let t = 0, calls = 0; const now = () => t;
const fetchFn = async (q) => (calls++, [{ q }]);
const r1 = await cachedGeocode("1 Main St Springfield", { store, fetchFn, now });
const r2 = await cachedGeocode("1 main st springfield ", { store, fetchFn, now });   // same normalised query
t = 500; const r3 = await cachedGeocode("2 Other Rd Springfield", { store, fetchFn, now });
t = 1500; const r4 = await cachedGeocode("2 Other Rd Springfield", { store, fetchFn, now });
console.assert(r1.source === "upstream" && r2.source === "cache" && r3.source === "throttled" && r4.source === "upstream" && calls === 2);
console.log([r1, r2, r3, r4].map((r) => r.source).join(" → "), "| upstream calls:", calls);

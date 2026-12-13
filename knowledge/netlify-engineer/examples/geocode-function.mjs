// Shape of a CleanQuote Netlify Function (the real file is netlify/functions/geocode.mts).
// Run locally without Netlify: node geocode-function.mjs (fakes the Netlify global and the Blobs store).
export default async function handler(req, context) {
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  if (q.length < 5 || q.length > 200) {
    return Response.json({ error: { code: "BAD_QUERY", message: "Enter a full address." } }, { status: 400 });
  }
  const store = context.getStore("geocode-cache");                 // in production: getStore() from @netlify/blobs
  const cached = await store.get(q.toLowerCase(), { type: "json" });
  if (cached) return Response.json(cached, { headers: { "Cache-Control": "public, max-age=86400", "X-Cache": "HIT" } });
  const base = Netlify.env.get("GEOCODER_URL");                     // switchable provider (Nominatim policy)
  const data = { candidates: [], attribution: "© OpenStreetMap contributors", base };   // real code fetches `${base}/search?...`
  await store.setJSON(q.toLowerCase(), data);
  return Response.json(data, { headers: { "Cache-Control": "public, max-age=86400", "X-Cache": "MISS" } });
}
export const config = { path: "/api/geocode", method: "GET" };

// --- local self-check ---
if (import.meta.url === `file://${process.argv[1]}`) {
  globalThis.Netlify = { env: { get: (k) => ({ GEOCODER_URL: "https://nominatim.openstreetmap.org" })[k] } };
  const mem = new Map();
  const context = { getStore: () => ({ get: async (k) => mem.get(k) ?? null, setJSON: async (k, v) => void mem.set(k, v) }) };
  const bad = await handler(new Request("https://cq.example/api/geocode?q=ab"), context);
  const miss = await handler(new Request("https://cq.example/api/geocode?q=1+Main+St+Springfield"), context);
  const hit = await handler(new Request("https://cq.example/api/geocode?q=1+main+st+springfield"), context);
  console.assert(bad.status === 400 && miss.headers.get("X-Cache") === "MISS" && hit.headers.get("X-Cache") === "HIT");
  console.log("geocode-function OK:", bad.status, miss.headers.get("X-Cache"), hit.headers.get("X-Cache"), config);
}

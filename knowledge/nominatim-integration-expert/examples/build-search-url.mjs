// Build a policy-compliant Nominatim search request. Run: node build-search-url.mjs
// Source: https://nominatim.org/release-docs/latest/api/Search/
export function buildSearchUrl(base, query, { countrycodes, viewbox, limit = 5 } = {}) {
  const q = String(query ?? "").trim().replace(/\s+/g, " ");
  if (q.length < 5 || q.length > 200) throw new RangeError("query must be 5..200 chars");
  const u = new URL("/search", base);
  u.search = new URLSearchParams({
    q, format: "jsonv2", addressdetails: "1", layer: "address",
    limit: String(Math.min(limit, 40)), "accept-language": "en",
    ...(countrycodes ? { countrycodes } : {}),
    ...(viewbox ? { viewbox: viewbox.join(","), bounded: "1" } : {}),
  }).toString();
  return u;
}
export const nominatimHeaders = (ua) => ({ "User-Agent": ua, Accept: "application/json" });

const u = buildSearchUrl("https://nominatim.openstreetmap.org", "  135 Pilkington Avenue,  Birmingham ",
  { countrycodes: "gb", viewbox: [-2.1, 52.6, -1.7, 52.4] });
console.assert(u.searchParams.get("format") === "jsonv2" && u.searchParams.get("bounded") === "1");
console.log(u.toString());
try { buildSearchUrl("https://x.org", "ab"); } catch (e) { console.log("rejected short query:", e.message); }

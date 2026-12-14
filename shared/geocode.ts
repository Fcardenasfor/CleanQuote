// Nominatim proxy core (Atlas). Pure logic with injected dependencies so it is unit-testable
// without Netlify. Handlers: netlify/functions/geocode.mts and reverse.mts.
import { createHash } from "node:crypto";

export type Address = {
  label: string; lat: number; lon: number; countryCode: string; state: string | null;
  locality: string | null; postcode: string | null; precision: "house" | "street" | "area"; covered: boolean;
};
export const COVERED_COUNTRIES = ["us"];
export const ATTRIBUTION = "© OpenStreetMap contributors";
export const CACHE_TTL_MS = 30 * 24 * 3600 * 1000;
export const THROTTLE_MS = 1000;
export const UPSTREAM_TIMEOUT_MS = 8000;
export const DEFAULT_GEOCODER_URL = "https://nominatim.openstreetmap.org";
export const DEFAULT_UA = "CleanQuote/1.0 (+https://cleanquote.example)";

export class GeoError extends Error {
  status: number; code: "BAD_REQUEST" | "RATE_LIMITED" | "UPSTREAM"; retryAfter?: number;
  constructor(status: number, code: "BAD_REQUEST" | "RATE_LIMITED" | "UPSTREAM", message: string, retryAfter?: number) {
    super(message);
    this.status = status; this.code = code; this.retryAfter = retryAfter;
  }
}

type KV = { get(key: string, o?: { type: "json" }): Promise<any>; setJSON(key: string, v: unknown): Promise<void> };
export type Deps = {
  cache: KV; throttle: KV; fetchImpl?: typeof fetch; env?: Record<string, string | undefined>; now?: () => number;
};

export function normalizeQuery(raw: string | null): string {
  const q = (raw ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  if (q.length < 5 || q.length > 200) throw new GeoError(400, "BAD_REQUEST", "Enter a full address (5 to 200 characters).");
  return q;
}
export function parseCoord(raw: string | null, name: string, min: number, max: number): number {
  const s = (raw ?? "").trim();
  const n = Number(s);
  if (!s || !Number.isFinite(n) || n < min || n > max) throw new GeoError(400, "BAD_REQUEST", `${name} must be a number between ${min} and ${max}.`);
  return n;
}
export const queryKey = (q: string) => "q:" + createHash("sha256").update(q.toLowerCase()).digest("hex");
export const reverseKey = (lat: number, lon: number) => `r:${lat.toFixed(5)},${lon.toFixed(5)}`;
export const ipKey = (ip: string) => "geo:" + createHash("sha256").update(ip || "unknown").digest("hex").slice(0, 16);

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

export function mapResult(r: any): Address | null {
  const lat = Number(r?.lat), lon = Number(r?.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const a = r.address ?? {};
  const countryCode = String(a.country_code ?? "").toLowerCase();
  const type = String(r.addresstype ?? r.type ?? "");
  const precision: Address["precision"] = a.house_number || ["house", "building", "place"].includes(type) && a.road ? "house"
    : a.road || ["road", "street"].includes(type) ? "street" : "area";
  const state = str(a.state) ?? str(a["ISO3166-2-lvl4"]);
  return {
    label: str(r.display_name) ?? "Unknown address", lat, lon, countryCode, state,
    locality: str(a.city) ?? str(a.town) ?? str(a.village) ?? str(a.hamlet) ?? str(a.municipality) ?? str(a.county),
    postcode: str(a.postcode), precision, covered: COVERED_COUNTRIES.includes(countryCode),
  };
}

async function reserveSlot(d: Deps): Promise<void> {
  const now = (d.now ?? Date.now)();
  const last = await d.throttle.get("nominatim:last", { type: "json" });
  if (last && typeof last.t === "number" && now - last.t < THROTTLE_MS && now >= last.t) {
    throw new GeoError(429, "RATE_LIMITED", "Address lookup is busy. Try again in a moment.", Math.max(1, Math.ceil((THROTTLE_MS - (now - last.t)) / 1000)));
  }
  await d.throttle.setJSON("nominatim:last", { t: now });
}

async function upstream(d: Deps, path: string, params: Record<string, string>): Promise<any> {
  const env = d.env ?? process.env;
  const base = (env.GEOCODER_URL || DEFAULT_GEOCODER_URL).replace(/\/+$/, "");
  const url = new URL(base + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  await reserveSlot(d);
  try {
    const res = await (d.fetchImpl ?? fetch)(url, {
      headers: { "User-Agent": env.GEOCODER_UA || DEFAULT_UA, Accept: "application/json" },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error("status " + res.status);
    return await res.json();
  } catch {
    throw new GeoError(502, "UPSTREAM", "The address service is unavailable. Try again shortly.");
  }
}

async function cached<T>(d: Deps, key: string, load: () => Promise<T>): Promise<T> {
  const now = (d.now ?? Date.now)();
  const hit = await d.cache.get(key, { type: "json" }).catch(() => null);
  if (hit && typeof hit.fetchedAt === "number" && now - hit.fetchedAt < CACHE_TTL_MS) return hit.data as T;
  const data = await load();
  await d.cache.setJSON(key, { fetchedAt: now, data }).catch(() => {});
  return data;
}

export async function geocode(d: Deps, rawQ: string | null) {
  const q = normalizeQuery(rawQ);
  const candidates = await cached<Address[]>(d, queryKey(q), async () => {
    const rows = await upstream(d, "/search", { format: "jsonv2", addressdetails: "1", limit: "5", layer: "address", q });
    return (Array.isArray(rows) ? rows : []).map(mapResult).filter((x): x is Address => !!x).slice(0, 5);
  });
  return { candidates, attribution: ATTRIBUTION };
}

export async function reverse(d: Deps, rawLat: string | null, rawLon: string | null) {
  const lat = parseCoord(rawLat, "lat", -90, 90), lon = parseCoord(rawLon, "lon", -180, 180);
  const candidate = await cached<Address | null>(d, reverseKey(lat, lon), async () => {
    const row = await upstream(d, "/reverse", { format: "jsonv2", addressdetails: "1", layer: "address", lat: String(lat), lon: String(lon) });
    return row && !row.error ? mapResult(row) : null;
  });
  return { candidate, attribution: ATTRIBUTION };
}

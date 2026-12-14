import type { Context } from "@netlify/functions";
import { apiError, json } from "../../shared/http.ts";
import { store } from "../../shared/blobs.ts";
import { hit } from "../../shared/ratelimit.ts";
import { GeoError, geocode, ipKey, normalizeQuery } from "../../shared/geocode.ts";

export default async (req: Request, context: Context) => {
  try {
    normalizeQuery(new URL(req.url).searchParams.get("q")); // validate before touching limits/upstream
    const rl = await hit(ipKey((context as any).ip ?? ""), 30, 600);
    if (!rl.ok) return apiError(429, "RATE_LIMITED", "Too many address lookups. Try again later.", { "Retry-After": String(rl.retryAfter) });
    const body = await geocode({ cache: store("geocode-cache"), throttle: store("ratelimit") }, new URL(req.url).searchParams.get("q"));
    return json(200, body, { "Cache-Control": "public, max-age=86400" });
  } catch (e) {
    if (e instanceof GeoError) return apiError(e.status, e.code, e.message, e.retryAfter ? { "Retry-After": String(e.retryAfter) } : undefined);
    return apiError(502, "UPSTREAM", "The address service is unavailable. Try again shortly.");
  }
};
export const config = { path: "/api/geocode", method: "GET" };

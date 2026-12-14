import type { Context } from "@netlify/functions";
import { apiError, json } from "../../shared/http.ts";
import { store } from "../../shared/blobs.ts";
import { hit } from "../../shared/ratelimit.ts";
import { GeoError, ipKey, parseCoord, reverse } from "../../shared/geocode.ts";

export default async (req: Request, context: Context) => {
  try {
    const sp = new URL(req.url).searchParams;
    parseCoord(sp.get("lat"), "lat", -90, 90); parseCoord(sp.get("lon"), "lon", -180, 180);
    const rl = await hit(ipKey((context as any).ip ?? ""), 30, 600);
    if (!rl.ok) return apiError(429, "RATE_LIMITED", "Too many address lookups. Try again later.", { "Retry-After": String(rl.retryAfter) });
    const body = await reverse({ cache: store("geocode-cache"), throttle: store("ratelimit") }, sp.get("lat"), sp.get("lon"));
    return json(200, body, { "Cache-Control": "public, max-age=86400" });
  } catch (e) {
    if (e instanceof GeoError) return apiError(e.status, e.code, e.message, e.retryAfter ? { "Retry-After": String(e.retryAfter) } : undefined);
    return apiError(502, "UPSTREAM", "The address service is unavailable. Try again shortly.");
  }
};
export const config = { path: "/api/reverse", method: "GET" };

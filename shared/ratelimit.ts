// Fixed-window counters in the `ratelimit` Blobs store (Kit; contract §3/§5). Approximate by design.
import { store } from "./blobs.ts";

export async function hit(key: string, limit: number, windowSec: number): Promise<{ ok: boolean; count: number; retryAfter: number }> {
  const now = Date.now();
  const windowMs = windowSec * 1000;
  const bucket = Math.floor(now / windowMs);
  const retryAfter = Math.max(1, Math.ceil(((bucket + 1) * windowMs - now) / 1000));
  const s = store("ratelimit");
  const k = `${key}:${bucket}`;
  const cur = (await s.get(k, { type: "json" })) as { count?: number } | null;
  const prev = typeof cur?.count === "number" ? cur.count : 0;
  if (prev >= limit) return { ok: false, count: prev, retryAfter };
  const count = prev + 1;
  await s.setJSON(k, { count });
  return { ok: true, count, retryAfter };
}

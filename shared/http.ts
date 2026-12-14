export type ErrorCode =
  | "BAD_REQUEST" | "UNAUTHORIZED" | "FORBIDDEN" | "NOT_FOUND" | "METHOD_NOT_ALLOWED"
  | "PAYLOAD_TOO_LARGE" | "RATE_LIMITED" | "NOT_PENDING" | "STALE" | "PATH_NOT_ALLOWED"
  | "UPSTREAM" | "NOT_CONFIGURED" | "AUTH_UNAVAILABLE" | "INTERNAL";

export function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  // Caller headers override defaults case-insensitively (e.g. "Cache-Control" replaces "cache-control").
  const h = new Headers({ "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  for (const [k, v] of Object.entries(headers)) h.set(k, v);
  return new Response(JSON.stringify(body), { status, headers: h });
}

export function apiError(status: number, code: ErrorCode, message: string, headers: Record<string, string> = {}): Response {
  return json(status, { error: { code, message } }, headers);
}

/** POST guard: Origin must equal the request origin or be listed in ALLOWED_ORIGINS. */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  let own: string;
  try { own = new URL(req.url).origin; } catch { return false; }
  if (origin === own) return true;
  const extra = (process.env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  return extra.includes(origin);
}

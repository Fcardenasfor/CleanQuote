// Browser client for /api/geocode and /api/reverse. Call only on explicit submit (no autocomplete, D2).
export class GeocodeError extends Error {
  constructor(code, message, retryAfter) {
    super(message);
    this.name = "GeocodeError";
    this.code = code;
    if (retryAfter != null) this.retryAfter = retryAfter;
  }
}

async function call(path, params, retried = false) {
  let res;
  try {
    res = await fetch(`${path}?${new URLSearchParams(params)}`, { headers: { Accept: "application/json" } });
  } catch {
    throw new GeocodeError("NETWORK", "Could not reach the address service. Check your connection.");
  }
  if (res.ok) return res.json();
  let err = {};
  try { err = (await res.json()).error ?? {}; } catch { /* non-JSON */ }
  const ra = Number(res.headers.get("Retry-After"));
  const retryAfter = Number.isFinite(ra) && ra > 0 ? ra : undefined;
  if (res.status === 429 && !retried) {
    await new Promise((r) => setTimeout(r, Math.min(retryAfter ?? 1, 30) * 1000));
    return call(path, params, true);
  }
  throw new GeocodeError(err.code || "UPSTREAM", err.message || "Address lookup failed.", retryAfter);
}

export async function searchAddress(q) {
  const d = await call("/api/geocode", { q: String(q ?? "").trim() });
  return { candidates: d.candidates ?? [], attribution: d.attribution };
}
export async function reverseLookup(lat, lon) {
  const d = await call("/api/reverse", { lat: String(lat), lon: String(lon) });
  return { candidate: d.candidate ?? null, attribution: d.attribution };
}

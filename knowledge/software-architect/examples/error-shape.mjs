// Shared error helper used by every function. Run: node error-shape.mjs
export function apiError(status, code, message, headers = {}) {
  return new Response(JSON.stringify({ error: { code, message } }), {
    status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers },
  });
}
// self-check
const r = apiError(429, "RATE_LIMITED", "Try again in a second.", { "Retry-After": "1" });
const body = await r.json();
console.assert(r.status === 429 && r.headers.get("Retry-After") === "1" && body.error.code === "RATE_LIMITED");
console.log("error-shape OK", r.status, body);

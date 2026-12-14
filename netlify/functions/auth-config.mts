// Public Supabase config for the browser (project URL + publishable key only; both public by design).
// Fallback for when public/js/config.js was built without SUPABASE_* (e.g. env vars added after the last build).
type Context = { ip?: string; params?: Record<string, string> };
import { apiError, json } from "../../shared/http.ts";

export default async (req: Request, _context: Context): Promise<Response> => {
  if (req.method !== "GET") return apiError(405, "METHOD_NOT_ALLOWED", "Use GET.", { Allow: "GET" });
  const url = (process.env.SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
  const key = (process.env.SUPABASE_PUBLISHABLE_KEY ?? "").trim();
  // Never hand out a secret / service_role key, even if one was pasted into the wrong variable.
  if (!url || !key || /sb_secret_|service_role/i.test(key)) {
    return apiError(503, "NOT_CONFIGURED", "Sign-in is not configured.");
  }
  return json(200, { url, publishableKey: key }, { "Cache-Control": "public, max-age=300" });
};

export const config = { path: "/api/auth-config", method: "GET" };

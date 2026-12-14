type Context = { ip?: string; params?: Record<string, string> };
import { requireSuperAdmin } from "../../shared/supabase-guard.ts";
import { apiError, json } from "../../shared/http.ts";

export default async (req: Request, _context: Context): Promise<Response> => {
  const g = await requireSuperAdmin(req);
  if (!g.ok) return g.response;
  if (req.method !== "GET") return apiError(405, "METHOD_NOT_ALLOWED", "Use GET.", { Allow: "GET" });
  return json(200, { userId: g.userId, email: g.email, role: g.role });
};

export const config = { path: "/api/me", method: ["GET", "POST", "PUT", "PATCH", "DELETE"] };

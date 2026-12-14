// GET /api/agents (Kit): super_admin only; public agent metadata (no system prompts or knowledge text).
import type { Context } from "@netlify/functions";
import { requireSuperAdmin } from "../../shared/supabase-guard.ts";
import { json, apiError } from "../../shared/http.ts";
import { listAgents } from "../../shared/agents.ts";

export default async (req: Request, _context: Context) => {
  const auth = await requireSuperAdmin(req);
  if (!auth.ok) return auth.response;
  if (req.method !== "GET") return apiError(405, "METHOD_NOT_ALLOWED", "Use GET.");
  return json(200, { agents: listAgents() });
};

export const config = { path: "/api/agents", method: "GET" };

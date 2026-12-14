// GET /api/proposals, GET /api/proposals/:id, POST /api/proposals/:id/reject (Kit). super_admin only.
import type { Context } from "@netlify/functions";
import { requireSuperAdmin } from "../../shared/supabase-guard.ts";
import { json, apiError, sameOrigin } from "../../shared/http.ts";
import { listProposals, loadProposal, saveProposal, present } from "../../shared/proposals.ts";

export default async (req: Request, context: Context) => {
  const auth = await requireSuperAdmin(req);
  if (!auth.ok) return auth.response;
  const url = new URL(req.url);
  const id = context.params?.id;
  const isReject = url.pathname.replace(/\/+$/, "").endsWith("/reject");

  if (!id) {
    if (req.method !== "GET") return apiError(405, "METHOD_NOT_ALLOWED", "Use GET.");
    const s = url.searchParams.get("status") ?? "pending";
    if (s !== "pending" && s !== "all") return apiError(400, "BAD_REQUEST", "status must be pending or all.");
    return json(200, { proposals: await listProposals(s) });
  }

  if (!isReject) {
    if (req.method !== "GET") return apiError(405, "METHOD_NOT_ALLOWED", "Use GET.");
    const p = await loadProposal(id);
    if (!p) return apiError(404, "NOT_FOUND", "Proposal not found.");
    return json(200, { proposal: present(p) });
  }

  if (req.method !== "POST") return apiError(405, "METHOD_NOT_ALLOWED", "Use POST.");
  if (!sameOrigin(req)) return apiError(403, "FORBIDDEN", "Cross-origin requests are not allowed.");
  const p = await loadProposal(id);
  if (!p) return apiError(404, "NOT_FOUND", "Proposal not found.");
  if (present(p).status !== "pending") return apiError(409, "NOT_PENDING", "This proposal is no longer pending.");
  const updated = { ...p, status: "rejected" as const, decidedAt: new Date().toISOString(), decidedBy: auth.email ?? auth.userId };
  await saveProposal(updated);
  return json(200, { proposal: present(updated) });
};

export const config = { path: ["/api/proposals", "/api/proposals/:id", "/api/proposals/:id/reject"], method: ["GET", "POST"] };

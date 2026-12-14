// POST /api/proposals/:id/approve (Kit): the only effectful action. super_admin + same origin + human click.
// Commits the proposal to main with the Git Data API (never force); baseSha conflict check before and after.
import type { Context } from "@netlify/functions";
import { requireSuperAdmin } from "../../shared/supabase-guard.ts";
import { json, apiError, sameOrigin } from "../../shared/http.ts";
import { hit } from "../../shared/ratelimit.ts";
import { validateFiles } from "../../shared/allowlist.ts";
import { githubConfig, getFileSha, getHead, commitFiles, GitHubError, type GitHubConfig } from "../../shared/github.ts";
import { loadProposal, saveProposal, present, type Proposal, type StoredProposal as Stored } from "../../shared/proposals.ts";

async function filesMatchBase(cfg: GitHubConfig, p: Proposal): Promise<boolean> {
  for (const f of p.files) {
    const sha = await getFileSha(cfg, f.path); // null when the file does not exist on the branch
    if (sha !== f.baseSha) return false;
  }
  return true;
}

export default async (req: Request, context: Context) => {
  const auth = await requireSuperAdmin(req);
  if (!auth.ok) return auth.response;
  if (req.method !== "POST") return apiError(405, "METHOD_NOT_ALLOWED", "Use POST.");
  if (!sameOrigin(req)) return apiError(403, "FORBIDDEN", "Cross-origin requests are not allowed.");
  const cfg = githubConfig();
  if (!cfg) return apiError(503, "NOT_CONFIGURED", "GitHub is not configured on this site.");
  const rl = await hit("approve:" + auth.userId, 10, 3600);
  if (!rl.ok) return apiError(429, "RATE_LIMITED", "Too many approvals; try again later.", { "Retry-After": String(rl.retryAfter) });

  // 1. load + lock
  const id = context.params?.id;
  const loaded = await loadProposal(id);
  if (!loaded) return apiError(404, "NOT_FOUND", "Proposal not found.");
  if (present(loaded).status !== "pending") return apiError(409, "NOT_PENDING", "This proposal is no longer pending.");
  const lock = crypto.randomUUID();
  let p: Stored = { ...loaded, status: "approving", lock, lockedAt: new Date().toISOString() };
  await saveProposal(p);
  const check = await loadProposal(id); // strong consistency: a concurrent Approve overwrote our lock → back off
  if (!check || check.lock !== lock) return apiError(409, "NOT_PENDING", "This proposal is already being approved.");

  // Success always records. Any other outcome records only while we still hold the lock, so a racing
  // Approve that lost (e.g. STALE because the winner already committed) can't overwrite "approved".
  const finish = async (patch: Partial<Proposal>) => {
    if (patch.status !== "approved") {
      const cur = await loadProposal(id);
      if (cur && cur.lock !== lock) return present(cur);
    }
    const { lock: _l, lockedAt: _t, ...rest } = p;
    p = { ...rest, ...patch };
    await saveProposal(p);
    return present(p);
  };

  // 2. re-validate every file against the allow-list and content rules
  const errors = validateFiles(p.files.map((f) => ({ path: f.path, content: f.content })));
  if (errors.length) {
    await finish({ status: "pending" });
    return apiError(422, "PATH_NOT_ALLOWED", `This proposal can't be committed: ${errors.join("; ").slice(0, 500)}`);
  }

  const decidedBy = auth.email ?? auth.userId;
  const message = `${p.summary}\n\nProposed-by: ${p.agent} via CleanQuote Agent Console\nApproved-by: ${decidedBy}`;
  const stale = async () => {
    const proposal = await finish({ status: "stale", decidedAt: new Date().toISOString(), decidedBy, error: "main changed since this proposal was made; ask the agent to redo it." });
    return json(409, { error: { code: "STALE", message: "These files changed on main since the proposal was made. Ask the agent to redo it." }, proposal });
  };

  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      // 3. baseSha check (fresh each attempt)
      if (!(await filesMatchBase(cfg, p))) return await stale();
      // 4. Git Data API commit on the current head
      const head = await getHead(cfg);
      try {
        const c = await commitFiles(cfg, head, message, p.files.map((f) => ({ path: f.path, content: f.content })));
        // 5. success
        const proposal = await finish({ status: "approved", decidedAt: new Date().toISOString(), decidedBy, commitSha: c.sha, commitUrl: c.url, error: null });
        return json(200, { proposal });
      } catch (e) {
        if (e instanceof GitHubError && (e.status === 409 || e.status === 422) && /PATCH/.test(e.message)) continue; // main moved: retry once
        throw e;
      }
    }
    return await stale();
  } catch {
    await finish({ status: "failed", decidedAt: new Date().toISOString(), decidedBy, error: "GitHub rejected the commit." });
    return apiError(502, "UPSTREAM", "GitHub didn't accept the commit. Nothing was changed; check the token and try again later.");
  }
};

export const config = { path: "/api/proposals/:id/approve", method: "POST" };

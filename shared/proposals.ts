// Proposal records in the `proposals` Blobs store (Kit). Shared by agent-chat, proposals, proposal-approve.
import { store } from "./blobs.ts";

export type ProposalStatus = "pending" | "approving" | "approved" | "rejected" | "stale" | "failed" | "expired";
export type ProposalFile = { path: string; content: string; oldContent: string | null; baseSha: string | null };
export type Proposal = {
  id: string; agent: string; summary: string; status: ProposalStatus; createdAt: string; createdBy: string;
  baseCommit: string | null; files: ProposalFile[]; decidedAt: string | null; decidedBy: string | null;
  commitSha: string | null; commitUrl: string | null; error: string | null; warnings: string[];
};
export type ProposalSummary = Omit<Proposal, "files"> & { files: { path: string; isNew: boolean }[] };

export const PROPOSAL_TTL_MS = 7 * 24 * 3600 * 1000;
/** An "approving" lock older than this is treated as abandoned (function crashed/timed out) and reads as pending. */
export const APPROVE_LOCK_MS = 2 * 60 * 1000;
export type StoredProposal = Proposal & { lock?: string; lockedAt?: string };
const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const proposals = () => store("proposals");

/** Pending proposals older than 7 days read as `expired` (computed, not stored). Internal fields stripped. */
export function present(p: StoredProposal): Proposal {
  const { lock: _lock, lockedAt, ...rest } = p;
  if (rest.status === "approving" && !(Date.now() - Date.parse(lockedAt ?? rest.createdAt) <= APPROVE_LOCK_MS)) rest.status = "pending";
  if (rest.status === "pending" && Date.now() - Date.parse(rest.createdAt) > PROPOSAL_TTL_MS) return { ...rest, status: "expired" };
  return rest;
}

export function summarize(p: Proposal): ProposalSummary {
  return { ...p, files: p.files.map((f) => ({ path: f.path, isNew: f.oldContent === null })) };
}

export async function loadProposal(id: unknown): Promise<StoredProposal | null> {
  if (typeof id !== "string" || !ID_RE.test(id)) return null;
  return ((await proposals().get(id, { type: "json" })) as StoredProposal | null) ?? null;
}

export async function saveProposal(p: StoredProposal): Promise<void> {
  await proposals().setJSON(p.id, p);
}

export async function listProposals(status: "pending" | "all"): Promise<ProposalSummary[]> {
  const { blobs } = await proposals().list();
  const all: Proposal[] = [];
  for (const b of blobs) {
    if (!ID_RE.test(b.key)) continue;
    const p = (await proposals().get(b.key, { type: "json" })) as Proposal | null;
    if (p) all.push(present(p));
  }
  return all
    .filter((p) => status === "all" || p.status === "pending")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 50)
    .map(summarize);
}

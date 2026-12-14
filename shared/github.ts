// Minimal GitHub REST client (Kit): contents read + Git Data API commit. Plain fetch, no SDK.
// Env is read per call (never at module top level) so tests can set it.

export class GitHubError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

export type GitHubConfig = { api: string; owner: string; repo: string; branch: string; token: string };

export function githubConfig(): GitHubConfig | null {
  const token = process.env.GITHUB_TOKEN || "";
  const [owner, repo] = (process.env.GITHUB_REPO || "Fcardenasfor/SunshineQuotes").split("/");
  if (!token || !owner || !repo) return null;
  return {
    api: ((!(globalThis as any).Netlify && process.env.GITHUB_API_URL) || "https://api.github.com").replace(/\/+$/, ""),
    owner, repo, branch: process.env.GITHUB_BRANCH || "main", token,
  };
}

export async function gh(cfg: GitHubConfig, method: string, path: string, body?: unknown): Promise<any> {
  let res: Response;
  try {
    res = await fetch(`${cfg.api}/repos/${cfg.owner}/${cfg.repo}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2026-03-10",
        "User-Agent": "CleanQuote-AgentConsole",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new GitHubError(0, `GitHub ${method} ${path}: network error or timeout`);
  }
  const text = await res.text();
  if (!res.ok) throw new GitHubError(res.status, `GitHub ${res.status} ${method} ${path}`);
  return text ? JSON.parse(text) : null;
}

const encPath = (p: string) => p.split("/").map(encodeURIComponent).join("/");

/** Current file at `ref` (default branch) or null when it does not exist. */
export async function getFile(cfg: GitHubConfig, path: string, ref = cfg.branch): Promise<{ content: string; sha: string } | null> {
  try {
    const j = await gh(cfg, "GET", `/contents/${encPath(path)}?ref=${encodeURIComponent(ref)}`);
    if (!j || Array.isArray(j) || j.type !== "file") throw new GitHubError(422, `not a file: ${path}`);
    const content = j.encoding === "base64" ? new TextDecoder().decode(Uint8Array.from(atob(String(j.content).replace(/\s/g, "")), (c) => c.charCodeAt(0))) : String(j.content ?? "");
    return { content, sha: String(j.sha) };
  } catch (e) {
    if (e instanceof GitHubError && e.status === 404) return null;
    throw e;
  }
}

/** Blob sha only (for baseSha checks). */
export async function getFileSha(cfg: GitHubConfig, path: string): Promise<string | null> {
  return (await getFile(cfg, path))?.sha ?? null;
}

export async function getHead(cfg: GitHubConfig): Promise<string> {
  const j = await gh(cfg, "GET", `/git/ref/heads/${encPath(cfg.branch)}`);
  return String(j.object.sha);
}

/** One atomic commit on top of `head` via the Git Data API; PATCH never forces. */
export async function commitFiles(cfg: GitHubConfig, head: string, message: string, files: { path: string; content: string }[]): Promise<{ sha: string; url: string }> {
  const baseTree = (await gh(cfg, "GET", `/git/commits/${head}`)).tree.sha;
  const tree = [];
  for (const f of files) {
    const blob = await gh(cfg, "POST", "/git/blobs", { content: f.content, encoding: "utf-8" });
    tree.push({ path: f.path, mode: "100644", type: "blob", sha: blob.sha });
  }
  const newTree = await gh(cfg, "POST", "/git/trees", { base_tree: baseTree, tree });
  const commit = await gh(cfg, "POST", "/git/commits", { message, tree: newTree.sha, parents: [head] });
  await gh(cfg, "PATCH", `/git/refs/heads/${encPath(cfg.branch)}`, { sha: commit.sha, force: false });
  const url = `https://github.com/${cfg.owner}/${cfg.repo}/commit/${commit.sha}`;
  return { sha: String(commit.sha), url };
}

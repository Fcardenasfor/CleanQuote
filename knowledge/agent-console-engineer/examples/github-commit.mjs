// Commit an approved proposal to main: one file via the Contents API, several files via the Git Data API.
// Run against a mocked fetch: node github-commit.mjs
const API = "https://api.github.com";

export function gh(token, fetchFn = fetch) {
  return async (method, path, body) => {
    const res = await fetchFn(API + path, {
      method,
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2026-03-10", "User-Agent": "CleanQuote-AgentConsole",
        ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(10_000),
    });
    const json = res.status === 204 ? null : await res.json();
    if (!res.ok) throw Object.assign(new Error(`GitHub ${res.status} ${method} ${path}`), { status: res.status });
    return json;
  };
}

export async function commitProposal(call, { owner, repo, branch = "main" }, { summary, agent, files, baseShas }) {
  const message = `${summary}\n\nProposed-by: ${agent} via CleanQuote Agent Console`;
  const r = `/repos/${owner}/${repo}`;
  try {
    if (files.length === 1) {
      const [f] = files;
      const out = await call("PUT", `${r}/contents/${f.path}`, {
        message, branch, content: Buffer.from(f.content, "utf8").toString("base64"),
        ...(baseShas[f.path] ? { sha: baseShas[f.path] } : {}) });
      return { status: "committed", commit: out.commit.sha };
    }
    const head = (await call("GET", `${r}/git/ref/heads/${branch}`)).object.sha;
    const baseTree = (await call("GET", `${r}/git/commits/${head}`)).tree.sha;
    const tree = [];
    for (const f of files) {
      const blob = await call("POST", `${r}/git/blobs`, { content: f.content, encoding: "utf-8" });
      tree.push({ path: f.path, mode: "100644", type: "blob", sha: blob.sha });
    }
    const newTree = await call("POST", `${r}/git/trees`, { base_tree: baseTree, tree });
    const commit = await call("POST", `${r}/git/commits`, { message, tree: newTree.sha, parents: [head] });
    await call("PATCH", `${r}/git/refs/heads/${branch}`, { sha: commit.sha, force: false });
    return { status: "committed", commit: commit.sha };
  } catch (e) {
    if (e.status === 409 || e.status === 422) return { status: "stale" };   // main or the file changed: ask the agent to redo
    throw e;
  }
}

// --- self-check with a mocked GitHub ---
const log = [];
const mockFetch = async (url, init) => {
  const path = url.replace(API, ""); log.push(`${init.method} ${path}`);
  const body = init.body ? JSON.parse(init.body) : null;
  console.assert(init.headers.Authorization === "Bearer test-token" && init.headers["X-GitHub-Api-Version"]);
  const ok = (j, s = 200) => new Response(JSON.stringify(j), { status: s });
  if (init.method === "PUT") return body.sha === "old" ? ok({ commit: { sha: "c1" } }) : ok({ message: "sha mismatch" }, 409);
  if (path.endsWith("/git/ref/heads/main")) return ok({ object: { sha: "head0" } });
  if (path.includes("/git/commits/head0")) return ok({ tree: { sha: "tree0" } });
  if (path.endsWith("/git/blobs")) return ok({ sha: "b" + log.length }, 201);
  if (path.endsWith("/git/trees")) return ok({ sha: "tree1" }, 201);
  if (path.endsWith("/git/commits")) return ok({ sha: "c2" }, 201);
  if (init.method === "PATCH") return ok({ object: { sha: body.sha } });
};
const call = gh("test-token", mockFetch);
const repo = { owner: "acme", repo: "cleanquote" };
const one = await commitProposal(call, repo, { summary: "Tweak copy", agent: "ux-designer-apple-hig", files: [{ path: "public/js/strings.js", content: "export {}" }], baseShas: { "public/js/strings.js": "old" } });
const stale = await commitProposal(call, repo, { summary: "Tweak copy", agent: "x", files: [{ path: "public/a.js", content: "" }], baseShas: { "public/a.js": "outdated" } });
const many = await commitProposal(call, repo, { summary: "Add pets add-on", agent: "pricing-domain-expert", files: [{ path: "public/data/rates.json", content: "{}" }, { path: "tests/rates.test.mjs", content: "" }], baseShas: {} });
console.assert(one.commit === "c1" && stale.status === "stale" && many.commit === "c2");
console.log("github-commit OK:", one, stale, many, "\ncalls:", log.join(" | "));

// GitHub REST mock (Kit): contents GET + Git Data API (refs/commits/blobs/trees) for one repo, in memory.
// Seeded from the working tree for allow-listed paths. PATCH refs enforces fast-forward (422 otherwise).
// POST /__mock/files {path, content} simulates a concurrent commit on main. Tests/e2e only.
import http from "node:http";
import { createHash, randomBytes } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join, relative, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { canAccess } from "../../shared/allowlist.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SKIP = new Set(["node_modules", "generated", "test-results", "playwright-report"]);

async function walk(dir, out = []) {
  let entries;
  try { entries = await readdir(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    if (e.name.startsWith(".") || SKIP.has(e.name)) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) await walk(p, out);
    else if (e.isFile()) out.push(p);
  }
  return out;
}

export async function seedFromWorkingTree(root = ROOT) {
  const files = new Map();
  const candidates = [...(await walk(join(root, "public"))), ...(await walk(join(root, "docs"))), ...(await walk(join(root, "knowledge"))),
    ...(await walk(join(root, "tests"))), join(root, "shared", "geocode.ts"), join(root, "README.md")];
  for (const abs of candidates) {
    const rel = relative(root, abs).split("\\").join("/");
    if (!canAccess(rel).ok) continue;
    try { files.set(rel, await readFile(abs, "utf8")); } catch { /* missing optional file */ }
  }
  return files;
}

const blobSha = (content) => {
  const buf = Buffer.from(content, "utf8");
  return createHash("sha1").update(`blob ${buf.length}\0`).update(buf).digest("hex");
};
const fakeSha = () => randomBytes(20).toString("hex");

export async function start(port = 0, { seed } = {}) {
  const requests = [];
  let blobs, trees, commits, head;
  const init = async () => {
    blobs = new Map(); trees = new Map(); commits = new Map();
    const files = seed ? new Map(Object.entries(seed)) : await seedFromWorkingTree();
    const tree = new Map();
    for (const [p, c] of files) { const s = blobSha(c); blobs.set(s, c); tree.set(p, s); }
    const treeSha = fakeSha(); trees.set(treeSha, tree);
    head = fakeSha(); commits.set(head, { tree: treeSha, parents: [], message: "initial" });
  };
  await init();
  const treeAt = (ref) => {
    const sha = ref === "main" || !ref ? head : ref;
    const c = commits.get(sha);
    return c ? trees.get(c.tree) : null;
  };
  const commitOnMain = (changes, message) => {
    const tree = new Map(trees.get(commits.get(head).tree));
    for (const [p, c] of changes) { const s = blobSha(c); blobs.set(s, c); tree.set(p, s); }
    const t = fakeSha(); trees.set(t, tree);
    const sha = fakeSha(); commits.set(sha, { tree: t, parents: [head], message });
    head = sha;
    return sha;
  };

  const server = http.createServer(async (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,OPTIONS");
    if (req.method === "OPTIONS") return res.writeHead(204).end();
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString("utf8");
    let body = null;
    try { body = raw ? JSON.parse(raw) : null; } catch { body = null; }
    const url = new URL(req.url, "http://x");
    const send = (status, obj) => res.writeHead(status, { "content-type": "application/json" }).end(obj === undefined ? "" : JSON.stringify(obj));

    if (url.pathname === "/__mock/requests") return send(200, requests);
    if (url.pathname === "/__mock/reset" && req.method === "POST") { requests.length = 0; await init(); return send(200, { head }); }
    if (url.pathname === "/__mock/files" && req.method === "POST") {
      if (typeof body?.path !== "string" || typeof body?.content !== "string") return send(400, { message: "path and content required" });
      return send(201, { head: commitOnMain([[body.path, body.content]], `mock: concurrent change to ${body.path}`) });
    }
    if (url.pathname === "/__mock/state") {
      const tree = treeAt("main");
      const p = url.searchParams.get("path");
      return send(200, { head, message: commits.get(head).message, parents: commits.get(head).parents, file: p ? (tree.has(p) ? blobs.get(tree.get(p)) : null) : undefined });
    }

    requests.push({ method: req.method, path: url.pathname + url.search, headers: {
      authorization: req.headers.authorization ? "(set)" : null, accept: req.headers.accept ?? null,
      "x-github-api-version": req.headers["x-github-api-version"] ?? null, "user-agent": req.headers["user-agent"] ?? null }, body });
    if (!/^Bearer \S+/.test(req.headers.authorization ?? "")) return send(401, { message: "Requires authentication" });
    const m = /^\/repos\/([^/]+)\/([^/]+)\/(.+)$/.exec(url.pathname);
    if (!m) return send(404, { message: "Not Found" });
    const rest = m[3];

    if (req.method === "GET" && rest.startsWith("contents/")) {
      const path = decodeURIComponent(rest.slice("contents/".length));
      const tree = treeAt(url.searchParams.get("ref") ?? "main");
      if (!tree || !tree.has(path)) return send(404, { message: "Not Found" });
      const sha = tree.get(path);
      const content = blobs.get(sha);
      const b64 = Buffer.from(content, "utf8").toString("base64").replace(/.{60}/g, "$&\n");
      return send(200, { type: "file", encoding: "base64", size: Buffer.byteLength(content), name: path.split("/").pop(), path, sha, content: b64 });
    }
    if (req.method === "GET" && rest === "git/ref/heads/main") return send(200, { ref: "refs/heads/main", object: { sha: head, type: "commit" } });
    if (req.method === "GET" && rest.startsWith("git/commits/")) {
      const sha = rest.slice("git/commits/".length);
      const c = commits.get(sha);
      if (!c) return send(404, { message: "Not Found" });
      return send(200, { sha, tree: { sha: c.tree }, parents: c.parents.map((s) => ({ sha: s })), message: c.message });
    }
    if (req.method === "POST" && rest === "git/blobs") {
      if (typeof body?.content !== "string" || body.encoding !== "utf-8") return send(422, { message: "Invalid request" });
      const s = blobSha(body.content); blobs.set(s, body.content);
      return send(201, { sha: s });
    }
    if (req.method === "POST" && rest === "git/trees") {
      const base = [...commits.values()].find((c) => c.tree === body?.base_tree);
      if (!base || !Array.isArray(body.tree)) return send(422, { message: "Invalid tree" });
      const tree = new Map(trees.get(body.base_tree));
      for (const e of body.tree) {
        if (e.mode !== "100644" || e.type !== "blob" || !blobs.has(e.sha)) return send(422, { message: "Invalid tree entry" });
        tree.set(e.path, e.sha);
      }
      const t = fakeSha(); trees.set(t, tree);
      return send(201, { sha: t });
    }
    if (req.method === "POST" && rest === "git/commits") {
      if (!trees.has(body?.tree) || !Array.isArray(body.parents) || !body.parents.every((p) => commits.has(p))) return send(422, { message: "Invalid commit" });
      const sha = fakeSha();
      commits.set(sha, { tree: body.tree, parents: body.parents, message: body.message });
      return send(201, { sha, html_url: `https://github.com/${m[1]}/${m[2]}/commit/${sha}` });
    }
    if (req.method === "PATCH" && rest === "git/refs/heads/main") {
      const c = commits.get(body?.sha);
      if (!c) return send(422, { message: "Object does not exist" });
      if (body.force) return send(422, { message: "force not allowed by mock" });
      if (c.parents[0] !== head) return send(422, { message: "Update is not a fast forward" });
      head = body.sha;
      return send(200, { ref: "refs/heads/main", object: { sha: head, type: "commit" } });
    }
    return send(404, { message: "Not Found" });
  });
  await new Promise((r) => server.listen(port, "127.0.0.1", r));
  const url = `http://127.0.0.1:${server.address().port}`;
  return {
    url, requests,
    get head() { return head; },
    fileAt: (path) => { const t = treeAt("main"); return t.has(path) ? blobs.get(t.get(path)) : null; },
    commitOnMain: (path, content) => commitOnMain([[path, content]], `concurrent change to ${path}`),
    close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); }),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const m = await start(Number(process.env.PORT) || 9104);
  console.log(`github-mock on ${m.url}`);
}

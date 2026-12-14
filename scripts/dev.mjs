// Zero-framework local server mimicking Netlify: static public/, [[headers]] from netlify.toml,
// and Functions routed by their exported config.path. Node >=22.18 strips TS types natively.
import http from "node:http";
import { readFileSync, readdirSync, existsSync, statSync, createReadStream } from "node:fs";
import { dirname, join, extname, normalize, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Readable } from "node:stream";
import { parse } from "smol-toml";

if (process.env.NETLIFY || process.env.CONTEXT === "production") { console.error("[dev] refusing to run on Netlify"); process.exit(1); }
process.env.CQ_BLOBS ??= "memory";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pub = join(root, "public");
const port = Number(process.env.PORT || 8888);

const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json",
  ".txt": "text/plain; charset=utf-8", ".woff2": "font/woff2",
};

// ---- headers from netlify.toml
const toml = parse(readFileSync(join(root, "netlify.toml"), "utf8"));
const globRe = (g) => new RegExp("^" + g.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$");
const headerRules = (toml.headers || []).map((h) => ({ re: globRe(h.for), values: h.values || {} }));
function applyHeaders(pathname, res) {
  for (const { re, values } of headerRules) {
    if (!re.test(pathname)) continue;
    for (const [k, v0] of Object.entries(values)) {
      let v = String(v0);
      if (k.toLowerCase() === "content-security-policy" && process.env.CSP_EXTRA_CONNECT) {
        v = v.replace(/connect-src ([^;]*)/, (_, s) => `connect-src ${s} ${process.env.CSP_EXTRA_CONNECT.trim()}`);
      }
      res.setHeader(k, v);
    }
  }
}

// ---- function routes
const fnDir = join(root, toml.functions?.directory || "netlify/functions");
const routes = [];
async function loadRoutes() {
  if (!existsSync(fnDir)) return;
  for (const f of readdirSync(fnDir).filter((n) => /\.(mts|ts|mjs|js)$/.test(n))) {
    const mod = await import(pathToFileURL(join(fnDir, f)).href);
    const paths = [].concat(mod.config?.path ?? []);
    const methods = mod.config?.method ? [].concat(mod.config.method).map((m) => m.toUpperCase()) : null;
    for (const p of paths) {
      const names = [];
      const src = p.split("/").map((seg) => {
        if (seg === "*") return ".*";
        if (seg.startsWith(":")) { names.push(seg.slice(1)); return "([^/]+)"; }
        return seg.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
      }).join("/");
      routes.push({ re: new RegExp("^" + src + "/?$"), names, methods, handler: mod.default, file: f });
    }
  }
}

async function runFunction(route, m, req, res, url) {
  let params;
  try { params = Object.fromEntries(route.names.map((n, i) => [n, decodeURIComponent(m[i + 1])])); }
  catch { res.writeHead(400, { "content-type": "application/json", "cache-control": "no-store" }); return res.end(JSON.stringify({ error: { code: "BAD_REQUEST", message: "Bad request" } })); }
  const hasBody = !["GET", "HEAD"].includes(req.method);
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(", ") : v);
  const webReq = new Request(url, {
    method: req.method, headers,
    ...(hasBody ? { body: Readable.toWeb(req), duplex: "half" } : {}),
  });
  let out;
  try {
    out = await route.handler(webReq, { ip: req.socket.remoteAddress?.replace(/^::ffff:/, "") || "127.0.0.1", params });
  } catch (e) {
    console.error(`[dev] ${route.file} threw:`, e);
    res.writeHead(500, { "content-type": "application/json" });
    return res.end(JSON.stringify({ error: { code: "INTERNAL", message: "Internal error" } }));
  }
  const h = {};
  out.headers.forEach((v, k) => { h[k] = v; });
  res.writeHead(out.status, h);
  if (!out.body) return res.end();
  const reader = out.body.getReader();
  res.on("close", () => reader.cancel().catch(() => {}));
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(value);
    }
  } catch (e) { console.error("[dev] stream error", e); }
  res.end();
}

function serveStatic(pathname, req, res) {
  let rel;
  try { rel = normalize(decodeURIComponent(pathname)); } catch { rel = null; }
  let file = rel && join(pub, rel);
  let status = 200;
  if (!file || rel.includes("\0") || !(file + sep).startsWith(pub + sep)) { file = null; }
  else if (existsSync(file) && statSync(file).isDirectory()) {
    if (!pathname.endsWith("/")) { res.writeHead(301, { location: pathname + "/" }); return res.end(); }
    file = join(file, "index.html");
  }
  if (!file || !existsSync(file) || !statSync(file).isFile()) {
    status = 404;
    file = join(pub, "404.html");
    if (!existsSync(file)) { res.writeHead(404, { "content-type": "text/plain" }); return res.end("Not found"); }
  }
  applyHeaders(status === 200 ? pathname : "/404.html", res);
  if (!res.hasHeader("content-type")) res.setHeader("content-type", MIME[extname(file)] || "application/octet-stream");
  res.statusCode = status;
  if (req.method === "HEAD") return res.end();
  createReadStream(file).pipe(res);
}

await loadRoutes();
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost:" + port}`);
  let pathMatched = false;
  for (const r of routes) {
    const m = r.re.exec(url.pathname);
    if (!m) continue;
    pathMatched = true;
    if (r.methods && !r.methods.includes(req.method)) continue;
    return runFunction(r, m, req, res, url.href);
  }
  if (url.pathname.startsWith("/api/") || pathMatched) {
    res.writeHead(pathMatched ? 405 : 404, { "content-type": "application/json", "cache-control": "no-store" });
    return res.end(JSON.stringify({ error: pathMatched
      ? { code: "METHOD_NOT_ALLOWED", message: "Method not allowed" } : { code: "NOT_FOUND", message: "Not found" } }));
  }
  serveStatic(url.pathname, req, res);
});
// Local only: bind loopback (memory Blobs + mock upstreams must never be reachable from the network).
server.listen(port, process.env.HOST || "127.0.0.1", () => console.log(`[dev] CleanQuote on http://127.0.0.1:${port} (${routes.length} function routes)`));
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => server.close(() => process.exit(0)));

// Local mock Nominatim. start(port=0) -> { url, close() }. Never contacts the real service.
import http from "node:http";
import { SEARCH, DC } from "../fixtures/nominatim/fixtures.mjs";

export async function start(port = 0) {
  let requests = [];
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, "http://x");
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "content-type": "application/json" };
    if (req.method === "OPTIONS") { res.writeHead(204, cors); return res.end(); }
    if (u.pathname === "/__mock/requests") { res.writeHead(200, cors); return res.end(JSON.stringify(requests)); }
    if (u.pathname === "/__mock/reset") { requests = []; res.writeHead(200, cors); return res.end("{}"); }
    requests.push({ path: u.pathname, query: Object.fromEntries(u.searchParams), headers: { "user-agent": req.headers["user-agent"] } });
    let body;
    if (u.pathname === "/search") {
      const q = (u.searchParams.get("q") || "").toLowerCase();
      body = (SEARCH.find(([k]) => q.includes(k)) ?? [null, []])[1];
    } else if (u.pathname === "/reverse") body = DC;
    else { res.writeHead(404, cors); return res.end("{}"); }
    res.writeHead(200, cors); res.end(JSON.stringify(body));
  });
  await new Promise((r) => server.listen(port, "127.0.0.1", r));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => { server.close(r); server.closeAllConnections?.(); }) };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const m = await start(Number(process.env.PORT || 9101));
  console.log("nominatim-mock on", m.url);
}

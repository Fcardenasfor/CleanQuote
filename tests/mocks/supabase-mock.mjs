// Local Supabase mock: ES256 JWKS, auth endpoints, profiles lookup. Tests/e2e only.
import http from "node:http";
import { randomUUID } from "node:crypto";
import { generateKeyPair, exportJWK, SignJWT } from "jose";

export const PASSWORD = "correct-horse-42";
export const USERS = {
  "admin@example.test": { id: "11111111-1111-4111-8111-111111111111", email: "admin@example.test", role: "super_admin" },
  "user@example.test": { id: "22222222-2222-4222-8222-222222222222", email: "user@example.test", role: "user" },
};
const KID = "mock-key-1";
const { publicKey, privateKey } = await generateKeyPair("ES256");
const publicJwk = { ...(await exportJWK(publicKey)), kid: KID, alg: "ES256", use: "sig" };
export const mockPublicJwk = publicJwk;
export const mockPrivateKey = privateKey;

export async function mintToken({ sub, email, exp, iss, aud, key, base } = {}) {
  const origin = base ?? "http://127.0.0.1:9102";
  return new SignJWT({ role: "authenticated", email, is_anonymous: false })
    .setProtectedHeader({ alg: "ES256", kid: KID, typ: "JWT" })
    .setSubject(sub)
    .setIssuer(iss ?? `${origin}/auth/v1`)
    .setAudience(aud ?? "authenticated")
    .setIssuedAt()
    .setExpirationTime(exp ?? "1h")
    .sign(key ?? privateKey);
}

export async function start(port = 0) {
  const requests = [];
  const codes = new Map(); // code -> user email
  let origin = "";
  const sessions = new Map(); // refresh_token -> email
  let currentEmail = null;

  async function session(email) {
    const u = USERS[email];
    const access_token = await mintToken({ sub: u.id, email: u.email, base: origin });
    const refresh_token = randomUUID();
    sessions.set(refresh_token, email);
    return {
      access_token, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token,
      user: { id: u.id, aud: "authenticated", role: "authenticated", email: u.email, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" },
    };
  }
  const send = (res, status, body, headers = {}) => {
    res.writeHead(status, {
      "content-type": "application/json", "access-control-allow-origin": "*", "access-control-allow-headers": "*",
      "access-control-allow-methods": "GET,POST,PUT,OPTIONS", ...headers,
    });
    res.end(body === undefined ? "" : JSON.stringify(body));
  };
  const readBody = (req) => new Promise((ok) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => { try { ok(b ? JSON.parse(b) : {}); } catch { ok({}); } }); });

  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, origin || "http://127.0.0.1");
    if (req.method === "OPTIONS") return send(res, 204);
    if (u.pathname === "/__mock/requests") return send(res, 200, requests);
    if (u.pathname === "/__mock/reset" && req.method === "POST") { requests.length = 0; return send(res, 200, { ok: true }); }
    const body = req.method === "GET" ? {} : await readBody(req);
    requests.push({ method: req.method, path: u.pathname, search: u.search, hasApikey: !!req.headers.apikey });
    const p = u.pathname;

    if (p === "/auth/v1/.well-known/jwks.json") return send(res, 200, { keys: [publicJwk] });
    if (p === "/auth/v1/token") {
      const grant = u.searchParams.get("grant_type");
      if (grant === "password") {
        const usr = USERS[String(body.email ?? "").toLowerCase()];
        if (!usr || body.password !== PASSWORD) return send(res, 400, { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" });
        return send(res, 200, await session(usr.email));
      }
      if (grant === "refresh_token") {
        const email = sessions.get(body.refresh_token);
        if (!email) return send(res, 400, { code: 400, error_code: "refresh_token_not_found", msg: "Invalid Refresh Token" });
        return send(res, 200, await session(email));
      }
      if (grant === "pkce") {
        const email = codes.get(body.auth_code);
        if (!email) return send(res, 400, { code: 400, error_code: "flow_state_not_found", msg: "invalid flow state" });
        return send(res, 200, await session(email));
      }
      return send(res, 400, { msg: "unsupported grant" });
    }
    if (p === "/auth/v1/signup") {
      return send(res, 200, { id: randomUUID(), aud: "authenticated", role: "", email: body.email, identities: [], created_at: new Date().toISOString() });
    }
    if (p === "/auth/v1/recover") return send(res, 200, {});
    if (p === "/auth/v1/user") {
      const h = req.headers.authorization ?? "";
      if (!h.startsWith("Bearer ")) return send(res, 401, { code: 401, msg: "missing token" });
      const email = currentEmail ?? "user@example.test";
      const usr = USERS[email];
      return send(res, 200, { id: usr.id, aud: "authenticated", role: "authenticated", email: usr.email, user_metadata: {}, app_metadata: {} });
    }
    if (p === "/auth/v1/logout") return send(res, 204);
    if (p === "/auth/v1/authorize") {
      const to = u.searchParams.get("redirect_to") ?? "/";
      const code = "mock-code";
      codes.set(code, "user@example.test");
      const dest = new URL(to);
      dest.searchParams.set("code", code);
      res.writeHead(302, { location: dest.toString() });
      return res.end();
    }
    if (p === "/rest/v1/profiles") {
      if (!req.headers.apikey) return send(res, 401, { message: "No API key found in request" });
      const m = /^Bearer (.+)$/.exec(req.headers.authorization ?? "");
      if (!m) return send(res, 401, { message: "JWT required" });
      let sub;
      try { sub = JSON.parse(Buffer.from(m[1].split(".")[1], "base64url").toString()).sub; } catch { return send(res, 401, { message: "bad jwt" }); }
      const id = (u.searchParams.get("id") ?? "").replace(/^eq\./, "");
      const usr = Object.values(USERS).find((x) => x.id === sub);
      if (!usr || id !== sub) return send(res, 200, []); // RLS: own row only
      return send(res, 200, [{ role: usr.role }]);
    }
    send(res, 404, { message: "not found" });
  });
  await new Promise((ok) => server.listen(port, "127.0.0.1", ok));
  origin = `http://127.0.0.1:${server.address().port}`;
  return { url: origin, close: () => new Promise((ok) => { server.closeAllConnections?.(); server.close(ok); }) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const s = await start(9102);
  console.log(`supabase-mock on ${s.url}`);
}

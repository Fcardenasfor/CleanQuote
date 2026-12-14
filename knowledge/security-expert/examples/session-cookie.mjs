// Superseded by D12 (Supabase Auth); kept for reference.
// Stateless signed session cookie (HMAC-SHA256) following OWASP cookie guidance. Run: node session-cookie.mjs
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const NAME = "__Host-cq_session";
const sign = (data, secret) => createHmac("sha256", secret).update(data).digest("base64url");

export function issueSession(secret, ttlSec = 8 * 3600, now = Date.now()) {
  const id = randomBytes(16).toString("base64url");
  const exp = Math.floor(now / 1000) + ttlSec;
  const value = `${id}.${exp}.${sign(`${id}.${exp}`, secret)}`;
  return `${NAME}=${value}; Path=/; Max-Age=${ttlSec}; HttpOnly; Secure; SameSite=Strict`;
}

export function verifySession(cookieHeader, secret, now = Date.now()) {
  const pair = (cookieHeader ?? "").split("; ").find((c) => c.startsWith(NAME + "="));
  if (!pair) return null;
  const [id, exp, mac] = pair.slice(NAME.length + 1).split(".");
  if (!id || !exp || !mac) return null;
  const good = Buffer.from(sign(`${id}.${exp}`, secret));
  const got = Buffer.from(mac);
  if (good.length !== got.length || !timingSafeEqual(good, got)) return null;
  return Number(exp) * 1000 > now ? { id } : null;
}

// CSRF defense in depth for state-changing requests (SameSite=Strict + Origin + custom header).
export function csrfOk(req, siteOrigin) {
  if (req.method === "GET" || req.method === "HEAD") return true;
  return req.headers.get("Origin") === siteOrigin && req.headers.get("X-CleanQuote") === "1";
}

// --- self-check ---
const secret = randomBytes(32);
const setCookie = issueSession(secret, 3600, 0);
const cookie = setCookie.split(";")[0];
console.assert(verifySession(cookie, secret, 1000), "valid");
console.assert(verifySession(cookie, secret, 3_601_000) === null, "expired");
console.assert(verifySession(cookie.slice(0, -1) + "x", secret, 1000) === null, "tampered");
console.assert(verifySession(cookie, randomBytes(32), 1000) === null, "wrong secret");
const evil = new Request("https://cq.example/api/agent/chat", { method: "POST", headers: { Origin: "https://evil.example", "X-CleanQuote": "1" } });
const good = new Request("https://cq.example/api/agent/chat", { method: "POST", headers: { Origin: "https://cq.example", "X-CleanQuote": "1" } });
console.assert(!csrfOk(evil, "https://cq.example") && csrfOk(good, "https://cq.example"), "csrf");
console.log("session-cookie OK:", setCookie.replace(/=[^.]+\./, "=<id>."));

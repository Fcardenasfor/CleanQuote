// Superseded by D12 (Supabase Auth); kept for reference.
// scrypt password hashing for CONSOLE_PASSWORD_HASH (OWASP: scrypt N=2^17, r=8, p=1). Run: node password-hash.mjs
import { scryptSync, randomBytes, timingSafeEqual } from "node:crypto";

const P = { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 };

export function hashPassword(pw) {
  const salt = randomBytes(16);
  const hash = scryptSync(pw, salt, 32, P);
  return ["scrypt", P.N, P.r, P.p, salt.toString("base64url"), hash.toString("base64url")].join("$");
}

export function verifyPassword(pw, stored) {
  const [alg, N, r, p, salt, hash] = String(stored).split("$");
  if (alg !== "scrypt") return false;
  const got = scryptSync(pw, Buffer.from(salt, "base64url"), 32, { N: +N, r: +r, p: +p, maxmem: P.maxmem });
  const want = Buffer.from(hash, "base64url");
  return got.length === want.length && timingSafeEqual(got, want);
}

// --- self-check ---
const h = hashPassword("correct horse battery staple");
console.assert(verifyPassword("correct horse battery staple", h), "right password");
console.assert(!verifyPassword("wrong", h), "wrong password");
console.log("password-hash OK:", h.slice(0, 22) + "…  (store the full string in CONSOLE_PASSWORD_HASH)");

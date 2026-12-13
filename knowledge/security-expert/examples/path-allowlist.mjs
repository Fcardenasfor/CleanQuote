// Server-side path allow-list for agent proposals. Deny wins. Run: node path-allowlist.mjs
import { posix } from "node:path";

const ALLOW = ["public/", "shared/", "tests/", "docs/", "data/"];
const DENY_PREFIX = ["netlify/", ".github/", ".claude/", "scripts/", "shared/auth", "shared/allowlist"];
const DENY_EXACT = ["netlify.toml", "package.json", "package-lock.json"];

export function isAllowedPath(p) {
  if (typeof p !== "string" || p.length === 0 || p.length > 200) return false;
  if (p.includes("\\") || p.includes("\0") || p.includes("%") || p.startsWith("/")) return false;
  const n = posix.normalize(p);
  if (n !== p || n.split("/").includes("..")) return false;
  if (n.split("/").some((seg) => seg.startsWith("."))) return false; // hidden files/dirs incl. .env
  if (DENY_EXACT.includes(n) || DENY_PREFIX.some((d) => n.startsWith(d))) return false;
  return ALLOW.some((a) => n.startsWith(a));
}

// --- self-check ---
const cases = {
  "public/js/app.js": true, "docs/x.md": true, "shared/ratelimit.ts": true,
  "shared/auth.ts": false, "shared/allowlist.ts": false, "../etc/passwd": false,
  "public/../netlify.toml": false, "/public/a.js": false, "public\\a.js": false,
  ".github/workflows/ci.yml": false, "public/.env": false, "netlify/functions/geocode.mts": false,
  "public/%2e%2e/x": false, "package.json": false, "public//a.js": false,
};
for (const [p, want] of Object.entries(cases)) console.assert(isAllowedPath(p) === want, `${p} expected ${want}`);
console.log(`path-allowlist OK: ${Object.keys(cases).length} cases`);

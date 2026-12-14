// Fails if real-looking secrets appear in repo files. Matches key *formats* (prefix + long token, private-key
// blocks, service_role JWTs), so docs/comments that merely name a pattern don't trip it. Scans knowledge/ and
// .claude/ too: their text is bundled into agent prompts.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const RULES = [
  ["Anthropic key", /sk-ant-[A-Za-z0-9_-]{20,}/],
  ["GitHub token", /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}/],
  ["GitHub fine-grained PAT", /github_pat_[A-Za-z0-9_]{30,}/],
  ["Supabase secret key", /sb_secret_[A-Za-z0-9_-]{20,}/],
  ["private key", /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----/],
];
const JWT = /eyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}/g;
const SKIP_DIRS = new Set(["node_modules", ".git", ".netlify", "test-results", "playwright-report", "vendor", "generated"]);
// Placeholders in .env.example are short (REPLACE_ME) and never match the formats above.
const hits = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) { walk(p); continue; }
    if (st.size > 2_000_000) continue;
    const rel = relative(root, p).split("\\").join("/");
    let text;
    try { text = readFileSync(p, "utf8"); } catch { continue; }
    if (text.includes("\0")) continue;
    for (const [label, re] of RULES) if (re.test(text)) hits.push(`${rel}: ${label}`);
    for (const m of text.matchAll(JWT)) {
      try { if (JSON.parse(Buffer.from(m[1], "base64url").toString("utf8"))?.role === "service_role") hits.push(`${rel}: service_role JWT`); } catch { /* not a JWT */ }
    }
  }
}
walk(root);
if (hits.length) { console.error("Secret-like strings found:\n" + hits.join("\n")); process.exit(1); }
console.log("check-secrets: clean");

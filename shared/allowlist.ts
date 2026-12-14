// Path allow-list and content checks for agent file access (Kit; contract §6). Deny wins.
import { posix } from "node:path";

export type Access = { ok: true } | { ok: false; reason: string };

const EXTENSIONS = [".html", ".css", ".js", ".mjs", ".ts", ".mts", ".json", ".md", ".txt", ".svg", ".webmanifest"];
const ALLOW_PREFIX = ["public/", "docs/", "knowledge/", "tests/"];
const ALLOW_EXACT = ["shared/geocode.ts", "README.md"];
const DENY_EXACT = ["public/_headers", "public/_redirects", "public/js/config.js", "public/js/auth.js", "netlify.toml", "package.json", "package-lock.json"];
const DENY_PREFIX = ["public/vendor/", "netlify/", "scripts/", "supabase/", ".claude/", ".github/"];

export const MAX_FILES = 10;
export const MAX_FILE_BYTES = 200_000;
const SECRET_MARKERS = ["sk-ant-", "ghp_", "github_pat_", "sb_secret_", "service_role", "-----BEGIN"];

export function canAccess(path: unknown): Access {
  if (typeof path !== "string" || path.length === 0) return { ok: false, reason: "path must be a non-empty string" };
  if (path.length > 200) return { ok: false, reason: "path is longer than 200 characters" };
  if (!/^[A-Za-z0-9._/-]+$/.test(path)) return { ok: false, reason: "path has characters outside A-Z a-z 0-9 . _ / -" };
  if (path.startsWith("/")) return { ok: false, reason: "path must be relative to the repo root" };
  const segs = path.split("/");
  if (segs.some((s) => s === "")) return { ok: false, reason: "path contains an empty segment" };
  if (segs.some((s) => s === ".." || s === ".")) return { ok: false, reason: "path contains . or .. segments" };
  if (segs.some((s) => s.startsWith("."))) return { ok: false, reason: "hidden files and folders are not allowed" };
  if (posix.normalize(path) !== path) return { ok: false, reason: "path is not normalized" };
  const lower = path.toLowerCase(); // deny is case-insensitive (case-insensitive checkouts/CDNs can't alias a protected file)
  if (lower.startsWith(".env") || DENY_EXACT.includes(lower) || DENY_PREFIX.some((d) => lower.startsWith(d))) {
    return { ok: false, reason: `${path} is protected and cannot be read or changed from the console` };
  }
  if (lower.startsWith("shared/") && !ALLOW_EXACT.includes(path)) {
    return { ok: false, reason: `${path} is protected and cannot be read or changed from the console` };
  }
  const ext = posix.extname(path).toLowerCase();
  if (!EXTENSIONS.includes(ext)) return { ok: false, reason: `file type ${ext || "(none)"} is not allowed` };
  if (ALLOW_EXACT.includes(path) || ALLOW_PREFIX.some((a) => path.startsWith(a))) return { ok: true };
  return { ok: false, reason: `${path} is outside the allowed folders (public/, docs/, knowledge/, tests/, shared/geocode.ts, README.md)` };
}

export type FileInput = { path: unknown; content: unknown };

/** Validates a propose_change file list (also re-run on Approve). Returns user-safe error strings. */
export function validateFiles(files: unknown): string[] {
  const errors: string[] = [];
  if (!Array.isArray(files) || files.length === 0) return ["files must be a non-empty array"];
  if (files.length > MAX_FILES) errors.push(`at most ${MAX_FILES} files per proposal (got ${files.length})`);
  const seen = new Set<string>();
  for (const f of files as FileInput[]) {
    const p = f && typeof f === "object" ? f.path : undefined;
    const label = typeof p === "string" ? p.slice(0, 200) : "(invalid path)";
    const access = canAccess(p);
    if (!access.ok) errors.push(`${label}: ${access.reason}`);
    if (typeof p === "string") {
      if (seen.has(p)) errors.push(`${label}: duplicate path`);
      seen.add(p);
    }
    const c = f && typeof f === "object" ? f.content : undefined;
    if (typeof c !== "string") { errors.push(`${label}: content must be a string`); continue; }
    if (c.includes("\u0000")) errors.push(`${label}: content contains a NUL byte (binary files are not allowed)`);
    if (/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(c)) errors.push(`${label}: content is not valid UTF-8 text`);
    const bytes = new TextEncoder().encode(c).length;
    if (bytes > MAX_FILE_BYTES) errors.push(`${label}: ${bytes} bytes is over the ${MAX_FILE_BYTES}-byte limit`);
    const marker = SECRET_MARKERS.find((m) => c.includes(m));
    if (marker) errors.push(`${label}: content looks like it contains a secret (${marker})`);
  }
  return errors;
}

const EXTERNAL_REF = [
  /<script\b[^>]*\bsrc\s*=\s*["']?\s*(?:https?:)?\/\/([^\s"'>/]+)/gi,
  /\bimport\s*(?:[^"'();]*?\bfrom\s*)?\(?\s*["'](?:https?:)?\/\/([^"'/]+)/gi,
];

function externalOrigins(text: string | null): Set<string> {
  const out = new Set<string>();
  if (!text) return out;
  for (const re of EXTERNAL_REF) for (const m of text.matchAll(re)) out.add(m[1].toLowerCase());
  return out;
}

/** Warnings for newly added `<script src=` / `import` pointing at another origin. */
export function contentWarnings(files: { path: string; content: string; oldContent: string | null }[]): string[] {
  const warnings: string[] = [];
  for (const f of files) {
    const before = externalOrigins(f.oldContent);
    for (const host of externalOrigins(f.content)) {
      if (!before.has(host)) warnings.push(`${f.path}: adds a script or import from another origin (${host})`);
    }
  }
  return warnings;
}

import test from "node:test";
import assert from "node:assert/strict";
import { canAccess, validateFiles, contentWarnings } from "../../shared/allowlist.ts";

test("allowed paths", () => {
  for (const p of ["public/js/app.js", "public/data/rates.json", "docs/x.md", "knowledge/qa-engineer/docs/a.md", "tests/unit/a.test.mjs",
    "shared/geocode.ts", "README.md", "public/manifest.webmanifest", "public/icons/icon.svg", "public/console/index.html"]) {
    assert.deepEqual(canAccess(p), { ok: true }, p);
  }
});

test("traversal, absolute, odd characters and non-normalized paths are denied", () => {
  for (const p of ["../etc/passwd", "public/../netlify.toml", "public/./a.js", "/public/a.js", "public\\a.js", "public//a.js",
    "public/%2e%2e/x.js", "public/a.js/", "public/a b.js", "public/ä.js", "", "a".repeat(201) + ".md", "public/a.js\u0000.md", null, 42]) {
    assert.equal(canAccess(p).ok, false, String(p));
  }
});

test("dotfiles and hidden folders are denied", () => {
  for (const p of [".env", ".env.local", "public/.env", ".github/workflows/ci.yml", ".claude/agents/x.md", "docs/.hidden/a.md", "public/.well-known/x.json"]) {
    assert.equal(canAccess(p).ok, false, p);
  }
});

test("deny wins over allow; protected files", () => {
  for (const p of ["public/_headers", "public/_redirects", "public/vendor/supabase.js", "public/js/config.js", "public/js/auth.js",
    "shared/allowlist.ts", "shared/supabase-guard.ts", "shared/generated/agents.json", "netlify/functions/agent-chat.mts",
    "netlify.toml", "scripts/build.mjs", "supabase/migrations/0001_profiles.sql", "package.json", "package-lock.json"]) {
    assert.equal(canAccess(p).ok, false, p);
  }
});

test("extension allow-list", () => {
  for (const p of ["public/a.png", "public/a.sh", "docs/Makefile", "public/a.JS.exe", "tests/a.py"]) assert.equal(canAccess(p).ok, false, p);
});

test("content checks: secrets, NUL, size, count, duplicates", () => {
  assert.deepEqual(validateFiles([{ path: "docs/a.md", content: "hello" }]), []);
  for (const secret of ["sk-ant-abc", "ghp_abc", "github_pat_abc", "sb_secret_abc", "service_role", "-----BEGIN " + "PRIVATE KEY-----"]) {
    assert.equal(validateFiles([{ path: "docs/a.md", content: `x ${secret} y` }]).length, 1, secret);
  }
  assert.match(validateFiles([{ path: "docs/a.md", content: "a\u0000b" }])[0], /NUL/);
  assert.match(validateFiles([{ path: "docs/a.md", content: "é".repeat(100_001) }])[0], /byte limit/);
  assert.match(validateFiles(Array.from({ length: 11 }, (_, i) => ({ path: `docs/${i}.md`, content: "" })))[0], /at most 10/);
  assert.match(validateFiles([{ path: "docs/a.md", content: "" }, { path: "docs/a.md", content: "x" }])[0], /duplicate/);
  assert.equal(validateFiles([]).length, 1);
  assert.equal(validateFiles("nope").length, 1);
  assert.match(validateFiles([{ path: "netlify.toml", content: "" }])[0], /protected/);
  assert.match(validateFiles([{ path: "docs/a.md", content: 5 }])[0], /string/);
});

test("warns on new external script/import origins only", () => {
  const w = contentWarnings([
    { path: "public/a.html", content: '<script src="https://evil.example/x.js"></script>', oldContent: "" },
    { path: "public/b.js", content: 'import x from "https://cdn.example/m.js";', oldContent: null },
    { path: "public/c.html", content: '<script src="https://same.example/x.js"></script>', oldContent: '<script src="https://same.example/x.js"></script>' },
    { path: "public/d.js", content: 'import x from "./local.js";', oldContent: null },
  ]);
  assert.equal(w.length, 2);
  assert.match(w[0], /evil\.example/);
  assert.match(w[1], /cdn\.example/);
});

test("deny list is case-insensitive", async () => {
  const { canAccess } = await import("../../shared/allowlist.ts");
  for (const p of ["public/JS/Auth.js", "public/Vendor/x.js", "PUBLIC/js/config.js", "Shared/http.ts"]) assert.equal(canAccess(p).ok, false, p);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parse } from "smol-toml";

const toml = parse(readFileSync(new URL("../../netlify.toml", import.meta.url), "utf8"));
const csp = toml.headers.find((h) => h.for === "/*").values["Content-Security-Policy"];

test("CSP is strict (no unsafe-inline / unsafe-eval / wildcard sources)", () => {
  assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval/);
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /script-src 'self'(;|$)/);
  assert.match(csp, /connect-src 'self' https:\/\/\*\.supabase\.co/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /object-src 'none'/);
});

test("security headers and caching rules present", () => {
  const all = (p) => Object.assign({}, ...toml.headers.filter((h) => h.for === p).map((h) => h.values));
  const base = all("/*");
  for (const k of ["X-Content-Type-Options", "Referrer-Policy", "Permissions-Policy", "Strict-Transport-Security", "X-Frame-Options"]) assert.ok(base[k], k);
  assert.equal(all("/sw.js")["Cache-Control"], "no-cache");
  assert.equal(all("/console/*")["Cache-Control"], "no-store");
  assert.equal(all("/account/*")["Cache-Control"], "no-store");
  assert.equal(all("/manifest.webmanifest")["Content-Type"], "application/manifest+json");
});

test("build and functions config", () => {
  assert.equal(toml.build.publish, "public");
  assert.equal(toml.build.command, "npm run build");
  assert.equal(toml.functions.node_bundler, "esbuild");
  assert.equal(toml.functions.directory, "netlify/functions");
});

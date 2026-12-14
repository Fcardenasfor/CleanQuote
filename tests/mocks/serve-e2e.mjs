// E2E harness: starts the four mocks (9101-9104), builds, then serves the app on :8888.
import { spawn, spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const mocks = [["nominatim-mock", 9101], ["supabase-mock", 9102], ["anthropic-mock", 9103], ["github-mock", 9104]];
const closers = [];
for (const [name, port] of mocks) {
  const mod = await import(pathToFileURL(join(root, "tests/mocks", `${name}.mjs`)).href);
  closers.push((await mod.start(port)).close);
}

const env = {
  ...process.env,
  SUPABASE_URL: "http://127.0.0.1:9102",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
  GEOCODER_URL: "http://127.0.0.1:9101",
  GEOCODER_UA: "CleanQuote-e2e/1.0",
  ANTHROPIC_BASE_URL: "http://127.0.0.1:9103",
  ANTHROPIC_API_KEY: "test-key",
  GITHUB_API_URL: "http://127.0.0.1:9104",
  GITHUB_TOKEN: "test-token",
  GITHUB_REPO: "Fcardenasfor/SunshineQuotes",
  GITHUB_BRANCH: "main",
  CSP_EXTRA_CONNECT: "http://127.0.0.1:9102",
  CQ_BLOBS: "memory",
  PORT: "8888",
};
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const b = spawnSync(npm, ["run", "build"], { cwd: root, env, stdio: "inherit" });
if (b.status !== 0) process.exit(b.status ?? 1);

const app = process.env.E2E_SERVER === "netlify"
  ? spawn(npm, ["exec", "--yes", "netlify-cli", "--", "dev", "--port", "8888", "--no-open"], { cwd: root, env, stdio: "inherit" })
  : spawn(process.execPath, ["scripts/dev.mjs"], { cwd: root, env, stdio: "inherit" });

const stop = async () => { app.kill(); await Promise.all(closers.map((c) => c())); process.exit(0); };
process.on("SIGINT", stop); process.on("SIGTERM", stop);
app.on("exit", (code) => process.exit(code ?? 0));

// Build: agents.json, browser config, vendored supabase-js UMD bundle.
import { spawnSync } from "node:child_process";
import { mkdirSync, copyFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
for (const s of ["build-agents.mjs", "build-config.mjs"]) {
  const f = join(root, "scripts", s);
  if (!existsSync(f)) { console.warn(`[build] skipping missing scripts/${s}`); continue; }
  const r = spawnSync(process.execPath, [f], { cwd: root, stdio: "inherit", env: process.env });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
const src = join(root, "node_modules/@supabase/supabase-js/dist/umd/supabase.js");
if (!existsSync(src)) { console.error("[build] supabase-js UMD bundle not found; run npm install"); process.exit(1); }
mkdirSync(join(root, "public/vendor"), { recursive: true });
copyFileSync(src, join(root, "public/vendor/supabase.js"));
console.log("[build] done");

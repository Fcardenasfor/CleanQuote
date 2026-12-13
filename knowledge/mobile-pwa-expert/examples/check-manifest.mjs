// Check a manifest against the installability criteria (MDN + web.dev). Run: node check-manifest.mjs [file]
import { readFileSync } from "node:fs";
const file = process.argv[2] ?? new URL("./manifest.webmanifest", import.meta.url);
const m = JSON.parse(readFileSync(file, "utf8"));
const sizes = (m.icons ?? []).flatMap((i) => i.sizes.split(" "));
const problems = [
  !(m.name || m.short_name) && "name or short_name required",
  !sizes.includes("192x192") && "192px icon required",
  !sizes.includes("512x512") && "512px icon required",
  !m.start_url && "start_url required",
  !["fullscreen", "standalone", "minimal-ui", "window-controls-overlay"].includes(m.display) && "display must be fullscreen|standalone|minimal-ui|window-controls-overlay",
  m.prefer_related_applications === true && "prefer_related_applications must not be true",
].filter(Boolean);
console.log(problems.length ? "NOT installable:\n- " + problems.join("\n- ") : "manifest OK: meets install criteria");
process.exitCode = problems.length ? 1 : 0;

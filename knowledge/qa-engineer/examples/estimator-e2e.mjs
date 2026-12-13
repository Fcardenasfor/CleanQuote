// Playwright e2e example (library form, no test runner needed): mobile device, mocked API, offline, a11y basics.
// Serves a tiny page entirely through page.route, so it needs no server and never hits Nominatim.
// Run: node estimator-e2e.mjs   (uses the preinstalled `playwright` package)
// In the project, add playwright as a devDependency and use: import { chromium, devices } from "playwright";
import { createRequire } from "node:module";
const { chromium, devices } = createRequire(import.meta.url)("playwright");

const PAGE = `<!doctype html><html lang="en"><head><style>button,input{min-height:44px;font-size:1rem}</style></head><body>
<main><h1>CleanQuote</h1>
<form id="f"><label for="addr">Street address</label><input id="addr" name="addr" autocomplete="street-address">
<button type="submit">Find address</button></form>
<p id="status" role="status" aria-live="polite"></p></main>
<script>
document.getElementById("f").addEventListener("submit", async (e) => {
  e.preventDefault();
  const s = document.getElementById("status");
  try {
    const r = await fetch("/api/geocode?q=" + encodeURIComponent(document.getElementById("addr").value));
    const j = await r.json();
    s.textContent = j.candidates.length + " addresses found";
  } catch { s.textContent = "You're offline. Enter the address manually."; }
});
</script></body></html>`;

const browser = await chromium.launch();
const context = await browser.newContext({ ...devices["Pixel 7"] });
const page = await context.newPage();
let geocodeCalls = 0;
await page.route("https://cleanquote.test/**", (route) => {
  const url = new URL(route.request().url());
  if (url.pathname === "/api/geocode") {
    geocodeCalls++;
    return route.fulfill({ json: { candidates: [{ label: "1 Main St", lat: 1, lon: 2 }], attribution: "© OpenStreetMap contributors" } });
  }
  return route.fulfill({ contentType: "text/html", body: PAGE });
});

await page.goto("https://cleanquote.test/");
await page.getByLabel("Street address").fill("1 Main St, Springfield");
await page.getByLabel("Street address").fill("1 Main St, Springfield, IL");   // typing must NOT trigger lookups (no autocomplete)
console.assert(geocodeCalls === 0, "no lookup while typing");
await page.getByRole("button", { name: "Find address" }).click();
await page.getByRole("status").filter({ hasText: "1 addresses found" }).waitFor();
console.assert(geocodeCalls === 1, "exactly one lookup on submit");

await context.setOffline(true);
await page.unroute("https://cleanquote.test/**");          // offline: requests now fail like a real network loss
await page.getByRole("button", { name: "Find address" }).click();
await page.getByRole("status").filter({ hasText: "offline" }).waitFor();

const vp = page.viewportSize();
const box = await page.getByRole("button", { name: "Find address" }).boundingBox();
console.log(`estimator-e2e OK: device viewport ${vp.width}x${vp.height}, lookups=${geocodeCalls}, button ${Math.round(box.width)}x${Math.round(box.height)}px`);
console.assert(box.height >= 44 && box.width >= 44, "primary target ≥ 44px (HIG), ≥ 24px (WCAG 2.5.8)");
await browser.close();

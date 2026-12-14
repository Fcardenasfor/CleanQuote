import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const pages = ["/", "/how-it-works/", "/resources/", "/guide/", "/account/login/", "/account/signup/", "/account/reset/", "/console/"];
for (const p of pages) {
  test(`page ${p} has header, footer, no serious a11y issues`, async ({ page }) => {
    await page.goto(p);
    await expect(page.locator("header.site-header nav a", { hasText: "Resources" })).toBeVisible();
    await expect(page.locator("footer .attribution")).toContainText("OpenStreetMap contributors");
    const r = await new AxeBuilder({ page }).analyze();
    expect(r.violations.filter((v) => ["serious", "critical"].includes(v.impact))).toEqual([]);
  });
}
test("resources lists the key links", async ({ page }) => {
  await page.goto("/resources/");
  for (const href of ["https://github.com/Fcardenasfor/SunshineQuotes", "https://mcp-api.netlify.app/", "/guide/"]) {
    await expect(page.locator(`a[href="${href}"]`).first()).toBeVisible();
  }
});

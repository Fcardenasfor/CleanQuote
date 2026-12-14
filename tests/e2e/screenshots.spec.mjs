// Phone screenshots for docs (iphone project only, deviceScaleFactor 2). Run with the full suite.
import { test, expect } from "@playwright/test";
import { login, mockUrl } from "./helpers.mjs";

test.use({ deviceScaleFactor: 2, serviceWorkers: "block" });
test.beforeEach(({}, testInfo) => { test.skip(testInfo.project.name !== "iphone", "phone screenshots only"); });
const out = (n) => `docs/screenshots/${n}.png`;

test("estimate-phone", async ({ page }) => {
  await page.goto("/");
  await page.fill("#address-input", "1600 Pennsylvania Ave NW, Washington, DC");
  await page.click("#address-search-btn");
  await page.locator("#address-results .address-option").first().click();
  await page.click("#get-estimate-btn");
  await expect(page.locator("#result-total")).toContainText("$");
  await page.locator("#estimate-result").scrollIntoViewIfNeeded();
  await page.screenshot({ path: out("estimate-phone") });
});

test("resources-phone", async ({ page }) => {
  await page.goto("/resources/");
  await expect(page.locator("h1")).toBeVisible();
  await page.screenshot({ path: out("resources-phone") });
});

test("console-phone", async ({ page, request }) => {
  await request.post(`${mockUrl("github")}/__mock/reset`);
  await login(page, "admin");
  await page.locator('#agent-list-items li.agent-card[data-agent="software-architect"] button.agent-select').click();
  await page.locator("#chat-input").fill("[[propose]] screenshot");
  await page.locator("#chat-send-btn").click();
  await expect(page.locator("#chat-status")).toContainText("Done", { timeout: 20_000 });
  await page.locator('#proposal-list li.proposal-item[data-status="pending"]').first().locator("button").click();
  await expect(page.locator("#proposal-diff tr.diff-add").first()).toBeVisible();
  await page.locator("#proposal-detail").scrollIntoViewIfNeeded();
  await page.screenshot({ path: out("console-phone") });
});

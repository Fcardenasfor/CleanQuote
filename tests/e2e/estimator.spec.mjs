import { test, expect } from "@playwright/test";

test("US address gives an itemized estimate", async ({ page }) => {
  await page.goto("/");
  await page.fill("#address-input", "1600 Pennsylvania Ave NW, Washington, DC");
  await page.click("#address-search-btn");
  await page.locator("#address-results .address-option").first().click();
  await expect(page.locator("#address-selected")).toBeVisible();
  await page.click("#get-estimate-btn");
  await expect(page.locator("#estimate-result")).toBeVisible();
  await expect(page.locator("#result-total")).toContainText("$");
  expect(await page.locator("#result-lines tbody tr").count()).toBeGreaterThan(0);
  await expect(page.locator("#result-validity")).toContainText("not a final price");
});

test("non-US address shows US-only and no price", async ({ page }) => {
  await page.goto("/");
  await page.fill("#address-input", "10 Downing Street, London");
  await page.click("#address-search-btn");
  await page.locator("#address-results .address-option").first().click();
  await expect(page.locator("#not-covered")).toBeVisible();
  await expect(page.locator("#details-form")).toBeHidden();
  await expect(page.locator("#estimate-result")).toBeHidden();
});

test("no match offers manual state and ZIP", async ({ page }) => {
  await page.goto("/");
  await page.fill("#address-input", "zzzz nowhere");
  await page.click("#address-search-btn");
  await page.selectOption("#manual-state", "NY");
  await page.fill("#manual-zip", "10118");
  await page.click("#manual-submit");
  await expect(page.locator("#details-form")).toBeVisible();
});

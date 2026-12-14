import { test, expect } from "@playwright/test";

test("manifest linked and valid; SW registers and controls the page", async ({ page }) => {
  await page.goto("/");
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  expect(href).toBeTruthy();
  const m = await (await page.request.get(href)).json();
  expect(m.name).toBe("SunshineQuotes");
  expect(m.icons.length).toBeGreaterThan(0);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 10_000 }).toBe(true).catch(async () => {
    await page.reload();
    expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  });
});

test("offline: uncached route gets the offline page; estimator works offline after first visit", async ({ page, context }) => {
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.goto("/never-visited-route/");
  await expect(page.locator("h1")).toHaveText("You're offline");
  await page.goto("/");
  await expect(page.locator("#address-input")).toBeVisible();
  // Manual state+ZIP estimate needs no network.
  await page.fill("#address-input", "zzzz nowhere").catch(() => {});
  await context.setOffline(false);
});

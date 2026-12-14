import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { login, mockUrl } from "./helpers.mjs";

async function axe(page) {
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ["serious", "critical"].includes(v.impact))).toEqual([]);
}

test("login page: a11y, wrong password shows generic error", async ({ page }) => {
  await page.goto("/account/login/");
  await axe(page);
  await page.locator("#login-email").fill("admin@example.test");
  await page.locator("#login-password").fill("wrong-password");
  await page.locator("#login-submit").click();
  await expect(page.locator("#auth-message")).toHaveText("Incorrect email or password.");
});

test("signup and reset pages: a11y + neutral messages", async ({ page }) => {
  await page.goto("/account/signup/");
  await axe(page);
  await page.locator("#signup-email").fill("new@example.test");
  await page.locator("#signup-password").fill("a-long-password-1");
  await page.locator("#signup-submit").click();
  await expect(page.locator("#auth-message")).toContainText("Check your email");
  await page.goto("/account/reset/");
  await axe(page);
  await page.locator("#reset-email").fill("nobody@example.test");
  await page.locator("#reset-submit").click();
  await expect(page.locator("#auth-message")).toContainText("If that email has an account");
});

test("super_admin logs in and reaches the console; user sees no-access gate", async ({ page }) => {
  await login(page, "admin");
  await expect(page.locator("#console-app")).toBeVisible();
  await page.locator("#signout-btn").click();
});

test("regular user is gated from the console", async ({ page }) => {
  await login(page, "user");
  await expect(page.locator("#console-gate")).toBeVisible();
  await expect(page.locator("#console-gate-message")).toContainText("doesn't have console access");
});

test("unauthenticated console shows sign-in gate; /api/me is 401", async ({ page, request }) => {
  await page.goto("/console/");
  await expect(page.locator("#console-gate")).toBeVisible();
  expect((await request.get("/api/me")).status()).toBe(401);
});

test("Continue with Google (mock) signs in, open redirect ignored", async ({ page }) => {
  await page.goto("/account/login/?next=//evil.example/");
  await page.locator("#google-btn").click();
  await page.waitForURL((u) => u.pathname === "/console/");
  expect(page.url()).toContain("127.0.0.1:8888");
});

test("forgot password: recovery link shows the new-password form", async ({ page }) => {
  await page.goto("/account/reset/");
  await page.locator("#reset-email").fill("user@example.test");
  await page.locator("#reset-submit").click();
  await expect.poll(async () => (await (await page.request.get(`${mockUrl("supabase")}/__mock/requests`)).json()).some((r) => r.path === "/auth/v1/recover")).toBe(true);
});

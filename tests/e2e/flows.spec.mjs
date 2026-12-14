// Public estimate flow (desktop + phone), nav links, resources, and console chat → diff → approve/reject with GitHub mock assertions.
import { test, expect } from "@playwright/test";
import { login, mockUrl } from "./helpers.mjs";

test.describe("public flow", () => {
  test("US address → candidate → details → estimate with range, breakdown, next steps; no horizontal scroll", async ({ page }) => {
    await page.goto("/");
    await page.fill("#address-input", "1600 Pennsylvania Ave NW, Washington, DC");
    await page.click("#address-search-btn");
    await page.locator("#address-results .address-option").first().click();
    await expect(page.locator("#details-form")).toBeVisible();
    await page.click("#get-estimate-btn");
    await expect(page.locator("#result-total")).toContainText("$");
    await expect(page.locator("#result-range")).toContainText("$");
    expect(await page.locator("#result-lines tbody tr").count()).toBeGreaterThan(0);
    await expect(page.locator("#next-steps")).toBeVisible();
    await expect(page.locator("#next-steps ol li")).not.toHaveCount(0);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("non-US shows US addresses only and no price", async ({ page }) => {
    await page.goto("/");
    await page.fill("#address-input", "10 Downing Street, London");
    await page.click("#address-search-btn");
    await page.locator("#address-results .address-option").first().click();
    await expect(page.locator("#not-covered h3")).toHaveText("US addresses only");
    await expect(page.locator("#estimate-result")).toBeHidden();
    await expect(page.locator("#result-total")).toBeHidden();
  });

  test("manual state + ZIP gives an estimate", async ({ page }) => {
    await page.goto("/");
    await page.fill("#address-input", "zzzz nowhere");
    await page.click("#address-search-btn");
    await page.selectOption("#manual-state", "NY");
    await page.fill("#manual-zip", "10118");
    await page.click("#manual-submit");
    await page.click("#get-estimate-btn");
    await expect(page.locator("#result-total")).toContainText("$");
  });

  for (const p of ["/", "/how-it-works/", "/resources/", "/guide/"]) {
    test(`no horizontal scroll at ${p}`, async ({ page }) => {
      await page.goto(p);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    });
    test(`header and footer link to How it works, Resources, Guide, Agents on ${p}`, async ({ page }) => {
      await page.goto(p);
      for (const scope of ["header.site-header", "footer"]) {
        for (const href of ["/how-it-works/", "/resources/", "/guide/", "/console/"]) {
          expect(await page.locator(`${scope} a[href="${href}"]`).count(), `${scope} ${href}`).toBeGreaterThan(0);
        }
      }
    });
  }

  test("resources has MCP API and guide links", async ({ page }) => {
    await page.goto("/resources/");
    await expect(page.locator('a[href="https://mcp-api.netlify.app/"]').first()).toBeVisible();
    await expect(page.locator('a[href="/guide/"]').first()).toBeVisible();
  });
});

test.describe("console agent flow", () => {
  test.use({ serviceWorkers: "block" });
  const send = async (page, text) => {
    await page.locator("#chat-input").fill(text);
    await page.locator("#chat-send-btn").click();
    await expect(page.locator("#chat-status")).toContainText("Done", { timeout: 20_000 });
  };
  const open = async (page, request) => {
    await request.post(`${mockUrl("github")}/__mock/reset`);
    await login(page, "admin");
    const card = page.locator('#agent-list-items li.agent-card[data-agent="software-architect"]');
    await card.locator("button.agent-select").click();
    await send(page, "[[propose]] flow");
    await page.locator('#proposal-list li.proposal-item[data-status="pending"]').first().locator("button").click();
    await expect(page.locator("#proposal-diff tr.diff-add").first()).toBeVisible();
  };

  test("propose → diff → Approve → GitHub mock records the commit and ref update on main", async ({ page, request }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "ref update asserted once per run on shared mock (phone covered by reject + screenshots)");
    await request.post(`${mockUrl("github")}/__mock/reset`);
    await open(page, request);
    await page.locator("#proposal-approve-btn").click();
    await expect(page.locator("#proposal-result")).toContainText("Committed");
    const reqs = await (await request.get(`${mockUrl("github")}/__mock/requests`)).json();
    const ref = reqs.find((r) => r.method === "PATCH" && /git\/refs\/heads\/main/.test(r.path));
    expect(ref, "PATCH git/refs/heads/main recorded").toBeTruthy();
    expect(reqs.some((r) => r.method === "POST" && /git\/commits$/.test(r.path))).toBe(true);
    expect(reqs.some((r) => r.method === "POST" && /git\/trees$/.test(r.path))).toBe(true);
    const state = await (await request.get(`${mockUrl("github")}/__mock/state?path=docs/mock-change.md`)).json();
    expect(state.file).toContain("Mock change");
  });

  test("propose → diff → Reject makes no GitHub write", async ({ page, request }) => {
    await open(page, request);
    const before = (await (await request.get(`${mockUrl("github")}/__mock/state`)).json()).head;
    await page.locator("#proposal-reject-btn").click();
    await expect(page.locator("#proposal-result")).toContainText("rejected");
    expect((await (await request.get(`${mockUrl("github")}/__mock/state`)).json()).head).toBe(before);
  });
});

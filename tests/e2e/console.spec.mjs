// Agent Console e2e (Kit): gate, agent list, streamed chat, proposal diff, Reject and Approve against the mocks.
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { login, mockUrl } from "./helpers.mjs";

// The SW is covered by pwa.spec; block it here so its first-install reload cannot race these flows.
test.use({ serviceWorkers: "block" });

async function axe(page) {
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.filter((v) => ["serious", "critical"].includes(v.impact))).toEqual([]);
}

async function chooseAgent(page, name) {
  const card = page.locator(`#agent-list-items li.agent-card[data-agent="${name}"]`);
  await card.locator("button.agent-select").click();
  await expect(card.locator("button.agent-select")).toHaveAttribute("aria-pressed", "true");
}

async function send(page, text) {
  await page.locator("#chat-input").fill(text);
  await page.locator("#chat-send-btn").click();
  await expect(page.locator("#chat-status")).toContainText("Done", { timeout: 20_000 });
}

test("signed out: gate with sign-in link", async ({ page }) => {
  await page.goto("/console/");
  await expect(page.locator("#console-gate")).toBeVisible();
  await expect(page.locator("#console-gate-message")).toHaveText("Sign in to use the Agent Console");
  await expect(page.locator("#console-app")).toBeHidden();
  await axe(page);
});

test("role user: no console access", async ({ page }) => {
  await login(page, "user");
  await expect(page.locator("#console-gate-message")).toHaveText("Your account doesn't have console access");
  await expect(page.locator("#console-app")).toBeHidden();
});

test("super_admin: agent list, streamed chat, propose → diff → reject", async ({ page, request }) => {
  await request.post(`${mockUrl("github")}/__mock/reset`); // an earlier Approve makes the mock proposal "identical to main"
  await login(page, "admin");
  await expect(page.locator("#console-app")).toBeVisible();
  await expect(page.locator("#user-email")).toHaveText("admin@example.test");
  const cards = page.locator("#agent-list-items li.agent-card");
  await expect(cards).toHaveCount(13);
  const kit = page.locator('li.agent-card[data-agent="agent-console-engineer"]');
  await expect(kit.locator(".agent-display-name")).toHaveText("Kit");
  await expect(kit.locator(".agent-model")).toContainText("claude-opus-5-5");
  await expect(kit.locator(".agent-personality")).toContainText("safety-first");
  await expect(kit.locator("details.agent-knowledge li").first()).toContainText("knowledge/agent-console-engineer/");
  await axe(page);

  await chooseAgent(page, "netlify-engineer");
  await expect(page.locator("#chat-agent-name")).toContainText("Juno");
  await send(page, "Hi there");
  await expect(page.locator("#chat-log .msg-assistant").last()).toHaveText("Hello from claude-haiku-5-5.");

  // Model text is rendered as text, never as HTML.
  await send(page, "<img src=x onerror=alert(1)>");
  await expect(page.locator("#chat-log img")).toHaveCount(0);
  await expect(page.locator("#chat-log .msg-user").last()).toHaveText("<img src=x onerror=alert(1)>");

  await chooseAgent(page, "software-architect");
  await send(page, "Please [[propose]] a note");
  await expect(page.locator("#chat-log .msg-tool").last()).toContainText("Proposal saved");
  const item = page.locator('#proposal-list li.proposal-item[data-status="pending"]').first();
  await expect(item).toBeVisible();
  await item.locator("button").click();
  await expect(page.locator("#proposal-detail")).toBeVisible();
  await expect(page.locator("#proposal-summary")).toHaveText("Add mock change note");
  await expect(page.locator("#proposal-diff .diff-file h4.diff-path")).toContainText("docs/mock-change.md");
  await expect(page.locator("#proposal-diff tr.diff-add")).toHaveCount(3);
  await axe(page);
  await page.locator("#proposal-reject-btn").click();
  await expect(page.locator("#proposal-result")).toContainText("rejected");
  await expect(page.locator("#proposal-approve-btn")).toBeDisabled();
});

test("super_admin: Approve commits to main (desktop only, shared mock state)", async ({ page, request }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "one commit per run against the shared GitHub mock");
  await request.post(`${mockUrl("github")}/__mock/reset`);
  await login(page, "admin");
  await chooseAgent(page, "software-architect");
  await send(page, "[[propose]] again");
  await page.locator('#proposal-list li.proposal-item[data-status="pending"]').first().locator("button").click();
  await expect(page.locator("#proposal-summary")).toHaveText("Add mock change note");
  await page.locator("#proposal-approve-btn").click();
  await expect(page.locator("#proposal-result")).toContainText("Committed");
  const state = await (await request.get(`${mockUrl("github")}/__mock/state?path=docs/mock-change.md`)).json();
  expect(state.file).toContain("Mock change");
  expect(state.message).toContain("Approved-by: admin@example.test");
});

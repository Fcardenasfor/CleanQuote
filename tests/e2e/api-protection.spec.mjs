// super_admin protection on every console endpoint, called directly over HTTP (no UI).
import { test, expect } from "@playwright/test";
import { mockUrl, CREDS } from "./helpers.mjs";

async function token(request, who) {
  const r = await request.post(`${mockUrl("supabase")}/auth/v1/token?grant_type=password`, { data: CREDS[who] });
  return (await r.json()).access_token;
}
const H = (t) => ({ authorization: `Bearer ${t}`, origin: "http://127.0.0.1:8888", "content-type": "application/json" });
const chatBody = { agent: "software-architect", messages: [{ role: "user", content: "Hi" }] };
const ID = "00000000-0000-4000-8000-000000000000";
const endpoints = [
  ["GET", "/api/agents"],
  ["POST", "/api/agent/chat", chatBody],
  ["GET", "/api/proposals"],
  ["GET", `/api/proposals/${ID}`],
  ["POST", `/api/proposals/${ID}/reject`, {}],
  ["POST", `/api/proposals/${ID}/approve`, {}],
];

test("401 without token, 403 for role user, on every console endpoint", async ({ request }) => {
  const user = await token(request, "user");
  for (const [method, path, data] of endpoints) {
    const anon = await request.fetch(path, { method, data, headers: { origin: "http://127.0.0.1:8888" } });
    expect(anon.status(), `anon ${method} ${path}`).toBe(401);
    const bad = await request.fetch(path, { method, data, headers: H("not.a.jwt") });
    expect(bad.status(), `garbage token ${method} ${path}`).toBe(401);
    const u = await request.fetch(path, { method, data, headers: H(user) });
    expect(u.status(), `user ${method} ${path}`).toBe(403);
  }
});

test("super_admin gets 200 on list/chat and can approve a real proposal", async ({ request }, testInfo) => {
  const admin = await token(request, "admin");
  await request.post(`${mockUrl("github")}/__mock/reset`);
  expect((await request.get("/api/agents", { headers: H(admin) })).status()).toBe(200);
  expect((await request.get("/api/proposals", { headers: H(admin) })).status()).toBe(200);
  const chat = await request.post("/api/agent/chat", { headers: H(admin), data: { ...chatBody, messages: [{ role: "user", content: "[[propose]] api test" }] } });
  expect(chat.status()).toBe(200);
  expect(await chat.text()).toContain("propose_change");
  const list = await (await request.get("/api/proposals", { headers: H(admin) })).json();
  const id = list.proposals.find((p) => p.status === "pending").id;
  expect((await request.get(`/api/proposals/${id}`, { headers: H(admin) })).status()).toBe(200);
  // Approve commits to the shared GitHub mock; run it once (desktop) to keep mock state deterministic.
  if (testInfo.project.name === "desktop") {
    const ap = await request.post(`/api/proposals/${id}/approve`, { headers: H(admin), data: {} });
    expect(ap.status()).toBe(200);
  } else {
    expect((await request.post(`/api/proposals/${id}/reject`, { headers: H(admin), data: {} })).status()).toBe(200);
  }
});

test("console UI: anonymous sees sign-in prompt, user sees not-authorized", async ({ page }) => {
  await page.goto("/console/");
  await expect(page.locator("#console-gate-message")).toContainText("Sign in");
  await expect(page.locator("#console-app")).toBeHidden();
  const { login } = await import("./helpers.mjs");
  await login(page, "user");
  await expect(page.locator("#console-gate-message")).toContainText("doesn't have console access");
});

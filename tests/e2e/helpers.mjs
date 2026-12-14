export const mockUrl = (name) =>
  ({ nominatim: "http://127.0.0.1:9101", supabase: "http://127.0.0.1:9102", anthropic: "http://127.0.0.1:9103", github: "http://127.0.0.1:9104" })[name];

export const CREDS = {
  admin: { email: "admin@example.test", password: "correct-horse-42" },
  user: { email: "user@example.test", password: "correct-horse-42" },
};

/** Sign in through the real login form; resolves once redirected (default /console/). */
export async function login(page, who = "admin", next = "/console/") {
  const { email, password } = CREDS[who];
  await page.goto(`/account/login/?next=${encodeURIComponent(next)}`);
  await page.locator("#login-email").fill(email);
  await page.locator("#login-password").fill(password);
  await page.locator("#login-submit").click();
  await page.waitForURL((u) => u.pathname === next.split("?")[0]);
}

# Playwright essentials for CleanQuote
Sources: https://playwright.dev/docs/emulation · https://playwright.dev/docs/mock · https://playwright.dev/docs/network · https://playwright.dev/docs/accessibility-testing · https://playwright.dev/docs/test-configuration · https://playwright.dev/docs/trace-viewer (read 2026-12-13)

- **Device emulation:** `devices["iPhone 15"]`, `devices["Pixel 7"]` give viewport, user agent, `deviceScaleFactor`, `isMobile`, `hasTouch`. In config: `projects: [{ name: "iphone", use: { ...devices["iPhone 15"] } }]` (WebKit) and `{ name: "android", use: { ...devices["Pixel 7"] } }` (Chromium).
- **Offline:** `use: { offline: true }` in config, or `await context.setOffline(true)` in a test. Load the page online first so the service worker can cache it.
- **Mock APIs:** `await page.route("**/api/geocode*", (route) => route.fulfill({ json: {...} }))`; `route.abort()` simulates network failure; `route.continue()` passes through. Use it so tests never hit Nominatim, Claude or GitHub.
- **Locators:** prefer user-facing locators: `page.getByRole("button", { name: "See estimate" })`, `getByLabel("Street address")`, `getByText(...)`. Assertions with `expect(locator).toHaveText/ toBeVisible/ toHaveAttribute` auto-wait.
- **Accessibility testing:** with `@axe-core/playwright`: `const results = await new AxeBuilder({ page }).withTags(["wcag2a","wcag2aa","wcag21aa","wcag22aa"]).analyze(); expect(results.violations).toEqual([]);`. The docs note automated checks catch only some issues; keep manual keyboard and screen-reader checks too.
- **Traces:** `trace: "on-first-retry"` in CI is the default recommendation; run locally with `--trace off` unless debugging.
- Geolocation: `context.grantPermissions(["geolocation"])` + `geolocation: { latitude, longitude }`.

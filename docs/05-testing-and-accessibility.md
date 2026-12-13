# 5. Testing and accessibility

All tools below are free and open source. GitHub Actions is free for public repos (private repos get a monthly free minutes allowance).

## Test layers

| Layer | Tool | What to cover |
|---|---|---|
| Unit | **Vitest** (or `node --test`, zero deps) | `estimate()` pricing engine: each line item, multipliers, frequency discount, travel bands, minimum charge, rounding, range; address validation helpers; haversine; allow-list (`..`, encoded paths, deny-wins); session HMAC sign/verify/expiry; rate-limit counters; front-matter parser; model mapping |
| Function | Vitest calling the exported handler with a `new Request(...)`; mock `fetch` (Nominatim, GitHub) and the Anthropic client; in-memory fake for Blobs | geocode: User-Agent sent, cache hit/miss, 1 rps throttle, 0/1/many results; login lockout; chat requires session, enforces caps, **makes no Claude call without a user message**; approve: rejects non-allow-listed paths, stale sha → `stale`, multi-file builds one commit |
| End-to-end | **Playwright** against `netlify dev` (or a Deploy Preview URL) | Wizard happy path on mobile viewport (iPhone + Pixel device presets); manual address fallback; offline estimate after first load (`context.setOffline(true)`); install manifest is served; console login → chat (mocked function) → approve flow |
| Accessibility | **@axe-core/playwright** in every e2e page; manual keyboard + screen-reader pass | zero serious/critical axe violations |
| PWA / performance | **Lighthouse CI** (`@lhci/cli`) on Deploy Previews; Chrome DevTools > Application > Manifest | manifest/icons valid, SW registered, performance and accessibility scores budgeted (Lighthouse 12 removed the separate PWA category; check installability in DevTools) |
| Real devices | iPhone Safari (Add to Home Screen) and Android Chrome (install prompt) | install, launch standalone, offline, safe-area layout |

Never hit the real Nominatim, Claude or GitHub APIs from automated tests: mock them. One optional manual "smoke" script can call real Nominatim once, respecting the policy.

CI (`.github/workflows/ci.yml`): `npm ci` → lint → unit/function tests → Playwright (Chromium + WebKit) with `--trace off` → Lighthouse CI on the Deploy Preview URL. Netlify itself builds Deploy Previews for every PR for free.

## Accessibility checklist (target WCAG 2.2 AA)

- **Semantic HTML first:** real `<form>`, `<label for>`, `<fieldset>/<legend>` for room counters and cleaning type radios, `<button>` (not clickable divs).
- **Wizard steps:** each step has an `<h2>`; move focus to the step heading on Next/Back; show "Step 2 of 5" text; the Back button keeps entered values.
- **Live estimate:** put the total in a region with `aria-live="polite"` (announce once on change, not on every keystroke); breakdown as a real `<table>` with `<caption>`.
- **Steppers (+/−):** buttons with accessible names ("Add bedroom"), a visible numeric `<input type="number" inputmode="numeric">` that can also be typed.
- **Errors:** inline text linked with `aria-describedby`, `aria-invalid="true"`, an error summary at the top of the step on submit; never rely on colour alone.
- **Address results:** a list of radio buttons or buttons; announce "3 addresses found"; loading state with `aria-busy`.
- **Targets:** at least 24×24 CSS px (2.5.8), we use 44×44 for primary controls; enough spacing on mobile.
- **Contrast:** text 4.5:1, large text and UI components 3:1; check the theme color on white.
- **Focus:** visible `:focus-visible` outline, no focus traps; the install banner and dialogs are dismissible with Esc and return focus.
- **Zoom/reflow:** works at 320 px wide and 200% zoom; no `maximum-scale=1` / `user-scalable=no` in the viewport meta.
- **Motion:** respect `prefers-reduced-motion`; also support `prefers-color-scheme` with contrast kept in dark mode.
- **Language:** `<html lang="en">`; format money with `Intl.NumberFormat` and units with clear labels (sq ft / m²).
- **Agent Console:** chat log is an `aria-live="polite"` region (announce completed messages, not each streamed token), diff view has a text alternative ("12 lines added, 3 removed in public/js/app.js"), Approve/Reject are clearly labelled and need confirmation.
- **Attribution:** "© OpenStreetMap contributors" link is visible and reachable by keyboard.

Manual check each release: keyboard-only run of the whole wizard; VoiceOver on iOS and TalkBack on Android for the estimate flow.

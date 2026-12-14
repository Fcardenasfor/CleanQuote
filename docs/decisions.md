# CleanQuote — Decisions

These are fixed until the user changes them. Agents must not break them. To propose a change, raise it with the orchestrator, which asks the user, then record it here and in an ADR (`docs/adr/`).

| # | Decision | Date |
|---|---|---|
| D1 | **Architecture:** a PWA on Netlify. Static front end (`public/`), Netlify Functions for all server work (Nominatim proxy, Claude API, GitHub), Netlify Blobs for storage. **No other servers or databases.** | 2026-12-13 |
| D2 | **Geocoding:** OpenStreetMap Nominatim (public server) for address search, reverse lookup and service areas, proxied and cached through a Function, following its usage policy (≤1 req/s app-wide, identifying User-Agent, attribution, **no autocomplete**). **No weather or rip-current proxy**; those data sources are not part of CleanQuote. | 2026-12-13 |
| D3 | **Open estimator:** customers requesting cleaning estimates need **no password, no account and no API key**. | 2026-12-13 |
| D4 | **Agent Console password gate:** `/console/` and all agent/proposal endpoints need the console password session. | 2026-12-13 |
| D5 | **Approve commits straight to `main`.** No intermediate branch or PR; the push triggers the Netlify production deploy. A human must click Approve on a visible diff for every commit. | 2026-12-13 |
| D6 | **GitHub access:** a **fine-grained personal access token scoped to this repository only**, with Contents read/write and an expiry, stored as a Functions-scoped secret env var (`GITHUB_TOKEN`). | 2026-12-13 |
| D7 | **Hosting plan:** stay on the **Netlify Free plan** for now. No paid add-ons. | 2026-12-13 |
| D8 | **Credit efficiency:** agents work to use as few credits as possible (see the `credit-efficiency` skill). The app calls the Claude API **only when a user sends a message in the Agent Console**. | 2026-12-13 |
| D9 | **Free tiers by default:** no paid services or subscriptions required; Claude API usage is the only spend. No Capacitor or app-store wrapper for now. | 2026-12-13 |
| D10 | **Agent team:** project subagents in `.claude/agents/` with project skills in `.claude/skills/`. The orchestrator runs the experts, in parallel where possible, and all handoffs go through it. | 2026-12-13 |
| D11 | **Outside the service area means a custom quote only.** When the address is beyond the maximum service radius, the app shows only "Request a custom quote" and hides any price, range or crew-hours. `estimate()` returns `status: "custom_quote"` with null amounts. | 2026-12-14 |

# Example: goal → waves → parallel dispatch

**Goal (from user):** "Build the estimator MVP: address → rooms → type → add-ons → estimate."

**Plan**
| Task | Owner | Depends on | Acceptance |
|---|---|---|---|
| T1 Interfaces: `estimate(input, rates)` shape, `/api/geocode` contract | software-architect | — | `docs/adr/0002-estimator-interfaces.md` + `shared/types.ts` |
| T2 Pricing engine + rates.json + tests | pricing-domain-expert | T1 | `npm test` green, every rule tested |
| T3 Geocode function + client + tests | nominatim-integration-expert | T1 | policy rules met, mocks only |
| T4 Wizard flow + copy | ux-designer-apple-hig | — | `docs/design/flows.md`, `public/js/strings.js` |
| T5 Visual tokens + screens | ui-designer-apple-liquid-glass | T4 | contrast ≥ 4.5:1 |
| T6 Manifest + SW | mobile-pwa-expert | T1 | installable, offline estimate |
| T7 Security review of T3/T6 | security-expert | T3, T6 | no serious findings |
| T8 Tests e2e + axe | qa-engineer | T2–T7 | all green |
| T9 Deploy preview → main | netlify-engineer | T8 | preview checked |

**Wave 1 (one message, parallel):** Agent(software-architect: T1) + Agent(ux-designer-apple-hig: T4)
**Wave 2 (parallel):** T2, T3, T6, T5
**Wave 3:** T7 → **Wave 4:** T8 → **Wave 5:** T9

Each delegation prompt contains: goal, files to touch, decisions that apply (D1–D10 numbers), acceptance criteria, "end with the Handoff block".

# Example: test plan excerpt (QA)

| ID | Area | Case | Type | Expected |
|---|---|---|---|---|
| P-01 | Pricing | 2 bed / 1 bath / kitchen / living, standard, `countryCode: "us"` | unit | total 155 (rates.example.json) |
| P-05 | Pricing | non-US (`countryCode: "ca"`) or missing `countryCode` | unit | `status: not_covered`; `total`, `range`, `crewHours` null; no lines |
| P-06 | UI | non-US address (mocked `country_code: "ca"`) | e2e | address step shows "CleanQuote covers US addresses only for now."; no `$` amount or range visible |
| G-01 | Geocode | typing in the address field | e2e | **0** requests to `/api/geocode` until submit |
| G-02 | Geocode | same query twice | function | 2nd served from cache, 1 upstream call |
| G-03 | Geocode | 2 queries < 1 s apart | function | 2nd → 429 `Retry-After: 1` |
| G-04 | Geocode | request headers | function | identifying `User-Agent` sent |
| O-01 | Offline | load online, go offline, compute estimate | e2e | estimate works; lookup shows manual entry |
| A-01 | A11y | every wizard step | e2e+axe | 0 serious/critical violations; primary buttons ≥ 44px |
| A-10 | Auth | anonymous user, full wizard | e2e | estimate shown; no login, password or API key prompt |
| A-11 | Auth | signed-in non-`super_admin` calls `/api/agent/*`, `/api/proposals/*` | function | 403 |
| A-12 | Auth | missing or expired Supabase token on those routes | function | 401 |
| A-13 | Auth | user updates own `role` via Supabase client | RLS | rejected; role unchanged |
| C-01 | Console | POST chat without session | function | 401, **no Claude call** |
| C-02 | Console | proposal path `netlify.toml` | function | rejected |
| C-03 | Console | approve with stale sha | function | proposal `stale`, no commit |
| S-01 | Security | response bodies / HTML / SW cache | grep+e2e | no `sk-ant-`, `github_pat_`, password hash |

Rules: mocks only (no real Nominatim/Claude/GitHub); devices Pixel 7 (Chromium) and iPhone 15 (WebKit); `--trace off` unless debugging; report failures with exact output.

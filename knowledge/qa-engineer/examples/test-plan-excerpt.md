# Example: test plan excerpt (QA)

| ID | Area | Case | Type | Expected |
|---|---|---|---|---|
| P-01 | Pricing | 2 bed / 1 bath / kitchen / living, standard, 10 km | unit | total 155 (rates.example.json) |
| P-05 | Pricing | outside service area (80 km) | unit | `status: custom_quote`; `total`, `range`, `crewHours` null; no lines |
| P-06 | UI | outside-area address | e2e | no `$` amount or range visible; only "Request a custom quote" |
| G-01 | Geocode | typing in the address field | e2e | **0** requests to `/api/geocode` until submit |
| G-02 | Geocode | same query twice | function | 2nd served from cache, 1 upstream call |
| G-03 | Geocode | 2 queries < 1 s apart | function | 2nd → 429 `Retry-After: 1` |
| G-04 | Geocode | request headers | function | identifying `User-Agent` sent |
| O-01 | Offline | load online, go offline, compute estimate | e2e | estimate works; lookup shows manual entry |
| A-01 | A11y | every wizard step | e2e+axe | 0 serious/critical violations; primary buttons ≥ 44px |
| C-01 | Console | POST chat without session | function | 401, **no Claude call** |
| C-02 | Console | proposal path `netlify.toml` | function | rejected |
| C-03 | Console | approve with stale sha | function | proposal `stale`, no commit |
| S-01 | Security | response bodies / HTML / SW cache | grep+e2e | no `sk-ant-`, `github_pat_`, password hash |

Rules: mocks only (no real Nominatim/Claude/GitHub); devices Pixel 7 (Chromium) and iPhone 15 (WebKit); `--trace off` unless debugging; report failures with exact output.

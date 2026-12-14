# 1. Use case and the Nominatim API

## The user and the job

Two audiences, one flow:

- **Customers** wanting a price before booking a home or office clean.
- **Small cleaning businesses / solo cleaners** who want to give fast, consistent and explainable quotes on a phone, on site or on a call.

Flow: **Address → Spaces → Cleaning type → Add-ons → Estimate**, with a line-by-line breakdown and guidance ("price range, what's included, what could change the final price").

## Estimate model (transparent and configurable)

Keep the pricing engine a **pure function** (`estimate(input, rates) → breakdown`) in a shared module so it runs in the browser, works offline, and is easy to unit-test. Rates live in a JSON config (`/data/rates.json`), not in code.

| Line | Suggested rule (all values configurable) |
|---|---|
| Base by space | per room type (bedroom, bathroom, kitchen, living, office) **or** per sq ft/m², whichever is larger |
| Cleaning type multiplier | Standard 1.0 · Deep 1.5–1.8 · Move-in/out 1.8–2.2 · Post-construction 2.5+ |
| Condition multiplier | Light 0.9 · Normal 1.0 · Heavy 1.3 |
| Add-ons | flat or per unit: inside oven, inside fridge, interior windows (per window), cabinets, laundry, balcony, pets |
| Frequency discount | weekly −15%, bi-weekly −10%, monthly −5% (recurring only) |
| Coverage | whole United States (D13): priced iff `address.country_code == "us"` (`rates.json` `coverage.countryCodes: ["us"]`). No base location, radius or travel fee. Non-US → `status: "not_covered"`, **no price shown** |
| Minimum charge | e.g. never below the 2-hour minimum |
| Range | show `total ± 10–15%` plus an estimated duration (crew hours) |

Quote guidance shown with every result: what is included, assumptions made, what would change the price (clutter, pets, access, parking), estimate validity (e.g. 14 days), and "final price confirmed after walkthrough".

## Nominatim — what we use and how

Public endpoint: `https://nominatim.openstreetmap.org/search?<params>` (the old `search.php` path is deprecated). Reverse: `/reverse?lat=..&lon=..`.

### Usage policy — mandatory (from the OSMF policy)

> **Important:** This app uses the public Nominatim server. It must follow the [Nominatim Usage Policy](https://operations.osmfoundation.org/policies/nominatim/). The policy says LLM-suggested integrations must point to it prominently, so this note stays here and goes into the app's README.

- **At most 1 request per second for the whole application** (summed over all users), not per user.
- **Identify the app** with a real `User-Agent` (e.g. `CleanQuote/1.0 (+https://<site>.netlify.app)`) or `Referer`; stock library user agents are rejected.
- **Show attribution**: "© OpenStreetMap contributors" linked to https://www.openstreetmap.org/copyright (ODbL data).
- **No autocomplete / type-ahead**: it is banned outright. Search only when the user submits.
- **Cache results** and **proxy** through our server; be able to **switch providers without an app update** (keep the base URL in an env var `GEOCODER_URL`).
- No systematic queries (grid reverse lookups, downloading postcodes), no scraping of details pages, no reselling.
- **Don't send personal data**: send the address only, never the customer's name/phone/email.
- If volume grows, move to a commercial Nominatim host or self-host (the URL env var makes that a config change).

### Request we send (from the `geocode` function)

```
GET /search?q=<free-form address>
  &format=jsonv2
  &addressdetails=1
  &limit=5
  &layer=address
  &countrycodes=us
  &accept-language=en
  [&viewbox=<lon1>,<lat1>,<lon2>,<lat2>&bounded=1]   # restrict to service region
```

Alternative **structured** form, often more precise for form input: `street=<house number> <street>&city=&state=&postalcode=&country=` (cannot be combined with `q`).

Useful parameters: `limit` (default 10, max 40), `countrycodes` (comma list of ISO 3166-1 alpha-2), `viewbox` + `bounded=1` (only results inside the box), `layer=address` (skip POIs), `addressdetails=1` (broken-down address), `dedupe`, `email` (contact for heavy users).

### Response fields we read (jsonv2)

| Field | Use |
|---|---|
| `lat`, `lon` (strings!) | parse with `Number()`, reject `NaN`; optional map pin (no distance pricing) |
| `display_name` | show to user for confirmation |
| `address.{house_number, road, suburb, city/town/village, state, postcode, country_code}` | normalise and store; check completeness |
| `addresstype`, `category`/`type` | `house`, `building`, `place` are good; `road`, `city` mean too vague |
| `place_rank` | ≥ 26 ≈ street level; 30 ≈ house/building. Lower = too coarse |
| `importance` | tie-breaker among candidates |
| `boundingbox` | optional map framing |
| `licence` | keep for attribution |

### Validation rules

1. Client-side: required, trimmed, 5–200 chars; no geocoding call until the user presses **Find address**.
2. Zero results → "We couldn't find that address" + allow **manual entry**: street, city, US state, ZIP; treated as US with `precision: "manual"`, so the estimate still works.
3. Several results → show a list; the user picks one (never silently pick the first).
4. Precision check: if no `house_number` or `place_rank < 26`, warn "address is approximate".
5. Country check (D13): request with `countrycodes=us`, then re-check `address.country_code == "us"`; otherwise reject: "CleanQuote covers US addresses only for now."
6. Coverage: any US address is serviceable; no distance, radius or travel fee. The estimate engine returns `status: "not_covered"` (null amounts) for non-US input, as a second guard.
7. "Use my location": browser Geolocation (user-triggered, HTTPS only) → one `/reverse?format=jsonv2&lat&lon&zoom=18&addressdetails=1` call.

### Rate limiting and caching on Netlify

- **Debounce in the UI** and disable the button while a lookup is in flight.
- **Cache** normalised query → result in **Netlify Blobs** (`geocode-cache` store, e.g. 30-day TTL stored in metadata) and also send `Cache-Control`/`Netlify-CDN-Cache-Control` on the function response so repeat queries never reach Nominatim.
- **Global 1 req/s throttle**: function instances don't share memory, so keep a "last call" timestamp in a Blobs key; if <1 s ago, wait or return `429` with `Retry-After: 1`. Fine at low volume; at scale, switch provider.
- Retry at most once on 5xx/timeout (5 s timeout), never in a loop.
- Every search sends `countrycodes=us` (US-only coverage, D13), so non-US addresses never come back as candidates; `country_code` is still re-checked server-side. Lookups and estimates stay public: no login, password or API key for end users.

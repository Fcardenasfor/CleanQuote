---
name: geo-service-areas
description: "Service-area (coverage) rules: CleanQuote covers the whole United States. Use when deciding whether an address can get an estimate."
user-invocable: false
---

# geo-service-areas

Shared by: nominatim-integration-expert, pricing-domain-expert

- **Coverage = United States (D13).** An address is serviceable iff the validated Nominatim result has `address.country_code == "us"` (`rates.json → coverage.countryCodes: ["us"]`).
- No base location, no service radius, no distance-based travel fee, no radius cutoff. `BASE_LAT/BASE_LON/SERVICE_RADIUS_KM` no longer exist.
- Search with `countrycodes=us` (hard filter) and still check `country_code` on every result.
- Non-US: the address step says "CleanQuote covers US addresses only for now."; `estimate()` returns `status: "not_covered"` with null total/range/crewHours and no lines; never show a price.
- Manual entry (lookup failed/offline): collect US state + ZIP, treat as US with `precision: "manual"`.
- Pure functions, unit-tested (us, non-us, missing country).

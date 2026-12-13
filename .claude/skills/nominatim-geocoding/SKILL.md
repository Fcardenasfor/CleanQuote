---
name: nominatim-geocoding
description: "Use the public OpenStreetMap Nominatim API for address search, reverse lookup and validation within its usage policy. Use for any geocoding work."
user-invocable: false
---

# nominatim-geocoding

Shared by: nominatim-integration-expert, qa-engineer

Usage policy (https://operations.osmfoundation.org/policies/nominatim/) — mandatory:
- **Max 1 request/second for the whole app.** Identify with `User-Agent`. **Show "© OpenStreetMap contributors"** linked to https://www.openstreetmap.org/copyright.
- **No autocomplete / search-as-you-type.** Search only on submit.
- Proxy + cache through `/api/geocode`; base URL from `GEOCODER_URL` so it can be switched. Send address only, no personal data.

Request: `/search?q=...&format=jsonv2&addressdetails=1&limit=5&layer=address&countrycodes=<cc>&accept-language=en` (or structured `street/city/state/postalcode/country`, not with `q`). Optional `viewbox=..&bounded=1`. Reverse: `/reverse?lat&lon&format=jsonv2&zoom=18&addressdetails=1`.

Read: `lat`/`lon` (strings → numbers), `display_name`, `address.*`, `addresstype`, `place_rank` (≥26 street, 30 house), `importance`.
Validate: 0 results → manual entry; many → user picks; no `house_number` or `place_rank < 26` → "approximate" warning; `country_code` allowed. Details: `docs/01-use-case-and-nominatim.md`.

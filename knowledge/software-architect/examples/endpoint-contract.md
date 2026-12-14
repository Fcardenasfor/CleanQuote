# Example endpoint contract: GET /api/geocode

Request: `GET /api/geocode?q=<string 5..200>&cc=<iso2, optional>`

200:
```json
{ "candidates": [
  { "label": "1600, Pennsylvania Avenue Northwest, …, 20500, United States",
    "lat": 38.8976633, "lon": -77.036650,
    "precision": "house",            // house | street | area
    "countryCode": "us",             // address.country_code
    "covered": true                  // countryCode in rates.coverage.countryCodes (D13: US only)
  } ],
  "attribution": "© OpenStreetMap contributors" }
```
Errors (always this shape): `{ "error": { "code": "BAD_QUERY" | "RATE_LIMITED" | "UPSTREAM", "message": "…" } }` with 400 / 429 (+ `Retry-After`) / 502.
Caching: `Cache-Control: public, max-age=86400`. Auth: none (D3).

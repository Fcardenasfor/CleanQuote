# Example endpoint contract: GET /api/geocode

Request: `GET /api/geocode?q=<string 5..200>&cc=<iso2, optional>`

200:
```json
{ "candidates": [
  { "label": "135, Pilkington Avenue, …, B72 1LH, United Kingdom",
    "lat": 52.5487921, "lon": -1.8164308,
    "precision": "house",            // house | street | area
    "distanceKm": 12.4,              // from BASE_LAT/LON
    "serviceArea": "surcharge"       // inside | surcharge | outside
  } ],
  "attribution": "© OpenStreetMap contributors" }
```
Errors (always this shape): `{ "error": { "code": "BAD_QUERY" | "RATE_LIMITED" | "UPSTREAM", "message": "…" } }` with 400 / 429 (+ `Retry-After`) / 502.
Caching: `Cache-Control: public, max-age=86400`. Auth: none (D3).

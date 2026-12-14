# Nominatim /search
Sources: https://nominatim.org/release-docs/latest/api/Search/ (manual v5.3.3) · https://nominatim.org/release-docs/latest/api/Overview/ (read 2026-12-13)

Endpoint: `https://nominatim.openstreetmap.org/search?<params>` (`/search.php` is deprecated). Other endpoints: `/reverse`, `/lookup`, `/status`, `/details` (debug only).

**Query forms**
- Free-form `q=` — processed left-to-right then right-to-left; commas optional but improve performance.
- Structured: `amenity`, `street` (house number + street name), `city`, `county`, `state`, `country`, `postalcode`. **Cannot be combined with `q`** (newer versions return an error).

**Parameters we use**
| Param | Notes |
|---|---|
| `format` | `xml`, `json`, `jsonv2`, `geojson`, `geocodejson`. Default `jsonv2`, **but on nominatim.openstreetmap.org omitting `format` forwards to the Web UI — always send it** |
| `limit` | default 10, **max 40**; may return fewer |
| `addressdetails=1` | include address breakdown (`address` object) |
| `accept-language` | e.g. `en`; otherwise the HTTP header (curl sends none → local language) |
| `countrycodes` | comma list of ISO 3166-1 alpha-2; a **hard filter** (prefer over structured `country`). CleanQuote always sends `countrycodes=us` (D13) |
| `layer` | `address`, `poi`, `railway`, `natural`, `manmade`; `address` = house numbers, streets, places, admin areas |
| `featureType` | `country`, `state`, `city`, `settlement` (implies `layer=address`) |
| `viewbox=<x1>,<y1>,<x2>,<y2>` | x = lon, y = lat; a **boost** only… |
| `bounded=1` | …turns `viewbox` into a **filter** |
| `exclude_place_ids` | get further results |
| `email` | identify large numbers of requests |
| `dedupe` | default 1 |

Tip from the manual: `geocodejson` gives a stable address classification; other formats follow raw OSM tagging (many inconsistent categories).

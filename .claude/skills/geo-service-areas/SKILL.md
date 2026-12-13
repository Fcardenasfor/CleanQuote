---
name: geo-service-areas
description: "Distance and service-area maths for travel fees. Use when computing whether an address is inside the service area or what travel fee applies."
user-invocable: false
---

# geo-service-areas

Shared by: nominatim-integration-expert, pricing-domain-expert

- Haversine distance from `BASE_LAT/BASE_LON` (earth radius 6371 km); show km or mi per locale.
- Bands from `rates.json`: free within `freeRadiusKm`, per-km fee up to `maxRadiusKm`, beyond = "outside service area — request a custom quote".
- Optional `viewbox` bounding box for Nominatim `bounded=1` searches.
- Unknown location (manual address) → travel fee "to be confirmed", never a guess.
- Pure functions, unit-tested at band edges.

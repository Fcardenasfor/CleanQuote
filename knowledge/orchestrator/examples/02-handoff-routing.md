# Example: routing a handoff

**Received from nominatim-integration-expert:**
```
## Handoff
Status: done
Changed files: netlify/functions/geocode.mts, public/js/geocode.js, tests/geocode.test.mjs
Summary: /api/geocode proxies Nominatim with UA, Blobs cache (30 d), 1 rps throttle, returns ≤5 trimmed candidates with precision flags.
Needs next: security-expert: review per-IP limit and throttle; pricing-domain-expert: consume distanceKm
Open questions: none
```

**Orchestrator action (one message, two parallel Agent calls):**
1. security-expert — "Review `netlify/functions/geocode.mts` and `shared/ratelimit.ts` against D2/D3 and the `rate-limiting-cost-guards` skill. Report findings with file:line. End with Handoff."
2. pricing-domain-expert — "`/api/geocode` now returns `{ candidates:[{ lat, lon, distanceKm, precision }] }`. Wire `distanceKm` into the travel-fee line of `estimate()`; add band-edge tests. End with Handoff."

Not done: the experts never message each other; the orchestrator carries the needed facts into each prompt.

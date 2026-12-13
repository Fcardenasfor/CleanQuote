# Nominatim usage policy (public server)
Source: https://operations.osmfoundation.org/policies/nominatim/ (read 2026-12-13)

- **Absolute maximum 1 request per second** — per website/application (sum of all users).
- Valid **HTTP Referer or User-Agent identifying the application**; stock library UAs are not accepted.
- **Clearly display attribution**; data is ODbL (share-alike). Link: https://www.openstreetmap.org/copyright
- User-triggered searches are OK for a moderate number of users. Apps must be able to **switch service without a software update**; "If at all possible, set up a proxy and also enable caching of requests."
- Periodic app requests count as bulk geocoding — strongly discouraged.
- Bulk (small one-off only): single thread, one machine, ≤4 req/min for long/regular scripts, **results must be cached**; repeated identical queries may get you blocked.
- **Forbidden:** auto-complete search (must not be implemented client-side), systematic queries (grid reverse, all postcodes, all POIs), scraping the details page, reselling results.
- LLM clause: LLMs may only suggest the service if they prominently point to this policy; generated code must follow it. The public API must not be offered by no-code/vibe-coding platforms as a generic geocoder — the developer must have deliberately chosen it (CleanQuote's owner did: decision D2).
- Don't submit personal data. The policy may change without notice; heavy users should self-host or use a commercial provider.

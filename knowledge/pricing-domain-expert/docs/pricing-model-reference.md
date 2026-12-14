# CleanQuote pricing model reference
Sources: this repo, `docs/01-use-case-and-nominatim.md` (estimate model) and `docs/decisions.md`. There is no official standard for cleaning prices: rates are business settings, so every number lives in `rates.json` and none is hard-coded.

Order of operations (matches `examples/estimate.mjs`):
0. **Coverage** (D13): the whole US. If `countryCode` (from the validated Nominatim `address.country_code`; manual entry = `"us"`) is not in `rates.coverage.countryCodes` (`["us"]`), or is missing: stop. Return `status: "not_covered"` with `total`, `range`, `crewHours` = `null` and no lines; the UI shows no price. No base location, radius or travel fee.
1. **Base** = max(Σ room-type rate × count, area × per-sq-ft rate)
2. × **cleaning-type multiplier** (standard 1.0, deep ~1.6, move-in/out ~2.0, post-construction ~2.5)
3. × **condition multiplier** (light 0.9, normal 1.0, heavy 1.3)
4. + **add-ons** (flat or per unit)
5. − **recurring discount** on (adjusted base + add-ons) (weekly 15%, bi-weekly 10%, monthly 5%)
6. **Minimum charge** floor
7. Outputs: `status` (`estimate` | `not_covered`), lines with explanations, total, ±range, crew-hours (total ÷ hourly rate), warnings, rates version, validity days.

Guidance text always shown: what's included, assumptions, what can change the price (clutter, pets, access, parking, condition), validity, "final price confirmed after walkthrough".

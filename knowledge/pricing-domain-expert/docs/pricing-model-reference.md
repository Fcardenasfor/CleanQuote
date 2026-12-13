# CleanQuote pricing model reference
Sources: this repo, `docs/01-use-case-and-nominatim.md` (estimate model) and `docs/decisions.md`. There is no official standard for cleaning prices: rates are business settings, so every number lives in `rates.json` and none is hard-coded.

Order of operations (matches `examples/estimate.mjs`):
1. **Base** = max(Σ room-type rate × count, area × per-sq-ft rate)
2. × **cleaning-type multiplier** (standard 1.0, deep ~1.6, move-in/out ~2.0, post-construction ~2.5)
3. × **condition multiplier** (light 0.9, normal 1.0, heavy 1.3)
4. + **add-ons** (flat or per unit)
5. − **recurring discount** on (adjusted base + add-ons) (weekly 15%, bi-weekly 10%, monthly 5%)
6. + **travel fee** = max(0, km − free radius) × per-km; beyond max radius: warning, no fee
7. **Minimum charge** floor
8. Outputs: lines with explanations, total, ±range, crew-hours (total ÷ hourly rate), warnings, rates version, validity days.

Guidance text always shown: what's included, assumptions, what can change the price (clutter, pets, access, parking, condition), validity, "final price confirmed after walkthrough".

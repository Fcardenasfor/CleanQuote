---
name: cleaning-pricing-model
description: "The cleaning estimate model: rates.json schema, line items, multipliers, add-ons, travel, minimums, ranges and quote guidance. Use when changing pricing logic, rates or estimate display."
user-invocable: false
---

# cleaning-pricing-model

Shared by: pricing-domain-expert, ux-designer-apple-hig, qa-engineer

Line items (all values from `public/data/rates.json`, none hard-coded):
1. Base: per room type (bedroom, bathroom, kitchen, living, office, other) **or** per area (sq ft/m²) — take the larger.
2. Cleaning type multiplier: standard 1.0, deep ~1.6, move-in/out ~2.0, post-construction ~2.5.
3. Condition: light 0.9, normal 1.0, heavy 1.3.
4. Add-ons: flat or per unit (oven, fridge, windows/each, cabinets, laundry, balcony, pets).
5. Frequency discount (recurring only): weekly −15%, bi-weekly −10%, monthly −5%.
6. Coverage: from `geo-service-areas` (US only, D13). No travel fee. Non-US or unknown country → `status: "not_covered"`, `total/range/crewHours: null`, no lines; never show a price.
7. Minimum charge.
8. Output: subtotal per line, total, range `±rangePct`, estimated crew-hours, currency, guidance text.
Rules: round only at display (2 dp internally, whole currency units displayed); version the rates file (`"version"`); every line explained in the UI breakdown. Details: `docs/01-use-case-and-nominatim.md`.

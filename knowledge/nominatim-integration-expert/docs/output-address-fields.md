# Result and address fields (jsonv2 + addressdetails=1)
Source: https://nominatim.org/release-docs/latest/api/Search/ examples · https://nominatim.org/release-docs/latest/api/Output/ (read 2026-12-13)

Top level: `place_id`, `licence` ("Data © OpenStreetMap contributors, ODbL 1.0. …"), `osm_type`, `osm_id`, **`lat`, `lon` (strings)**, `category`, `type`, `place_rank` (30 = house/building level), `importance`, `addresstype`, `name`, `display_name`, `address`, `boundingbox` ([minlat, maxlat, minlon, maxlon] as strings).

`address` keys seen in the manual's examples: `house_number`, `road`, `neighbourhood`, `suburb`, `borough`, `hamlet`, `village`, `town`, `city`, `state_district`, `state`, `ISO3166-2-lvl4`, `postcode`, `country`, `country_code`, plus POI keys like `shop`/`historic`. Which keys appear depends on OSM tagging — **never assume `city` exists** (fallback order: `city` → `town` → `village` → `hamlet` → `suburb`).

Validation rules for CleanQuote:
- `place_rank >= 30` or `house_number` present → precision `house`; 26–29 → `street`; lower → `area` ("approximate").
- `country_code` must be in the allowed list.
- Parse `lat`/`lon` with `Number()`; reject `NaN`.

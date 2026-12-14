# 0003. Nationwide US coverage instead of a service radius

Status: accepted (implements D13; supersedes D11)

## Context
CleanQuote should give estimates for any valid US address, not only near one base.

## Decision
We will treat an address as covered iff the validated Nominatim result has `country_code == "us"`, configured in `rates.json → coverage.countryCodes`. We remove the base location, radius bands and distance-based travel fee.

## Consequences
+ Simpler engine and config; no business location needed.
− Regional price differences are not modelled yet (future: per-state multipliers in `rates.json`).
− Non-US addresses get no price ("US addresses only").

# Example: estimate wizard flow (Wren)

No login, no account, no API key (D3). Five steps; each has one large title, one primary action at the bottom (thumb zone), Back at top-left, and "Step n of 5".

| Step | Title | Inputs | Primary | States |
|---|---|---|---|---|
| 1 | Where should we clean? | Street address (`autocomplete="street-address"`), optional "Use my location" | Find address | **No search-as-you-type** (Nominatim policy). Loading: "Looking up…" + `aria-busy`. 0 results: "We couldn't find that address…" + "Enter it manually". Many: radio list "3 addresses found". Approximate: "We found the street but not the house number; travel fee may change." Offline: manual entry. |
| 2 | Tell us about the space | Steppers: bedrooms, bathrooms, kitchens, living areas, offices; optional area (sq ft/m²) | Continue | Zero rooms → "Add at least one room or the area." |
| 3 | What kind of clean? | Segmented: Standard · Deep · Move-in/out · Post-construction; condition: Light · Normal · Heavy; frequency | Continue | Each option has a one-line explanation. |
| 4 | Any extras? | Toggle rows: oven, fridge, cabinets, pets, laundry; windows stepper | See estimate | Prices shown next to each add-on. |
| 5 | Your estimate | — | Save or share (or **Request a custom quote**) | Range + total (`aria-live="polite"`), breakdown table, crew-hours, guidance: included, assumptions, what can change the price, "Valid for 14 days", "Final price confirmed after a walkthrough". © OpenStreetMap contributors link. **Outside the service area (`status: "custom_quote"`): show no price, range or hours.** Show only: "This address is outside our usual service area." plus the primary button **Request a custom quote**, and a secondary "Change address". Recurring choices and add-ons are kept so the request carries them. |

Focus moves to each step's `<h2>`. Back keeps all values. The estimate updates without reloading.

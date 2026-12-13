---
name: estimate-validity
description: "How long a CleanQuote estimate stays valid and how to show it. Use when displaying or changing estimate expiry."
user-invocable: false
---

# estimate-validity

- Default validity: `rates.json → validityDays` (14).
- Show: "Valid until <date>" using `Intl.DateTimeFormat` in the user's locale.
- After expiry: keep the breakdown visible, disable "Book", show "Recalculate".

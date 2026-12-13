---
name: pure-domain-logic
description: "Keep business logic as pure, deterministic, tested functions with config-driven inputs. Use when writing estimate or validation logic."
user-invocable: false
---

# pure-domain-logic

Shared by: pricing-domain-expert, software-architect, qa-engineer

- `estimate(input, rates) → { lines[], total, range, hours, warnings[] }`: no DOM, no fetch, no Date.now, no globals.
- Validate inputs at the boundary; inside, assume valid types.
- Same module runs in browser and tests (ES module, no Node-only APIs).
- Table-driven unit tests for every rule and edge (zero rooms, max values, band edges, rounding).
- Changing rates must not need code changes.

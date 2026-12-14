---
name: free-tier-cost-awareness
description: "Keep CleanQuote on free tiers: Netlify Free, public Nominatim, GitHub Free, GitHub Actions free minutes; Claude API spend only on user messages. Use when choosing services, dependencies or anything that runs repeatedly."
user-invocable: false
---

# free-tier-cost-awareness

Shared by: netlify-engineer, orchestrator, software-architect, agent-console-engineer, supabase-auth-engineer

- **Netlify Free plan** (decision): watch function invocations, bandwidth and build minutes; avoid scheduled functions unless essential; cache aggressively.
- No paid SaaS, no extra servers or databases; Blobs for storage.
- Supabase Free plan for auth (no paid add-ons; note: free projects pause after inactivity). Nominatim public server within policy; switchable via `GEOCODER_URL` if volume grows.
- Claude API: only on user-sent console messages; cap tokens and daily messages; set a Console spend limit.
- No Capacitor / app stores (paid developer accounts) for now.
- Before adding a service or dependency: is it free, needed, and replaceable? Record the answer in an ADR.

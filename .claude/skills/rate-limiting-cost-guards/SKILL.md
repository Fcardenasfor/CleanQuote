---
name: rate-limiting-cost-guards
description: "Rate limits and spend caps for Nominatim, login and the Claude API using Netlify Blobs counters. Use when adding an endpoint that costs money or hits a third party."
user-invocable: false
---

# rate-limiting-cost-guards

Shared by: security-expert, agent-console-engineer, nominatim-integration-expert, netlify-engineer

- Nominatim: global 1 req/s (Blobs `nominatim:last`), cache first; return `429` + `Retry-After: 1` when throttled.
- Estimator geocode endpoint: per-IP soft limit (e.g. 30/hour) to stop abuse without passwords.
- Login: Supabase Auth's built-in rate limits (sign-ups, sign-ins, emails); keep CAPTCHA as an option if abused.
- Agent chat: 20 messages / session / hour; `AGENT_DAILY_MESSAGE_CAP` global per day; `AGENT_MAX_TOKENS`; history ≤ 10 turns / 20k chars.
- Approve: 10 / hour.
- Also set a monthly spend limit in the Claude Console (manual step, document it).
- Counters: key `<scope>:<id>:<window>`; small race windows are acceptable at this scale.

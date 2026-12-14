---
name: credit-efficiency
description: "Rules for using as few credits and tokens as possible. Use on every task in this repo."
user-invocable: false
---

# credit-efficiency

Shared by: orchestrator, meta-agent, software-architect, nominatim-integration-expert, mobile-pwa-expert, security-expert, agent-console-engineer, ui-designer-apple-liquid-glass, ux-designer-apple-hig, qa-engineer, netlify-engineer, pricing-domain-expert, supabase-auth-engineer

- Read only the files the task needs; use Grep/Glob before Read; read line ranges of big files.
- Never re-read a file you just wrote or edited; never re-read docs already summarised in the task prompt.
- No speculative research, no repeated web fetches, no polling loops. One attempt, check the result, stop.
- Prefer small diffs (Edit) over rewriting whole files.
- Keep reports short: the Handoff block, not a narrative.
- Pick the cheapest model/effort that does the job; don't escalate without a reason.
- In the app: the Claude API is called **only when a user sends a message in the Agent Console**. No warm-ups, no scheduled or background Claude calls that the user did not start.

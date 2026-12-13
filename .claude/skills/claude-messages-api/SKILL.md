---
name: claude-messages-api
description: "Claude API usage for the Agent Console Netlify Functions: Messages API, models, tool use, streaming, refusals. Use when writing or reviewing code that calls Claude."
user-invocable: false
---

# claude-messages-api

Shared by: agent-console-engineer, meta-agent, security-expert

- SDK: `@anthropic-ai/sdk` in TypeScript Functions. Key only from `Netlify.env.get("ANTHROPIC_API_KEY")`. Never in the browser.
- Models: `claude-opus-5-5` (default), `claude-sonnet-5-5`, `claude-haiku-5-5`. Agent front matter `opus|sonnet|haiku|inherit` maps to these; `inherit` → `claude-opus-5-5`. No date suffixes.
- Opus 5.5: thinking is adaptive and always on (never send `budget_tokens` or `disabled`); control cost with `output_config: { effort: "low"|"medium"|... }` (default `medium`). **Forced `tool_choice` `any`/`tool` → 400**: use `auto` + instructions. No assistant prefill. No `temperature/top_p/top_k`.
- Streaming: `client.messages.stream({...})`, forward `text` events to a `ReadableStream`, then `await stream.finalMessage()`. Must finish inside Netlify's **60 s** limit: cap `max_tokens` (e.g. 8000) and history.
- Always check `stop_reason`: `end_turn`, `tool_use`, `max_tokens`, `refusal` (read `stop_details`). Refusal fallback: beta `server-side-fallback-2026-07-01` + `fallbacks: "default"`.
- Tool use: tool defs with `strict: true`, `additionalProperties: false`. Parse inputs as JSON and validate before acting. Return all `tool_result` blocks in one user message; errors as `is_error: true`.
- Errors: catch typed SDK errors (`Anthropic.RateLimitError`, `Anthropic.APIError`); the SDK retries twice already; don't add loops.
- Long multi-round jobs → background function (15 min), see `netlify-platform`.
- Re-check: https://platform.claude.com/docs

# Claude API: Messages, models, streaming, tool use
Sources: https://platform.claude.com/docs/en/api/messages · https://platform.claude.com/docs/en/about-claude/models/overview · https://platform.claude.com/docs/en/build-with-claude/streaming · https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview · TypeScript SDK https://github.com/anthropics/anthropic-sdk-typescript (Anthropic's official SDK reference, read 2026-12-13)

**Endpoint:** `POST https://api.anthropic.com/v1/messages`. Everything (tools, streaming, structured output) is a feature of this one endpoint. In TypeScript use `@anthropic-ai/sdk`: `new Anthropic({ apiKey })`, `client.messages.create(...)`, `client.messages.stream(...)`.

**Models (current):**
| Model | ID | Input/Output $ per MTok |
|---|---|---|
| Claude Opus 5.5 (default) | `claude-opus-5-5` | 4 / 20 |
| Claude Sonnet 5.5 | `claude-sonnet-5-5` | 2 / 10 |
| Claude Haiku 5.5 | `claude-haiku-5-5` | 0.10 / 0.50 (≤100K prompt) |
Use exact IDs, no date suffixes. All three have a 1M-token context window and up to 128K output tokens; streaming is required for very large `max_tokens`.

**Request essentials:** `model`, `max_tokens`, `messages` (`[{ role: "user"|"assistant", content }]`, alternating, starting with user), optional `system`, `tools`, `tool_choice`, `output_config: { effort }`.
- Opus 5.5: thinking is adaptive and always on. Sending `thinking: {type:"disabled"}` or `budget_tokens` returns **400**. Control depth and cost with `output_config.effort` (`low|medium|high|xhigh|max`; **default `medium`**).
- **No assistant prefill** (last-assistant-turn prefill → 400). **No `temperature`/`top_p`/`top_k`** on current models.
- **Forced `tool_choice` (`any` or `{type:"tool"}`) → 400** on Opus 5.5 / Sonnet 5.5. Use `auto` (default) and say in the system prompt when to call the tool.

**Response:** `content` is an array of blocks (`text`, `tool_use`, `thinking`…). Always check `stop_reason`: `end_turn`, `max_tokens` (truncated), `tool_use` (run tools), `pause_turn`, `refusal` (safety classifier declined; details in `stop_details`). `usage` reports tokens.

**Streaming:** `const stream = client.messages.stream({...}); stream.on("text", t => …); const msg = await stream.finalMessage();` Raw SSE events: `message_start`, `content_block_start`, `content_block_delta` (`text_delta`, `input_json_delta`), `content_block_stop`, `message_delta` (has `stop_reason`), `message_stop`.

**Tool use (client tools):**
- Define `{ name, description, input_schema, strict: true }`; `strict` needs `additionalProperties: false` and `required`. It guarantees the input matches the schema.
- On `stop_reason: "tool_use"`: run each `tool_use` block, then send **one** user message with **all** `tool_result` blocks (`{ type:"tool_result", tool_use_id, content, is_error? }`), then call again. Loop until `end_turn`, with an iteration cap.
- Parse tool inputs as JSON objects (never string-match) and validate before acting.

**Errors:** typed SDK errors (`Anthropic.RateLimitError`, `Anthropic.AuthenticationError`, `Anthropic.APIError`…). The SDK retries twice by default; don't add retry loops.

**Refusal fallback (optional):** beta `server-side-fallback-2026-07-01` with `fallbacks: "default"` reroutes a refused request to a fallback model.

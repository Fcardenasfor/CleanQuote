# Claude Code subagents — notes for the orchestrator
Source: https://code.claude.com/docs/en/sub-agents (read 2026-12-13)

- Project subagents live in `.claude/agents/*.md` (YAML front matter + system prompt). Required fields: `name`, `description`; `description` is what Claude uses to decide when to delegate.
- **Running as the main thread:** `claude --agent orchestrator` (or the `agent` setting). Only then does `tools: Agent(type1, type2)` restrict which subagent types can be spawned. In a subagent definition, a type list in `Agent(...)` is ignored.
- **Nesting:** by default a subagent can spawn subagents up to **three layers** below the main conversation (`CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH` changes it; `1` turns nesting off). Experts here have `disallowedTools: Agent`, so all delegation stays with the orchestrator.
- **Parallel:** several Agent calls in one message run concurrently. Custom subagents spawned from the main conversation start in the background by default; you are notified when each finishes.
- **Context:** each subagent starts fresh: its own system prompt, CLAUDE.md, preloaded `skills`. It does not see your conversation, so the delegation prompt must be self-contained.
- `model`: `sonnet|opus|haiku|fable|inherit|<full id>`; `effort`: `low..max`; `maxTurns` caps a run (output marked partial, can be resumed).
- Use a subagent for self-contained work that returns a summary; use skills for reusable instructions.

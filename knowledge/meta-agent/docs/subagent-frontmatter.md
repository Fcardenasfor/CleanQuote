# Subagent file format
Source: https://code.claude.com/docs/en/sub-agents (read 2026-12-13)

| Field | Req | Notes |
|---|---|---|
| `name` | yes | unique, ≤256 chars, no `:` (reserved for plugin scope). File name need not match |
| `description` | yes | when Claude should delegate |
| `tools` | no | comma string or YAML list; omitted = inherit all. Use `skills`, not `Skill`, to preload skills |
| `disallowedTools` | no | removed from the inherited/specified list |
| `model` | no | `sonnet`, `opus`, `haiku`, `fable`, full id (e.g. `claude-opus-5-5`), or `inherit` |
| `permissionMode` | no | `default`, `acceptEdits`, `auto`, `dontAsk`, `bypassPermissions`, `plan` |
| `maxTurns` | no | stop after N turns; output marked partial |
| `skills` | no | skills preloaded at startup — **full content injected**, not just the description |
| `mcpServers`, `hooks`, `memory` (`user|project|local`) | no | |
| `background` | no | `true` keeps it in background |
| `effort` | no | `low`, `medium`, `high`, `xhigh`, `max` |
| `isolation` | no | `worktree` for an isolated repo copy |
| `color` | no | red, blue, green, yellow, purple, orange, pink, cyan |
| `initialPrompt` | no | first turn when run as main agent via `--agent` |

- Project agents: `.claude/agents/`; discovered walking up from cwd; closest definition wins on name clash.
- `Agent(a, b)` in `tools` restricts spawnable types only for an agent running as the main thread.

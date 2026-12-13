---
name: agent-authoring
description: "Write and improve Claude Code subagents (.claude/agents/*.md) and skills (.claude/skills/<name>/SKILL.md). Use when creating, tuning or reviewing an agent or skill."
user-invocable: false
---

# agent-authoring

Shared by: meta-agent, orchestrator, agent-console-engineer

Subagent file = YAML front matter + system prompt (Markdown body). Fields used here:
- `name` (required, kebab-case, no `:`), `description` (required: when to delegate), `tools` (comma list; omit = inherit), `disallowedTools`, `model` (`opus`|`sonnet`|`haiku`|`inherit`|full id), `effort` (`low`..`max`), `skills` (list of skill names; **full skill content is preloaded**, so keep skills short), `color`, `maxTurns`.
- `Agent(type1, type2)` in `tools` restricts spawnable types **only when the agent runs as the main thread** (`claude --agent orchestrator`). In a subagent, `Agent` just allows spawning (nesting depth limit applies).

Skill file = `.claude/skills/<name>/SKILL.md` with front matter: `name`, `description` (key use first; listing truncates near 1,536 chars), optional `user-invocable: false` (background knowledge), `allowed-tools`, `context: fork` + `agent`. Keep under 500 lines; put long reference material in sibling files.

Rules for this team:
- One clear job per agent; description says when to use it.
- Experts don't spawn agents (`disallowedTools: Agent`); only the orchestrator delegates.
- Every agent preloads `credit-efficiency` and `task-planning-handoffs`.
- When you change who owns a skill, update `docs/expert-roster.md` too.
- Improve agents from evidence: failed handoffs, QA bugs, wasted turns. Make the smallest prompt change that fixes it.

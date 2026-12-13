# Skill file format
Source: https://code.claude.com/docs/en/skills (read 2026-12-13)

Path: `.claude/skills/<name>/SKILL.md` — YAML front matter between `---`, then Markdown instructions.

| Field | Notes |
|---|---|
| `name` | command name; defaults to the directory name |
| `description` | recommended; what it does + when to use it, key use first. `description` + `when_to_use` truncated at **1,536 chars** in the listing |
| `argument-hint`, `arguments` | for `/name args` usage and `$name` substitution |
| `disable-model-invocation: true` | only the user can trigger it; **also prevents preloading into subagents** — never set it on team skills |
| `user-invocable: false` | hidden from the `/` menu; Claude still uses it (background knowledge) |
| `allowed-tools` / `disallowed-tools` | pre-approve / remove tools while active |
| `model`, `effort` | per-skill overrides |
| `context: fork` + `agent` | run the skill in a forked subagent |
| `hooks` | skill-scoped hooks |

- Keep `SKILL.md` under **500 lines**; move long reference material to sibling files.
- Skills listed in a subagent's `skills:` field are fully injected into its context — every line costs tokens on every run.

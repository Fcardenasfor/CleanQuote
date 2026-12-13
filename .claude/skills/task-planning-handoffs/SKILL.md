---
name: task-planning-handoffs
description: "Break a CleanQuote goal into small tasks with owners, dependencies and acceptance criteria, and write handoffs. Use when planning work or reporting back to the orchestrator."
user-invocable: false
---

# task-planning-handoffs

Shared by: orchestrator, software-architect, meta-agent

- Split work into tasks that one agent can finish in one run. Each task has an **owner agent, inputs (files/docs), output (files), acceptance criteria and dependencies**.
- Tasks with no dependency on each other run **in parallel**; dependent tasks wait.
- Experts never call each other. **Every handoff goes through the orchestrator.**
- Every expert ends its run with this block:

```
## Handoff
Status: done | blocked | partial
Changed files: <paths>
Summary: <2-4 lines>
Needs next: <agent-name>: <task>   (or "none")
Open questions: <for the user, or "none">
```
- The orchestrator reads the handoffs, updates the plan and dispatches the next wave.

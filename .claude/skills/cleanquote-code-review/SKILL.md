---
name: cleanquote-code-review
description: "Review CleanQuote changes for correctness, security, accessibility and decision compliance. Use before handing work back as done, and when asked to review."
user-invocable: false
---

# cleanquote-code-review

Shared by: security-expert, software-architect, qa-engineer, orchestrator

Checklist (report only real findings, most severe first, with `file:line`):
1. Breaks a decision in `docs/decisions.md`? (servers, passwords for end users, paid services, Nominatim policy, Claude only on user message, approve → main.)
2. Secrets exposed (browser, logs, responses, SW cache, commits)?
3. Input validation, error handling, status codes.
4. Allow-list / auth / rate limits bypassable?
5. `innerHTML` or other XSS sink with untrusted text?
6. Accessibility regressions (labels, focus, contrast, live regions).
7. Tests added/updated for the change; external APIs mocked.
8. Unneeded complexity or dependencies; credit-wasteful patterns.

# OWASP Top 10 for LLM Applications: what applies to the Agent Console
Source: https://genai.owasp.org/llm-top-10/ (OWASP GenAI Security Project, 2025 list)

- **LLM01 Prompt injection:** model input (user text, repo files the agent reads) can steer the model. Mitigate: constrain the model's capabilities, validate outputs, require human approval for privileged actions, segregate untrusted content.
- **LLM05 Improper output handling:** treat model output as untrusted: validate tool inputs against a schema, escape before rendering (no `innerHTML`), never execute it.
- **LLM06 Excessive agency:** give the agent the minimum tools and permissions. Here the only effect is a *proposal*; committing needs a human Approve, and the token covers one repo with Contents only.
- **LLM02 Sensitive information disclosure / LLM07 System prompt leakage:** keep secrets out of prompts and system prompts entirely.
- **LLM10 Unbounded consumption:** rate limits, `max_tokens`, daily caps and a provider spend limit.

---
name: netlify-functions-ts
description: "Write Netlify Functions in TypeScript (.mts) with the modern Request/Response API. Use when adding or changing a function."
user-invocable: false
---

# netlify-functions-ts

Shared by: netlify-engineer, agent-console-engineer, nominatim-integration-expert, software-architect, supabase-auth-engineer

```ts
import type { Config, Context } from "@netlify/functions";
export default async (req: Request, context: Context) => Response.json({ ok: true });
export const config: Config = { path: "/api/thing", method: ["GET"] };
```
- Read env with `Netlify.env.get("NAME")`. Validate every input (types, lengths, enums) before use.
- Return `Response.json(...)` with explicit status; set `Cache-Control` deliberately (`no-store` for private data).
- Shared helpers live in `shared/` and are imported relatively.
- Background function: file name ends with `-background` (e.g. `agent-job-background.mts`); caller gets `202`, result goes to Blobs.
- Stream with `new Response(readableStream, { headers: { "Content-Type": "text/event-stream" } })`.
- Test locally with `npx netlify dev`.

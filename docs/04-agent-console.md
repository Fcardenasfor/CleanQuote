# 4. Agent Console (inside the deployed app)

A page at `/console/` gated by **Supabase Auth** (D12): email + password (sign up, log in, log out, forgot password) or **Continue with Google** (`signInWithOAuth({ provider: 'google' })`). Anyone may create an account, but **only a `super_admin`** (role in `public.profiles`, granted by the owner in the Supabase dashboard) may open the Agents page, chat with agents or Approve; every console Netlify Function re-checks this on every request. The public estimator stays completely open (no login, password or key). The page:

1. **Lists every agent** in `.claude/agents/` with its **name, model and personality**.
2. Lets the user **chat with any agent**. The Claude API is called **only from a Netlify Function**, and **only when the user sends a message** (no warm-up, polling or background calls).
3. Lets an agent **propose code changes**. Nothing is committed until the user reviews the diff and clicks **Approve**; the function then commits to GitHub, and the push **triggers a Netlify redeploy**.

Re-check: Claude API docs https://platform.claude.com/docs (Messages, Models, Tool use, Streaming); GitHub REST "Repository contents" https://docs.github.com/en/rest/repos/contents and "Git database" https://docs.github.com/en/rest/git; fine-grained PATs https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens.

## 4.1 Agent definitions → agent list

Agents use the Claude Code sub-agent format: a Markdown file with YAML front matter.

```markdown
---
name: pricing-expert
description: Designs and audits the CleanQuote pricing engine. Precise, numbers-first, explains trade-offs briefly.
model: opus            # opus | sonnet | haiku | inherit | a full model id
tools: Read, Edit      # used by Claude Code; the console uses its own tool set
---
You are the pricing expert for CleanQuote... (system prompt = personality + duties)
```

- `scripts/build-agents.mjs` runs at build time, parses each file's front matter (a ~20-line parser or the `gray-matter` package) and writes `public/data/agents.json` with `{ name, description, model, file }`. The console renders a card per agent: **name**, **model**, **personality** (`description`, plus the first paragraph of the body).
- The chat function reads the full body as the `system` prompt from the bundled files (`included_files = [".claude/agents/**"]`). The browser never sends the system prompt; it sends only `agentName`, which is checked against the list.
- Model mapping (in the function, one place to update): `opus → claude-opus-5-5`, `sonnet → claude-sonnet-5-5`, `haiku → claude-haiku-5-5`, `inherit`/missing → `claude-opus-5-5`, full IDs passed through if they are on an allow-list. Cheaper agents can choose `haiku` in their own file.

## 4.2 Chat function (`/api/agent/chat`)

- Auth: `Authorization: Bearer <Supabase access token>` verified (signature via JWKS / `auth.getClaims`, `aud`, `iss`, `exp`) → else `401`; then `profiles.role === 'super_admin'` read with the user's own token → else `403` (4.4).
- Rate limit: per user (`sub`) and global daily cap (4.4) → else `429`.
- Body: `{ agentName, messages: [{role, content}] }` (last N turns only; cap total characters, e.g. 20 000).
- Calls Claude with the official SDK `@anthropic-ai/sdk`, **streaming**, and pipes text deltas to the browser as a `ReadableStream` (Server-Sent-Events-style lines). Streaming gives immediate feedback; the whole call must still finish inside the **60 s** synchronous limit, so bound `max_tokens` (e.g. 8 000) and use `effort: "low"` or `"medium"` for chat.
- Opus 5.5 notes: thinking is adaptive and always on (don't send `budget_tokens`/`disabled`); `effort` defaults to `medium`; **forced `tool_choice` (`any`/`tool`) returns 400** — use `auto` and instruct in the system prompt; no assistant prefill; check `stop_reason` (`refusal`, `max_tokens`, `tool_use`).
- Errors from the SDK are typed (`Anthropic.RateLimitError`, `Anthropic.APIError`...); map them to friendly messages. The SDK already retries twice.

```ts
// netlify/functions/agent-chat.mts (sketch)
import Anthropic from "@anthropic-ai/sdk";
import type { Config, Context } from "@netlify/functions";

const client = new Anthropic({ apiKey: Netlify.env.get("ANTHROPIC_API_KEY") });

export default async (req: Request, ctx: Context) => {
  const user = await requireSuperAdmin(req); // shared/auth.ts: 401 bad/expired token, 403 not super_admin
  await enforceChatLimits(req);          // shared/ratelimit.ts
  const { agentName, messages } = await parseChatBody(req);
  const agent = await loadAgent(agentName); // allow-listed name → {system, model}

  const stream = client.beta.messages.stream({
    model: agent.model,                  // e.g. "claude-opus-5-5"
    max_tokens: 8000,
    system: agent.system + PROPOSAL_INSTRUCTIONS,
    output_config: { effort: "medium" },
    tools: [proposeChangeTool],          // see 4.3
    messages,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",                // retry on a fallback model if a safety classifier refuses
  });

  const body = new ReadableStream({
    async start(ctrl) {
      const enc = new TextEncoder();
      stream.on("text", (t) => ctrl.enqueue(enc.encode(`data: ${JSON.stringify({ t })}\n\n`)));
      const final = await stream.finalMessage();
      const proposals = await saveProposals(final, agentName); // validates + stores in Blobs
      ctrl.enqueue(enc.encode(`data: ${JSON.stringify({ done: true, stop: final.stop_reason, proposals })}\n\n`));
      ctrl.close();
    },
  });
  return new Response(body, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-store" } });
};
export const config: Config = { path: "/api/agent/chat", method: "POST" };
```

The browser reads it with `fetch()` + `response.body.getReader()` (works with POST and an `Authorization` header, unlike `EventSource`).

## 4.3 Proposing changes (tool use) and Approve

Give agents one client tool; the tool **does not write anything**, it only records a proposal.

```json
{
  "name": "propose_change",
  "description": "Propose full new contents for one or more files. A human reviews and approves before anything is committed. Only paths in the allow-list are accepted.",
  "strict": true,
  "input_schema": {
    "type": "object",
    "additionalProperties": false,
    "required": ["summary", "files"],
    "properties": {
      "summary": { "type": "string", "description": "Commit message, one line" },
      "files": {
        "type": "array",
        "items": {
          "type": "object", "additionalProperties": false,
          "required": ["path", "content"],
          "properties": { "path": { "type": "string" }, "content": { "type": "string" } }
        }
      }
    }
  }
}
```

Flow:

1. On `stop_reason: "tool_use"`, the function **parses and validates** each `propose_change` input (schema, path allow-list, size ≤ 200 KB/file, ≤ 10 files, UTF-8 text only).
2. For each file, it reads the current file from GitHub (`GET /repos/{owner}/{repo}/contents/{path}?ref=main`) to record `baseSha` and the old content (for the diff).
3. Saves `{ id, agent, summary, files, baseShas, status: "pending" }` in the `proposals` Blobs store, and returns a `tool_result` ("Proposal #id saved; awaiting human approval") so the agent can finish its reply. That second Claude call only happens within the same user-initiated request.
4. The console shows a **side-by-side diff** (render with a tiny line-diff in JS, escape all content, never `innerHTML` agent text).
5. **Approve** → `POST /api/proposals/:id/approve` (super_admin + Origin check, re-validates allow-list, confirms the proposal is still `pending`), then commits:
   - **One file:** `PUT /repos/{owner}/{repo}/contents/{path}` with `{ message, content: base64, sha: baseSha, branch: "main" }`. If the file changed since (`409`/`422` sha mismatch) → mark proposal `stale`, ask the agent to redo it.
   - **Several files (atomic):** Git Data API — `GET /git/ref/heads/main` → `POST /git/blobs` per file → `POST /git/trees` (with `base_tree`) → `POST /git/commits` → `PATCH /git/refs/heads/main` (no `force`). One commit, one deploy.
   - Headers: `Authorization: Bearer $GITHUB_TOKEN`, `Accept: application/vnd.github+json`, `X-GitHub-Api-Version: 2026-03-10` (current version in the GitHub docs), a descriptive `User-Agent`.
   - Commit message: `<summary>\n\nProposed-by: <agent> via CleanQuote Agent Console\nApproved-by: <super_admin email>`.
6. Netlify's Git integration sees the push and **redeploys automatically** (no build hook or Netlify token needed). Optionally, a **build hook URL** (env var) can be POSTed for a redeploy without a commit.
7. **Reject** just marks the proposal `rejected`. Proposals expire after 7 days.

**Decision D5:** Approve commits straight to `main`; no intermediate branch or Deploy Preview step.

## 4.4 Security

| Control | Implementation |
|---|---|
| **Supabase Auth + role** | Browser signs in with supabase-js (`SUPABASE_URL` + `SUPABASE_PUBLISHABLE_KEY` only) and sends `Authorization: Bearer <access_token>` on every console call. `shared/auth.ts` → `requireSuperAdmin(req)` on **every** console function, **every** request: verify the JWT (`auth.getClaims(token)` against `${SUPABASE_URL}/auth/v1/.well-known/jwks.json`, or `jose` with a cached JWKS) and check `aud === "authenticated"`, `iss === ${SUPABASE_URL}/auth/v1`, `exp` not passed, `sub` present → else **401**. Then read `role` from `public.profiles` with a client built from the publishable key + the user's token (RLS applies) → not `super_admin` → **403**. Never trust a role sent by the browser, the JWT `user_metadata`, or `getSession()` without verification. Role is read per request, so revoking `super_admin` takes effect immediately. |
| **`profiles` RLS** | `profiles(id uuid pk references auth.users on delete cascade, role text not null default 'user' check (role in ('user','super_admin')))`. RLS on; one SELECT policy `(select auth.uid()) = id`; **no INSERT/UPDATE/DELETE policies** (row created by a `security definer` trigger on `auth.users`; optionally also `revoke update (role)`). `super_admin` is set only by the owner in the Supabase SQL editor. |
| **Supabase Auth settings** | Email confirmations on; Redirect URLs restricted to the production site (+ localhost in dev only); Auth rate limits (signup/recover 60 s, email caps) + optional CAPTCHA; access-token expiry short (e.g. 15–60 min) with refresh-token rotation; MFA on the Supabase account (it can grant `super_admin`). |
| **CSRF** | The token travels in an `Authorization` header, which browsers **never attach automatically**, so classic cookie CSRF does not apply. Keep defence in depth: check `Origin` equals the site URL on POSTs; never change state with `GET`. |
| **Session storage / XSS** | supabase-js keeps the session in **`localStorage`** by default, so **XSS is the main risk** (a script could read the tokens). Hence: strict CSP, no inline or third-party scripts, never `innerHTML` with agent/user text, short JWT expiry + refresh, Log out calls `signOut()` (revokes the refresh token). |
| **No secrets in the browser** | Anthropic key and GitHub token are Functions-scoped secret env vars (Production context only). Never logged, never returned. The Supabase publishable key is public by design; **the Supabase secret / `service_role` key is never used anywhere** (D14). The service worker never caches `/api/agent*`, `/api/proposals*`. |
| **GitHub fine-grained PAT** | Resource owner: you; **Repository access: Only select repositories → this repo only**; permissions: **Contents: Read and write** (Metadata: Read is added automatically); nothing else (no Actions, Workflows, Administration, Secrets). Set an **expiry** (e.g. 90 days) and a calendar reminder. Optionally protect `main` with a ruleset that blocks force-push and deletion. |
| **Path allow-list** (server-side, also re-checked on Approve) | Allow: `public/**`, `shared/**`, `tests/**`, `docs/**`, `data/**`. Deny (wins over allow): `netlify.toml`, `netlify/functions/auth*`, `netlify/functions/proposal*`, `shared/auth*`, `shared/allowlist*`, `.github/**`, `.claude/**`, `package.json`, `package-lock.json`, `scripts/**`, anything with `..`, absolute paths, backslashes, `.env*`, hidden files, symlinks/binary. Normalise with `path.posix.normalize` and compare after normalising. Agents can't widen their own permissions because the guard files are denied. |
| **Content checks** | Max size, text only, reject content containing likely secrets (`sk-ant-`, `ghp_`, `github_pat_`), show a warning if `<script src=` to a new origin is added. |
| **Rate limits / cost** | Per user (`sub`): e.g. 20 messages/hour; global: `AGENT_DAILY_MESSAGE_CAP` (e.g. 100/day); `max_tokens` cap; history trimmed to last 10 turns. Also set a **monthly spend limit in the Claude Console**. Approve endpoint: 10/hour. |
| **Prompt injection** | Treat model output and file contents as untrusted data. The only effectful action (commit) requires a human click on a diff they can read. Agents get no web or shell tools in the console. |
| **Audit** | Every proposal and approval stays in Blobs with timestamps; commits carry `Proposed-by` trailers and `Approved-by: <user id/email>`. |
| **Headers** | Strict CSP (`connect-src 'self' https://<ref>.supabase.co`; no `unsafe-inline` scripts), `frame-ancestors 'none'`, `X-Content-Type-Options`, `Referrer-Policy`. Optionally hide `/console/` with `noindex`. |

### Environment variables (D14)

| Variable | Secret? | Purpose |
|---|---|---|
| `ANTHROPIC_API_KEY` | **Yes** (Functions, Production only) | Claude API calls from the chat/job functions. |
| `GITHUB_TOKEN` | **Yes** (Functions, Production only) | Fine-grained PAT, this repo only, Contents read/write; used only by Approve and read-for-diff. |
| `GITHUB_REPO` | No | `owner/repo` to read and commit to. |
| `GITHUB_BRANCH` | No | Branch Approve commits to (`main`, D5). |
| `SUPABASE_URL` | No | Project URL; JWT issuer `${SUPABASE_URL}/auth/v1`, JWKS, profiles reads. |
| `SUPABASE_PUBLISHABLE_KEY` | No (public by design; RLS protects data) | supabase-js in the browser and in Functions (with the user's token). |
| `AGENT_DAILY_MESSAGE_CAP` | No | Global daily Claude message cap. |
| `AGENT_MAX_TOKENS` | No | `max_tokens` cap per Claude call. |
| `GEOCODER_URL` | No | Geocoder endpoint for the public estimator (nationwide US, D13). |
| `GEOCODER_UA` | No | Descriptive User-Agent for the geocoder. |

Retired: `CONSOLE_PASSWORD_HASH`, `SESSION_SECRET` (D12), `BASE_LAT`/`BASE_LON`/`SERVICE_RADIUS_KM` (D13). Never add a Supabase secret / `service_role` key.

### Rules (most important first): stop strangers changing code or spending API credits

1. Every console Function calls `requireSuperAdmin(req)` first, on every request: verified Supabase JWT (401) **and** `profiles.role = 'super_admin'` (403). No exceptions, including the background job and job-status endpoints.
2. Nothing is committed without a human `super_admin` clicking **Approve** on a diff; the path allow-list is re-checked on Approve and guard files are denied.
3. Users can never set their own role: no INSERT/UPDATE policy on `profiles`; `super_admin` granted only in the Supabase dashboard.
4. Secrets (`ANTHROPIC_API_KEY`, `GITHUB_TOKEN`) live only in Functions env, Production context; never in the browser, logs or responses. No Supabase secret key exists in this app.
5. GitHub PAT: fine-grained, this repo only, Contents read/write only, with an expiry.
6. Claude is called only when a `super_admin` sends a message; per-user and global daily caps, `max_tokens` cap, and a monthly spend limit in the Claude Console.
7. Strict CSP (`connect-src 'self' https://<ref>.supabase.co`), no inline/third-party scripts, never `innerHTML` agent text (tokens live in `localStorage`).
8. Supabase Auth hardening: email confirmations, redirect URL allow-list, Auth rate limits/CAPTCHA, short JWT expiry, MFA on the Supabase and GitHub accounts.
9. Agent output and file contents are untrusted data; agents have no web/shell tools and only `propose_change`.
10. Audit everything (proposals, approvals with user id) and review the `super_admin` list and PAT expiry regularly.

## 4.5 Long agent jobs vs. Netlify time limits

| Job | Where it runs |
|---|---|
| Normal chat turn (seconds to ~40 s) | Synchronous streaming function (60 s cap). Keep `max_tokens` and effort bounded. |
| Big tasks: multi-file refactor, several tool-use rounds | **Background function** `agent-job-background.mts` (15 min). The chat function (or the console) starts it with `POST /.netlify/functions/agent-job-background` and gets `202` at once. The job writes progress (`status`, partial text, proposal ids) to the `jobs` Blobs store; the console polls `/api/agent/job/:id` every 3–5 s, with backoff, and stops when done. Still user-initiated: a job only starts because the user clicked "Run as long task". |
| Anything > 15 min | Split into steps (one background run per step, state in Blobs), or run it locally / in CI with Claude Code instead of the console. |

Inside a background job: loop `messages.create` (or `.stream().finalMessage()`) while `stop_reason === "tool_use"`, with a hard cap on iterations (e.g. 8) and a time check (stop at ~13 min, save state). Background functions return no response to the caller, so results only reach the user through Blobs. The background function is a public URL, so it must authenticate too. **Preferred:** the console forwards the user's Supabase access token (`Authorization: Bearer`) and the background function runs the same `requireSuperAdmin` check before doing anything, so no extra secret is needed. (A short-lived HMAC job token minted by an authenticated function also works but needs a new signing secret, which D14 avoids.) Check the token once at job start (expiry may pass during a 15-min run; that is fine because the job is bounded), and `requireSuperAdmin` on `/api/agent/job/:id` polls too.

## 4.6 What the agent team should build first

1. Supabase project + `profiles` table/RLS/trigger, `requireSuperAdmin` + rate-limit helpers (`shared/`), with unit tests (missing/invalid/expired token → 401, `user` → 403, `super_admin` → 200).
2. `build-agents.mjs` + agent list UI.
3. Chat function (streaming) + chat UI.
4. `propose_change` + proposals store + diff UI.
5. Approve (single file, Contents API) → then multi-file (Git Data API).
6. Background jobs last, only if chat turns run into the 60 s limit.

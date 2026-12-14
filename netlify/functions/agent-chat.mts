// POST /api/agent/chat (Kit): super_admin only; streams one agent turn (with a bounded server-side tool loop) as SSE.
import type { Context } from "@netlify/functions";
import { requireSuperAdmin } from "../../shared/supabase-guard.ts";
import { apiError, sameOrigin } from "../../shared/http.ts";
import { hit } from "../../shared/ratelimit.ts";
import { getAgent, type AgentFull } from "../../shared/agents.ts";
import { buildRequest, streamMessage, AnthropicError, type Msg } from "../../shared/anthropic.ts";
import { canAccess, validateFiles, contentWarnings } from "../../shared/allowlist.ts";
import { githubConfig, getFile, getHead, GitHubError } from "../../shared/github.ts";
import { saveProposal, summarize, type Proposal } from "../../shared/proposals.ts";

const MAX_BODY_BYTES = 64 * 1024;
const MAX_MESSAGES = 10;
const MAX_CHARS = 20_000;
const MAX_ROUNDS = 4;
const TIME_LIMIT_MS = 50_000;
const READ_LIMIT = 50_000;

type ChatBody = { agent: string; messages: { role: "user" | "assistant"; content: string }[] };

function parseBody(text: string): { ok: true; body: ChatBody } | { ok: false; status: 400 | 413; message: string } {
  let j: any;
  try { j = JSON.parse(text); } catch { return { ok: false, status: 400, message: "Request body must be JSON." }; }
  if (!j || typeof j !== "object" || typeof j.agent !== "string" || !Array.isArray(j.messages)) {
    return { ok: false, status: 400, message: "Send { agent, messages }." };
  }
  const msgs = j.messages;
  if (msgs.length < 1) return { ok: false, status: 400, message: "Send at least one message." };
  if (msgs.length > MAX_MESSAGES) return { ok: false, status: 413, message: `Send at most ${MAX_MESSAGES} messages.` };
  let chars = 0;
  for (let i = 0; i < msgs.length; i++) {
    const m = msgs[i];
    if (!m || typeof m.content !== "string" || !m.content.trim() || (m.role !== "user" && m.role !== "assistant")) {
      return { ok: false, status: 400, message: "Each message needs a role (user or assistant) and non-empty text." };
    }
    if (m.role !== (i % 2 === 0 ? "user" : "assistant")) return { ok: false, status: 400, message: "Messages must alternate, starting and ending with user." };
    chars += m.content.length;
  }
  if (msgs[msgs.length - 1].role !== "user") return { ok: false, status: 400, message: "The last message must be from the user." };
  if (chars > MAX_CHARS) return { ok: false, status: 413, message: `Conversation is over ${MAX_CHARS} characters; start a new chat.` };
  return { ok: true, body: { agent: j.agent, messages: msgs.map((m: any) => ({ role: m.role, content: m.content })) } };
}

async function readLimited(req: Request): Promise<string | null> {
  const len = Number(req.headers.get("content-length") || 0);
  if (len > MAX_BODY_BYTES) return null;
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY_BYTES) { await reader.cancel().catch(() => {}); return null; }
    chunks.push(value);
  }
  const buf = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) { buf.set(c, o); o += c.byteLength; }
  return new TextDecoder().decode(buf);
}

type ToolResult = { type: "tool_result"; tool_use_id: string; content: string; is_error?: boolean };

async function runReadFile(input: any): Promise<{ content: string; is_error?: boolean }> {
  const path = input?.path;
  const access = canAccess(path);
  if (!access.ok) return { content: `Cannot read ${String(path).slice(0, 200)}: ${access.reason}`, is_error: true };
  const cfg = githubConfig();
  if (!cfg) return { content: "Reading files is not configured on this site.", is_error: true };
  try {
    const f = await getFile(cfg, path);
    if (!f) return { content: `${path} does not exist on ${cfg.branch}.`, is_error: true };
    return f.content.length > READ_LIMIT
      ? { content: f.content.slice(0, READ_LIMIT) + `\n[truncated at ${READ_LIMIT} of ${f.content.length} characters]` }
      : { content: f.content };
  } catch {
    return { content: `Could not read ${path} from GitHub right now.`, is_error: true };
  }
}

async function runProposeChange(input: any, agent: AgentFull, userId: string): Promise<{ content: string; is_error?: boolean; proposal?: Proposal }> {
  const errors: string[] = [];
  const summary = typeof input?.summary === "string" ? input.summary.trim() : "";
  if (!summary) errors.push("summary is required");
  else if (summary.length > 120) errors.push("summary must be at most 120 characters");
  else if (/[\r\n]/.test(summary)) errors.push("summary must be one line");
  errors.push(...validateFiles(input?.files));
  if (errors.length) return { content: `Proposal rejected:\n- ${errors.join("\n- ")}`, is_error: true };
  const cfg = githubConfig();
  if (!cfg) return { content: "Proposals are not configured on this site (no GitHub access).", is_error: true };
  try {
    const baseCommit = await getHead(cfg);
    const files = [];
    for (const f of input.files as { path: string; content: string }[]) {
      const cur = await getFile(cfg, f.path);
      files.push({ path: f.path, content: f.content, oldContent: cur ? cur.content : null, baseSha: cur ? cur.sha : null });
    }
    const unchanged = files.filter((f) => f.oldContent === f.content).map((f) => f.path);
    if (unchanged.length === files.length) return { content: "Proposal rejected: the new contents are identical to main.", is_error: true };
    const proposal: Proposal = {
      id: crypto.randomUUID(), agent: agent.name, summary, status: "pending", createdAt: new Date().toISOString(),
      createdBy: userId, baseCommit, files, decidedAt: null, decidedBy: null, commitSha: null, commitUrl: null, error: null,
      warnings: [...contentWarnings(files), ...unchanged.map((p) => `${p}: no changes`)],
    };
    await saveProposal(proposal);
    return { content: `Proposal ${proposal.id} saved; awaiting human approval.`, proposal };
  } catch (e) {
    return { content: e instanceof GitHubError ? "Could not read the current files from GitHub; proposal not saved." : "Could not save the proposal.", is_error: true };
  }
}

export default async (req: Request, context: Context) => {
  const auth = await requireSuperAdmin(req);
  if (!auth.ok) return auth.response;
  if (req.method !== "POST") return apiError(405, "METHOD_NOT_ALLOWED", "Use POST.");
  if (!sameOrigin(req)) return apiError(403, "FORBIDDEN", "Cross-origin requests are not allowed.");
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return apiError(503, "NOT_CONFIGURED", "The Claude API is not configured on this site.");

  const text = await readLimited(req);
  if (text === null) return apiError(413, "PAYLOAD_TOO_LARGE", "Request body is too large.");
  const parsed = parseBody(text);
  if (!parsed.ok) return apiError(parsed.status, parsed.status === 413 ? "PAYLOAD_TOO_LARGE" : "BAD_REQUEST", parsed.message);
  const agent = getAgent(parsed.body.agent);
  if (!agent) return apiError(404, "NOT_FOUND", "No agent with that name.");

  const perUser = await hit("chat:" + auth.userId, 20, 3600);
  if (!perUser.ok) return apiError(429, "RATE_LIMITED", "You've sent a lot of messages; try again later.", { "Retry-After": String(perUser.retryAfter) });
  const cap = Number(process.env.AGENT_DAILY_MESSAGE_CAP) > 0 ? Number(process.env.AGENT_DAILY_MESSAGE_CAP) : 100;
  const globalHit = await hit("chat:global", cap, 86400);
  if (!globalHit.ok) return apiError(429, "RATE_LIMITED", "The console's daily message limit is reached; try again tomorrow.", { "Retry-After": String(globalHit.retryAfter) });

  const maxTokens = Number(process.env.AGENT_MAX_TOKENS) > 0 ? Math.min(Number(process.env.AGENT_MAX_TOKENS), 32_000) : 4000;
  const started = Date.now();
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIME_LIMIT_MS);
  const enc = new TextEncoder();

  const body = new ReadableStream<Uint8Array>({
    async start(ctrl) {
      let closed = false;
      const send = (obj: unknown) => { if (!closed) { try { ctrl.enqueue(enc.encode(`data: ${JSON.stringify(obj)}\n\n`)); } catch { closed = true; } } };
      const usage = { inputTokens: 0, outputTokens: 0 };
      const messages: Msg[] = parsed.body.messages.map((m) => ({ role: m.role, content: m.content }));
      let stopReason = "end_turn";
      try {
        for (let round = 1; ; round++) {
          const final = await streamMessage(apiKey, buildRequest(agent, messages, maxTokens), abort.signal, (t) => send({ type: "text", text: t }));
          usage.inputTokens += final.usage.inputTokens;
          usage.outputTokens += final.usage.outputTokens;
          const sr = final.stopReason;
          if (sr !== "tool_use") {
            stopReason = sr === "max_tokens" || sr === "refusal" ? sr : "end_turn";
            break;
          }
          if (round >= MAX_ROUNDS) { stopReason = "tool_limit"; break; }
          if (Date.now() - started > TIME_LIMIT_MS) { stopReason = "time_limit"; break; }
          const assistantContent = final.content.map((b) => {
            if (b.type !== "tool_use") return b;
            const { inputError: _e, ...rest } = b;
            return { ...rest, input: rest.input ?? {} };
          });
          messages.push({ role: "assistant", content: assistantContent });
          const results: ToolResult[] = [];
          for (const b of final.content) {
            if (b.type !== "tool_use") continue;
            if (b.inputError || !b.input || typeof b.input !== "object") {
              results.push({ type: "tool_result", tool_use_id: b.id, content: "Tool input was not valid JSON.", is_error: true });
              continue;
            }
            if (b.name === "read_file") {
              send({ type: "tool", name: "read_file", ...(typeof b.input.path === "string" ? { path: b.input.path.slice(0, 200) } : {}) });
              const r = await runReadFile(b.input);
              results.push({ type: "tool_result", tool_use_id: b.id, content: r.content, ...(r.is_error ? { is_error: true } : {}) });
            } else if (b.name === "propose_change") {
              const first = Array.isArray(b.input.files) && typeof b.input.files[0]?.path === "string" ? b.input.files[0].path.slice(0, 200) : undefined;
              send({ type: "tool", name: "propose_change", ...(first ? { path: first } : {}) });
              const r = await runProposeChange(b.input, agent, auth.userId);
              if (r.proposal) send({ type: "proposal", proposal: summarize(r.proposal) });
              results.push({ type: "tool_result", tool_use_id: b.id, content: r.content, ...(r.is_error ? { is_error: true } : {}) });
            } else {
              results.push({ type: "tool_result", tool_use_id: b.id, content: `Unknown tool ${String(b.name).slice(0, 40)}.`, is_error: true });
            }
          }
          messages.push({ role: "user", content: results });
          if (Date.now() - started > TIME_LIMIT_MS) { stopReason = "time_limit"; break; }
        }
        send({ type: "done", stopReason, usage });
      } catch (e) {
        if (abort.signal.aborted && Date.now() - started >= TIME_LIMIT_MS - 50) send({ type: "done", stopReason: "time_limit", usage });
        else if (e instanceof AnthropicError && e.code === "RATE_LIMITED") send({ type: "error", code: "RATE_LIMITED", message: "Claude is busy right now. Try again in a minute." });
        else if (e instanceof AnthropicError || (e as any)?.name === "TypeError") send({ type: "error", code: "UPSTREAM", message: "The agent could not answer. Try again." });
        else if (!abort.signal.aborted) send({ type: "error", code: "INTERNAL", message: "Something went wrong. Try again." });
      } finally {
        clearTimeout(timer);
        if (!closed) { closed = true; try { ctrl.close(); } catch { /* already closed */ } }
      }
    },
    cancel() { abort.abort(); clearTimeout(timer); },
  });

  return new Response(body, {
    status: 200,
    headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
};

export const config = { path: "/api/agent/chat", method: "POST" };

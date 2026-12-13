// Build a Claude Messages request for a console agent and validate propose_change tool inputs.
// Makes NO API call (the app calls Claude only when a user sends a message). Run: node chat-request.mjs
// In the function: const stream = client.messages.stream(buildChatRequest(...)); ... await stream.finalMessage();

const MODEL_MAP = { opus: "claude-opus-5-5", sonnet: "claude-sonnet-5-5", haiku: "claude-haiku-5-5", inherit: "claude-opus-5-5" };
const ALLOWED_IDS = new Set(Object.values(MODEL_MAP));

export const proposeChangeTool = {
  name: "propose_change",
  description: "Propose full new contents for one or more files. A human reviews and must approve before anything is committed. Only allow-listed paths are accepted.",
  strict: true,
  input_schema: {
    type: "object", additionalProperties: false, required: ["summary", "files"],
    properties: {
      summary: { type: "string", description: "One-line commit message" },
      files: { type: "array", items: { type: "object", additionalProperties: false, required: ["path", "content"],
        properties: { path: { type: "string" }, content: { type: "string" } } } },
    },
  },
};

export function resolveModel(frontMatterModel) {
  const m = MODEL_MAP[frontMatterModel ?? "inherit"] ?? frontMatterModel;
  if (!ALLOWED_IDS.has(m)) throw new Error(`model not allowed: ${frontMatterModel}`);
  return m;
}

export function buildChatRequest(agent, history, { maxTokens = 8000, maxTurns = 10, maxChars = 20000 } = {}) {
  const msgs = history.slice(-maxTurns).filter((m) => m.role === "user" || m.role === "assistant");
  if (msgs.at(-1)?.role !== "user") throw new Error("last message must be the user's");  // no prefill, no call without a user message
  if (JSON.stringify(msgs).length > maxChars) throw new Error("history too long");
  return {
    model: resolveModel(agent.model),
    max_tokens: maxTokens,
    system: agent.system + "\nTo change code, call propose_change. Never claim a change is committed; a human must approve it.",
    output_config: { effort: "medium" },   // thinking is adaptive on Opus 5.5; never send budget_tokens/disabled
    tools: [proposeChangeTool],           // tool_choice stays "auto": forced tool_choice returns 400 on Opus 5.5
    messages: msgs,
  };
}

export function validateProposal(input, isAllowedPath) {
  const errs = [];
  if (typeof input?.summary !== "string" || !input.summary.trim() || input.summary.length > 120) errs.push("summary");
  if (!Array.isArray(input?.files) || input.files.length < 1 || input.files.length > 10) errs.push("files count");
  for (const f of input?.files ?? []) {
    if (!isAllowedPath(f.path)) errs.push(`path not allowed: ${f.path}`);
    if (typeof f.content !== "string" || Buffer.byteLength(f.content) > 200_000) errs.push(`content: ${f.path}`);
    if (/sk-ant-|github_pat_|ghp_/.test(f.content ?? "")) errs.push(`possible secret in ${f.path}`);
  }
  return errs;
}

// --- self-check ---
const agent = { model: "sonnet", system: "You are the pricing expert." };
const req = buildChatRequest(agent, [{ role: "user", content: "Add a pets add-on." }]);
console.assert(req.model === "claude-sonnet-5-5" && !("thinking" in req) && !("tool_choice" in req));
let threw = false; try { buildChatRequest(agent, []); } catch { threw = true; }
console.assert(threw, "no request without a user message");
const allow = (p) => p.startsWith("public/");
console.assert(validateProposal({ summary: "Add pets add-on", files: [{ path: "public/data/rates.json", content: "{}" }] }, allow).length === 0);
console.assert(validateProposal({ summary: "x", files: [{ path: "netlify.toml", content: "sk-ant-123" }] }, allow).length === 2);
console.log("chat-request OK:", JSON.stringify({ model: req.model, effort: req.output_config.effort, tools: req.tools.map((t) => t.name) }));

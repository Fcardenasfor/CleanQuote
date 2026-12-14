// Anthropic Messages API mock (Kit): POST /v1/messages streams real-format SSE. Tests/e2e only.
// Script (by the last user *text*): [[propose]] → tool_use propose_change docs/mock-change.md, then text after the
// tool_result; [[read]] → tool_use read_file public/data/rates.json; [[forbidden]] → propose netlify.toml;
// [[refuse]] → stop_reason refusal; [[long]] → stop_reason max_tokens; [[error]] → mid-stream error event;
// [[loop]] → read_file on every round; otherwise "Hello from <model>.". 401 without x-api-key.
import http from "node:http";
import { pathToFileURL } from "node:url";

const sse = (res, type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);

function lastUserText(messages) {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m.role !== "user") continue;
    if (typeof m.content === "string") return m.content;
    const t = m.content.filter((b) => b.type === "text").map((b) => b.text).join("\n");
    if (t) return t;
  }
  return "";
}

function plan(body) {
  const msgs = body.messages ?? [];
  const last = msgs[msgs.length - 1];
  const afterTool = Array.isArray(last?.content) && last.content.some((b) => b.type === "tool_result");
  const text = lastUserText(msgs);
  const toolRounds = msgs.filter((m) => m.role === "user" && Array.isArray(m.content) && m.content.some((b) => b.type === "tool_result")).length;
  if (text.includes("[[loop]]")) return { tool: { name: "read_file", input: { path: "public/data/rates.json" } }, text: `Round ${toolRounds + 1}. ` };
  if (afterTool) {
    const r = last.content.find((b) => b.type === "tool_result");
    const c = typeof r.content === "string" ? r.content : JSON.stringify(r.content);
    return { text: r.is_error ? `The tool reported a problem: ${c.slice(0, 200)}` : `Done. ${c.slice(0, 80)}` };
  }
  if (text.includes("[[propose]]")) return { text: "I'll propose a change. ", tool: { name: "propose_change", input: { summary: "Add mock change note", files: [{ path: "docs/mock-change.md", content: "# Mock change\n\nProposed by the anthropic mock.\n" }] } } };
  if (text.includes("[[forbidden]]")) return { text: "Trying a protected file. ", tool: { name: "propose_change", input: { summary: "Edit netlify.toml", files: [{ path: "netlify.toml", content: "[build]\n" }] } } };
  if (text.includes("[[read]]")) return { text: "Let me read the rates. ", tool: { name: "read_file", input: { path: "public/data/rates.json" } } };
  if (text.includes("[[refuse]]")) return { text: "", stop: "refusal" };
  if (text.includes("[[long]]")) return { text: "This reply is cut", stop: "max_tokens" };
  if (text.includes("[[error]]")) return { text: "Partial ", error: true };
  return { text: `Hello from ${body.model}.` };
}

export async function start(port = 0) {
  const requests = [];
  let n = 0;
  const server = http.createServer(async (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "*");
    if (req.method === "OPTIONS") return res.writeHead(204).end();
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString("utf8");
    const url = new URL(req.url, "http://x");
    if (url.pathname === "/__mock/requests") return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(requests));
    if (url.pathname === "/__mock/reset" && req.method === "POST") { requests.length = 0; return res.writeHead(204).end(); }
    if (url.pathname !== "/v1/messages" || req.method !== "POST") return res.writeHead(404, { "content-type": "application/json" }).end(JSON.stringify({ type: "error", error: { type: "not_found_error", message: "Not found" } }));
    let body;
    try { body = JSON.parse(raw); } catch { body = null; }
    requests.push({ headers: { "x-api-key": req.headers["x-api-key"] ? "(set)" : null, "anthropic-version": req.headers["anthropic-version"] ?? null }, body });
    if (!req.headers["x-api-key"]) return res.writeHead(401, { "content-type": "application/json" }).end(JSON.stringify({ type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } }));
    if (!body?.model || !Array.isArray(body.messages) || !body.stream) return res.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "bad request" } }));
    const p = plan(body);
    const id = `msg_mock_${++n}`;
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
    sse(res, "message_start", { message: { id, type: "message", role: "assistant", model: body.model, content: [], stop_reason: null, usage: { input_tokens: 25, cache_creation_input_tokens: 0, cache_read_input_tokens: 100, output_tokens: 1 } } });
    sse(res, "ping", {});
    let idx = 0;
    // adaptive thinking block (display omitted) that must be passed back unchanged on tool rounds
    sse(res, "content_block_start", { index: idx, content_block: { type: "thinking", thinking: "", signature: "" } });
    sse(res, "content_block_delta", { index: idx, delta: { type: "signature_delta", signature: `sig-${id}` } });
    sse(res, "content_block_stop", { index: idx++ });
    if (p.text) {
      sse(res, "content_block_start", { index: idx, content_block: { type: "text", text: "" } });
      const parts = p.text.match(/.{1,12}/gs) ?? [];
      for (const t of parts) { sse(res, "content_block_delta", { index: idx, delta: { type: "text_delta", text: t } }); await new Promise((r) => setTimeout(r, 2)); }
      if (p.error) { sse(res, "error", { error: { type: "overloaded_error", message: "Overloaded" } }); return res.end(); }
      sse(res, "content_block_stop", { index: idx++ });
    }
    let stop = p.stop ?? "end_turn";
    if (p.tool) {
      const json = JSON.stringify(p.tool.input);
      sse(res, "content_block_start", { index: idx, content_block: { type: "tool_use", id: `toolu_mock_${n}`, name: p.tool.name, input: {} } });
      for (let i = 0; i < json.length; i += 20) sse(res, "content_block_delta", { index: idx, delta: { type: "input_json_delta", partial_json: json.slice(i, i + 20) } });
      sse(res, "content_block_stop", { index: idx++ });
      stop = "tool_use";
    }
    sse(res, "message_delta", { delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 12 } });
    sse(res, "message_stop", {});
    res.end();
  });
  await new Promise((r) => server.listen(port, "127.0.0.1", r));
  const url = `http://127.0.0.1:${server.address().port}`;
  return { url, requests, close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); }) };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const m = await start(Number(process.env.PORT) || 9103);
  console.log(`anthropic-mock on ${m.url}`);
}

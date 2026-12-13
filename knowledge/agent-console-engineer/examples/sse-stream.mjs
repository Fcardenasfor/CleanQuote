// Pipe streamed text to the browser as SSE lines from a Netlify Function, and read it on the client.
// The fake stream stands in for client.messages.stream(...) (same .on("text") / .finalMessage() shape).
// Run: node sse-stream.mjs
function fakeClaudeStream(chunks) {
  const handlers = [];
  return {
    on(evt, fn) { if (evt === "text") handlers.push(fn); return this; },
    async finalMessage() {
      for (const c of chunks) { await new Promise((r) => setTimeout(r, 5)); handlers.forEach((h) => h(c)); }
      return { stop_reason: "end_turn", content: [{ type: "text", text: chunks.join("") }] };
    },
  };
}

export function sseResponse(stream, onFinal) {
  const enc = new TextEncoder();
  const body = new ReadableStream({
    async start(ctrl) {
      const send = (obj) => ctrl.enqueue(enc.encode(`data: ${JSON.stringify(obj)}\n\n`));
      stream.on("text", (t) => send({ t }));
      try {
        const final = await stream.finalMessage();
        send({ done: true, stop: final.stop_reason, ...(await onFinal?.(final)) });
      } catch (e) {
        send({ error: "The agent could not answer. Try again." });   // never forward raw upstream errors
      }
      ctrl.close();
    },
  });
  return new Response(body, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-store" } });
}

// Browser side (also works in Node): read SSE lines from a POST response.
export async function readSse(res, onEvent) {
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value;
    let i;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 2);
      if (line.startsWith("data: ")) onEvent(JSON.parse(line.slice(6)));
    }
  }
}

// --- self-check ---
const res = sseResponse(fakeClaudeStream(["Deep cleans ", "cost about ", "1.6× standard."]), async () => ({ proposals: [] }));
let text = "", last;
await readSse(res, (e) => { if (e.t) text += e.t; last = e; });
console.assert(text === "Deep cleans cost about 1.6× standard." && last.done && last.stop === "end_turn");
console.log("sse-stream OK:", JSON.stringify(text), last);

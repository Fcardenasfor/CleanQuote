// Agent Console (Kit): gate, agent list, streamed chat, proposals with diff + Approve/Reject.
// All agent/user/file text is rendered with textContent / DOM nodes, never innerHTML.
import { authFetch, getUser, onAuthChange, signOut, initNavAccount } from "/js/auth.js";
import { renderDiff } from "/js/diff.js";

const $ = (id) => document.getElementById(id);
const MAX_HISTORY = 10;
const MAX_CHARS = 20_000;

const state = { agents: [], current: null, histories: new Map(), busy: false, proposal: null };

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text != null) e.textContent = text;
  return e;
}

async function readError(res) {
  try {
    const j = await res.json();
    if (j?.error?.message) return j.error;
  } catch { /* not JSON */ }
  return { code: "INTERNAL", message: `Request failed (${res.status}).` };
}

function retryText(res) {
  const s = Number(res.headers.get("Retry-After"));
  if (!s) return "";
  return s >= 3600 ? ` Try again in about ${Math.ceil(s / 3600)} h.` : ` Try again in about ${Math.max(1, Math.ceil(s / 60))} min.`;
}

// ---------- gate ----------
function showGate(message) {
  $("console-app").hidden = true;
  $("console-gate").hidden = false;
  $("console-gate-message").textContent = message;
}

async function init() {
  initNavAccount?.().catch(() => {});
  let res;
  try { res = await authFetch("/api/me"); } catch { return showGate("The console can't be reached right now. Check your connection and reload."); }
  if (res.status === 401) return showGate("Sign in to use the Agent Console");
  if (res.status === 403) return showGate("Your account doesn't have console access");
  if (!res.ok) return showGate("The console is unavailable right now. Try again in a few minutes.");
  const me = await res.json();
  $("console-gate").hidden = true;
  $("console-app").hidden = false;
  $("user-email").textContent = me.email || (await getUser())?.email || "";
  $("signout-btn").addEventListener("click", async () => {
    await signOut().catch(() => {});
    location.assign("/account/login/");
  });
  onAuthChange((event) => { if (event === "SIGNED_OUT") showGate("Sign in to use the Agent Console"); });
  $("chat-log").tabIndex = 0; // scrollable region must be keyboard-reachable
  $("chat-form").addEventListener("submit", onSend);
  $("chat-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); $("chat-form").requestSubmit(); }
  });
  $("proposals-refresh-btn").addEventListener("click", loadProposals);
  $("proposal-approve-btn").addEventListener("click", () => decide("approve"));
  $("proposal-reject-btn").addEventListener("click", () => decide("reject"));
  setChatEnabled(false);
  await Promise.all([loadAgents(), loadProposals()]);
}

// ---------- agents ----------
async function loadAgents() {
  const list = $("agent-list-items");
  list.replaceChildren(el("li", "status-text", "Loading agents…"));
  let res;
  try { res = await authFetch("/api/agents"); } catch { res = null; }
  if (!res?.ok) {
    list.replaceChildren(el("li", "error-text", res ? (await readError(res)).message : "Couldn't load agents."));
    return;
  }
  state.agents = (await res.json()).agents ?? [];
  list.replaceChildren();
  for (const a of state.agents) {
    const li = el("li", "agent-card card");
    li.dataset.agent = a.name;
    const btn = el("button", "agent-select");
    btn.type = "button";
    btn.setAttribute("aria-pressed", "false");
    btn.append(
      el("span", "agent-display-name", a.displayName),
      el("span", "agent-name", a.name),
      el("span", "agent-model", `${a.model} · ${a.modelId}`),
      el("span", "agent-personality", a.personality),
    );
    btn.addEventListener("click", () => selectAgent(a.name));
    const det = el("details", "agent-knowledge");
    det.append(el("summary", null, `Knowledge (${a.knowledgeFiles.length} file${a.knowledgeFiles.length === 1 ? "" : "s"})`));
    const ul = el("ul");
    for (const f of a.knowledgeFiles) ul.append(el("li", null, f));
    if (!a.knowledgeFiles.length) ul.append(el("li", null, "No knowledge files"));
    det.append(ul);
    li.append(btn, det);
    list.append(li);
  }
}

function selectAgent(name) {
  const a = state.agents.find((x) => x.name === name);
  if (!a || state.busy) return;
  state.current = a;
  for (const b of document.querySelectorAll("#agent-list-items .agent-select")) {
    b.setAttribute("aria-pressed", String(b.closest(".agent-card")?.dataset.agent === name));
  }
  $("chat-agent-name").textContent = `Chat with ${a.displayName} (${a.name})`;
  const log = $("chat-log");
  log.replaceChildren();
  for (const m of history(a.name)) addMsg(m.role === "user" ? "msg-user" : "msg-assistant", m.content);
  setChatEnabled(true);
  $("chat-status").textContent = `${a.displayName} runs on ${a.modelId}. Each message is one paid Claude call.`;
  $("chat-input").focus();
}

const history = (name) => {
  if (!state.histories.has(name)) state.histories.set(name, []);
  return state.histories.get(name);
};

function setChatEnabled(on) {
  $("chat-input").disabled = !on;
  $("chat-send-btn").disabled = !on;
}

// ---------- chat ----------
function addMsg(cls, text) {
  const d = el("div", `msg ${cls}`, text);
  $("chat-log").append(d);
  d.scrollIntoView?.({ block: "end" });
  return d;
}

/** Last ≤10 turns, starting with user, ≤20 000 chars. */
function trimHistory(h) {
  let msgs = h.slice(-MAX_HISTORY);
  const size = (arr) => arr.reduce((n, m) => n + m.content.length, 0);
  while (msgs.length > 1 && (msgs[0].role !== "user" || size(msgs) > MAX_CHARS)) msgs = msgs.slice(1);
  return msgs;
}

async function onSend(e) {
  e.preventDefault();
  const a = state.current;
  const input = $("chat-input");
  const text = input.value.trim();
  if (!a || !text || state.busy) return;
  if (text.length > MAX_CHARS) { $("chat-status").textContent = `Messages are limited to ${MAX_CHARS} characters.`; return; }
  const h = history(a.name);
  h.push({ role: "user", content: text });
  addMsg("msg-user", text);
  input.value = "";
  state.busy = true;
  setChatEnabled(false);
  $("chat-status").textContent = `${a.displayName} is replying…`;
  let reply = "";
  let bubble = null;
  let ok = false;
  try {
    const res = await authFetch("/api/agent/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ agent: a.name, messages: trimHistory(h) }),
    });
    if (!res.ok || !res.body) {
      const err = await readError(res);
      addMsg("msg-error", err.message + (res.status === 429 ? retryText(res) : ""));
      if (res.status === 401 || res.status === 403) showGate(res.status === 401 ? "Sign in to use the Agent Console" : "Your account doesn't have console access");
    } else {
      await readSse(res, (ev) => {
        if (ev.type === "text") {
          bubble ??= addMsg("msg-assistant", "");
          reply += ev.text;
          bubble.textContent = reply;
        } else if (ev.type === "tool") {
          bubble = null; // next text starts a new bubble below the status line
          addMsg("msg-tool", ev.name === "read_file" ? `Reading ${ev.path ?? "a file"}…` : `Preparing a proposed change${ev.path ? ` (${ev.path}…)` : ""}…`);
        } else if (ev.type === "proposal") {
          addMsg("msg-tool", `Proposal saved: “${ev.proposal.summary}” (${ev.proposal.files.length} file${ev.proposal.files.length === 1 ? "" : "s"}). Review it under Proposals.`);
          loadProposals(ev.proposal.id);
        } else if (ev.type === "done") {
          ok = true;
          const notes = {
            max_tokens: "The reply hit the length limit and was cut off.",
            refusal: "The agent declined this request.",
            tool_limit: "Stopped after the maximum number of tool steps.",
            time_limit: "Stopped at the time limit.",
          };
          if (notes[ev.stopReason]) addMsg("msg-error", notes[ev.stopReason]);
          $("chat-status").textContent = `Done · ${ev.usage?.inputTokens ?? 0} in / ${ev.usage?.outputTokens ?? 0} out tokens`;
        } else if (ev.type === "error") {
          addMsg("msg-error", ev.message || "The agent could not answer. Try again.");
        }
      });
    }
  } catch {
    addMsg("msg-error", "The connection was interrupted. Try again.");
  } finally {
    if (ok && reply.trim()) h.push({ role: "assistant", content: reply });
    else if (ok) h.push({ role: "assistant", content: "(no text reply)" });
    else h.pop(); // keep history alternating; the failed message stays visible in the log only
    if (!ok && !$("chat-status").textContent.startsWith("Done")) $("chat-status").textContent = "";
    state.busy = false;
    setChatEnabled(true);
  }
}

/** Reads `data: <json>\n\n` events from a fetch Response body. */
export async function readSse(res, onEvent) {
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (value) buf += value;
    let i;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const chunk = buf.slice(0, i);
      buf = buf.slice(i + 2);
      for (const line of chunk.split("\n")) {
        if (!line.startsWith("data:")) continue;
        try { onEvent(JSON.parse(line.slice(5).trim())); } catch { /* ignore malformed line */ }
      }
    }
    if (done) break;
  }
}

// ---------- proposals ----------
const STATUS_LABEL = { pending: "Pending", approving: "Approving", approved: "Approved", rejected: "Rejected", stale: "Stale", failed: "Failed", expired: "Expired" };

async function loadProposals(openId) {
  const list = $("proposal-list");
  let res;
  try { res = await authFetch("/api/proposals?status=all"); } catch { res = null; }
  if (!res?.ok) {
    list.replaceChildren(el("li", "error-text", res ? (await readError(res)).message : "Couldn't load proposals."));
    return;
  }
  const { proposals } = await res.json();
  list.replaceChildren();
  if (!proposals.length) list.append(el("li", "status-text", "No proposals yet. Ask an agent to propose a change."));
  for (const p of proposals) {
    const li = el("li", "proposal-item");
    li.dataset.id = p.id;
    li.dataset.status = p.status;
    const btn = el("button", null, `${p.summary} — ${p.agent} · ${STATUS_LABEL[p.status] ?? p.status} · ${new Date(p.createdAt).toLocaleString()}`);
    btn.type = "button";
    btn.addEventListener("click", () => openProposal(p.id));
    li.append(btn);
    list.append(li);
  }
  if (typeof openId === "string") openProposal(openId);
}

async function openProposal(id) {
  const detail = $("proposal-detail");
  $("proposal-result").textContent = "";
  let res;
  try { res = await authFetch(`/api/proposals/${encodeURIComponent(id)}`); } catch { res = null; }
  if (!res?.ok) { $("proposal-result").textContent = res ? (await readError(res)).message : "Couldn't load the proposal."; return; }
  const { proposal: p } = await res.json();
  state.proposal = p;
  detail.hidden = false;
  showProposal(p);
  $("proposal-summary").focus?.();
}

function showProposal(p) {
  $("proposal-summary").textContent = p.summary;
  const meta = `${p.agent} · ${STATUS_LABEL[p.status] ?? p.status} · ${new Date(p.createdAt).toLocaleString()} · ${p.files.length} file${p.files.length === 1 ? "" : "s"}`
    + (p.decidedBy ? ` · decided by ${p.decidedBy}` : "") + (p.error ? ` · ${p.error}` : "");
  $("proposal-meta").textContent = meta;
  renderDiff($("proposal-diff"), p.files);
  $("proposal-warnings").textContent = p.warnings?.length ? `Check before approving: ${p.warnings.join("; ")}` : "";
  const pending = p.status === "pending";
  $("proposal-approve-btn").disabled = !pending;
  $("proposal-reject-btn").disabled = !pending;
  if (p.commitSha) showCommit(p);
}

function showCommit(p) {
  const out = $("proposal-result");
  out.replaceChildren(document.createTextNode(`Committed ${p.commitSha.slice(0, 7)} to main. Netlify will redeploy from this push. `));
  if (typeof p.commitUrl === "string" && p.commitUrl.startsWith("https://github.com/")) {
    const a = el("a", null, "View commit");
    a.href = p.commitUrl;
    a.rel = "noopener";
    a.target = "_blank";
    out.append(a);
  }
}

async function decide(action) {
  const p = state.proposal;
  if (!p || p.status !== "pending") return;
  const approve = $("proposal-approve-btn"), reject = $("proposal-reject-btn"), out = $("proposal-result");
  approve.disabled = reject.disabled = true;
  out.textContent = action === "approve" ? "Committing to main…" : "Rejecting…";
  let res;
  try {
    res = await authFetch(`/api/proposals/${encodeURIComponent(p.id)}/${action}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
    });
  } catch {
    out.textContent = "The request didn't reach the server. Check your connection and try again.";
    approve.disabled = reject.disabled = false;
    return;
  }
  const body = await res.json().catch(() => ({}));
  if (body.proposal) { state.proposal = body.proposal; showProposal(body.proposal); }
  if (res.ok) {
    if (action === "reject") out.textContent = "Proposal rejected. Nothing was committed.";
  } else {
    const msgs = {
      STALE: "These files changed on main since the agent proposed this. Nothing was committed; ask the agent to redo it.",
      NOT_PENDING: "This proposal is no longer pending.",
      PATH_NOT_ALLOWED: body.error?.message,
      RATE_LIMITED: "Too many approvals for now." + retryText(res),
    };
    out.textContent = msgs[body.error?.code] || body.error?.message || `Request failed (${res.status}).`;
    if (!body.proposal && res.status !== 409) approve.disabled = reject.disabled = state.proposal.status !== "pending";
  }
  loadProposals();
}

if (typeof document !== "undefined" && document.body?.dataset.page === "console") init();

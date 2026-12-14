// Line diff + safe DOM rendering for proposal review (Kit). Never uses innerHTML: all file text goes through textContent.

const MAX_CELLS = 4_000_000; // LCS table budget; larger changes fall back to "replace the middle block"

function splitLines(text) {
  if (text == null || text === "") return [];
  const lines = String(text).split("\n");
  if (lines[lines.length - 1] === "") lines.pop();
  return lines;
}

/** Returns [{ type: "ctx"|"add"|"del", oldNo: number|null, newNo: number|null, text }]. oldText null = new file. */
export function lineDiff(oldText, newText) {
  const a = splitLines(oldText);
  const b = splitLines(newText);
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length, endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; }
  const ops = [];
  for (let i = 0; i < start; i++) ops.push(["ctx", i, i]);
  const n = endA - start, m = endB - start;
  if (n > 0 && m > 0 && (n + 1) * (m + 1) <= MAX_CELLS) {
    // LCS lengths from the end so we can walk forward.
    const w = m + 1;
    const dp = new Uint32Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i * w + j] = a[start + i] === b[start + j] ? dp[(i + 1) * w + j + 1] + 1 : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
      }
    }
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (a[start + i] === b[start + j]) { ops.push(["ctx", start + i, start + j]); i++; j++; }
      else if (dp[(i + 1) * w + j] >= dp[i * w + j + 1]) { ops.push(["del", start + i, null]); i++; }
      else { ops.push(["add", null, start + j]); j++; }
    }
    for (; i < n; i++) ops.push(["del", start + i, null]);
    for (; j < m; j++) ops.push(["add", null, start + j]);
  } else {
    for (let i = start; i < endA; i++) ops.push(["del", i, null]);
    for (let j = start; j < endB; j++) ops.push(["add", null, j]);
  }
  for (let k = 0; k < a.length - endA; k++) ops.push(["ctx", endA + k, endB + k]);
  return ops.map(([type, ai, bi]) => ({
    type,
    oldNo: ai == null ? null : ai + 1,
    newNo: bi == null ? null : bi + 1,
    text: type === "add" ? b[bi] : a[ai],
  }));
}

/** Groups diff rows into hunks with `context` lines around changes; returns rows plus { type: "skip", count } markers. */
export function hunks(rows, context = 3) {
  const keep = new Array(rows.length).fill(false);
  rows.forEach((r, i) => {
    if (r.type !== "ctx") for (let k = Math.max(0, i - context); k <= Math.min(rows.length - 1, i + context); k++) keep[k] = true;
  });
  const out = [];
  let skipped = 0;
  rows.forEach((r, i) => {
    if (keep[i]) {
      if (skipped) { out.push({ type: "skip", count: skipped }); skipped = 0; }
      out.push(r);
    } else skipped++;
  });
  if (skipped) out.push({ type: "skip", count: skipped });
  return out;
}

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text != null) e.textContent = text;
  return e;
}

/** Renders `.diff-file > h4.diff-path + table.diff` for each { path, content, oldContent } into container. */
export function renderDiff(container, files) {
  container.replaceChildren();
  for (const f of files) {
    const rows = lineDiff(f.oldContent, f.content);
    const added = rows.filter((r) => r.type === "add").length;
    const removed = rows.filter((r) => r.type === "del").length;
    const wrap = el("div", "diff-file");
    // Scrollable on narrow screens: make it keyboard-reachable and named.
    wrap.tabIndex = 0;
    wrap.setAttribute("role", "region");
    wrap.setAttribute("aria-label", `Diff of ${f.path}`);
    wrap.append(el("h4", "diff-path", `${f.path}${f.oldContent == null ? " (new file)" : ""} · +${added} −${removed}`));
    const table = el("table", "diff");
    const caption = el("caption", "visually-hidden", `Changes to ${f.path}: ${added} lines added, ${removed} lines removed`);
    table.append(caption);
    const tbody = el("tbody");
    const shown = hunks(rows);
    if (!shown.length) {
      const tr = el("tr", "diff-ctx");
      tr.append(el("td", "diff-ln-old"), el("td", "diff-ln-new"), el("td", "diff-code", "(no changes)"));
      tbody.append(tr);
    }
    for (const r of shown) {
      if (r.type === "skip") {
        const tr = el("tr", "diff-ctx diff-skip");
        tr.append(el("td", "diff-ln-old", "…"), el("td", "diff-ln-new", "…"), el("td", "diff-code", `${r.count} unchanged line${r.count === 1 ? "" : "s"}`));
        tbody.append(tr);
        continue;
      }
      const tr = el("tr", `diff-${r.type}`);
      const sign = r.type === "add" ? "+ " : r.type === "del" ? "- " : "  ";
      const code = el("td", "diff-code", sign + r.text);
      if (r.type !== "ctx") code.setAttribute("aria-label", `${r.type === "add" ? "Added" : "Removed"}: ${r.text}`);
      tr.append(el("td", "diff-ln-old", r.oldNo == null ? "" : String(r.oldNo)), el("td", "diff-ln-new", r.newNo == null ? "" : String(r.newNo)), code);
      tbody.append(tr);
    }
    table.append(tbody);
    wrap.append(table);
    container.append(wrap);
  }
}

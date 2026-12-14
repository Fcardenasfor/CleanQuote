#!/usr/bin/env node
// Build step (Kit): parse .claude/agents/*.md and bundle each agent's knowledge/<name>/ text
// into shared/generated/agents.json (git-ignored). No network, no Claude calls.
import { readFile, readdir, writeFile, mkdir, access } from "node:fs/promises";
import { join, relative, dirname, extname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const KNOWLEDGE_CAP = 60_000;
const SKIP = new Set(["node_modules", "package-lock.json"]);
const TEXT_EXT = new Set([".md", ".mjs", ".js", ".ts", ".mts", ".json", ".txt", ".sh", ".sql", ".html", ".css", ".toml", ".yml", ".yaml", ".svg"]);

/** Minimal YAML front-matter parser: `key: value`, quoted strings, and `- item` lists. */
export function parseFrontMatter(src) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(src);
  if (!m) return { meta: {}, body: src };
  const meta = {};
  let listKey = null;
  for (const raw of m[1].split(/\r?\n/)) {
    const line = raw.replace(/\s+$/, "");
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const item = /^\s+-\s+(.*)$/.exec(line);
    if (item && listKey) { meta[listKey].push(unquote(item[1])); continue; }
    const kv = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
    if (!kv) continue;
    if (kv[2] === "") { listKey = kv[1]; meta[kv[1]] = []; }
    else { listKey = null; meta[kv[1]] = unquote(kv[2]); }
  }
  return { meta, body: src.slice(m[0].length) };
}

function unquote(v) {
  v = v.trim();
  if (v.startsWith('"') && v.endsWith('"')) { try { return JSON.parse(v); } catch { return v.slice(1, -1); } }
  if (v.startsWith("'") && v.endsWith("'")) return v.slice(1, -1).replace(/''/g, "'");
  return v.replace(/\s+#.*$/, "");
}

/** "## Who you are" first paragraph → { displayName, personality }. */
export function parsePersona(body, fallback) {
  const name = /Your name is \*\*([^*]+)\*\*/.exec(body)?.[1]?.trim() ?? "";
  const sec = /^##\s+Who you are\s*\n+([\s\S]*?)(?:\n\s*\n|\n##|$)/m.exec(body);
  let personality = "";
  if (sec) {
    personality = sec[1].split("\n").filter((l) => !/^You run on\b/.test(l.trim())).join(" ")
      .replace(/Your name is \*\*[^*]+\*\*\.?\s*/, "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
  }
  return { displayName: name, personality: personality || fallback };
}

async function listFiles(dir) {
  let entries;
  try { entries = await readdir(dir, { withFileTypes: true }); } catch { return []; }
  const out = [];
  for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (e.name.startsWith(".") || SKIP.has(e.name)) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await listFiles(p)));
    else if (e.isFile() && TEXT_EXT.has(extname(e.name).toLowerCase())) out.push(p);
  }
  return out;
}

/** Joins "=== path ===\n<text>" sections, capped at `cap` chars with a truncation note. */
export function bundleKnowledge(parts, cap = KNOWLEDGE_CAP) {
  const full = parts.map(({ path, text }) => `=== ${path} ===\n${text.trimEnd()}`).join("\n\n");
  if (full.length <= cap) return full;
  const note = `\n\n[knowledge truncated: ${full.length} chars bundled, cap ${cap}]`;
  return full.slice(0, cap - note.length) + note;
}

export async function buildAgents(root = ROOT) {
  const { modelIdFor } = await loadModelMap(root);
  const dir = join(root, ".claude", "agents");
  const files = (await readdir(dir)).filter((f) => f.endsWith(".md")).sort();
  const agents = [];
  for (const f of files) {
    const src = await readFile(join(dir, f), "utf8");
    const { meta, body } = parseFrontMatter(src);
    const name = f.replace(/\.md$/, "");
    if (meta.name && meta.name !== name) console.warn(`build-agents: front-matter name "${meta.name}" != file name "${name}"; using file name`);
    const description = typeof meta.description === "string" ? meta.description : "";
    const { displayName, personality } = parsePersona(body, description);
    const knowledgeDir = `knowledge/${name}/`;
    const kFiles = (await listFiles(join(root, "knowledge", name))).map((p) => relative(root, p).split("\\").join("/"));
    const parts = [];
    for (const p of kFiles) parts.push({ path: p, text: await readFile(join(root, p), "utf8") });
    const model = typeof meta.model === "string" && meta.model ? meta.model : "inherit";
    agents.push({
      name, displayName: displayName || name, description, personality, model, modelId: modelIdFor(model),
      color: typeof meta.color === "string" && meta.color ? meta.color : null,
      file: `.claude/agents/${f}`, knowledgeDir, knowledgeFiles: kFiles,
      system: body.trim(), knowledge: bundleKnowledge(parts),
    });
  }
  return agents.sort((a, b) => a.name.localeCompare(b.name));
}

// shared/agents.ts imports the generated JSON, so make sure it exists before importing the model map.
async function loadModelMap(root) {
  const out = join(root, "shared", "generated", "agents.json");
  try { await access(out); } catch { await mkdir(dirname(out), { recursive: true }); await writeFile(out, "[]\n"); }
  return import(pathToFileURL(join(root, "shared", "agents.ts")).href);
}

async function main() {
  const agents = await buildAgents(ROOT);
  const out = join(ROOT, "shared", "generated", "agents.json");
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, JSON.stringify(agents, null, 1) + "\n");
  console.log(`build-agents: ${agents.length} agents → ${relative(ROOT, out)}`);
  for (const a of agents) console.log(`  ${a.name} (${a.displayName}) ${a.modelId} knowledge=${a.knowledgeFiles.length} files/${a.knowledge.length} chars`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();

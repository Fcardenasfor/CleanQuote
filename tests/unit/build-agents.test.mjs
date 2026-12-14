import test from "node:test";
import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { buildAgents, parseFrontMatter, parsePersona, bundleKnowledge, KNOWLEDGE_CAP } from "../../scripts/build-agents.mjs";

const files = (await readdir(new URL("../../.claude/agents/", import.meta.url))).filter((f) => f.endsWith(".md"));
const agents = await buildAgents();

test("every .claude/agents/*.md is present with name, model, displayName, knowledgeFiles", () => {
  assert.equal(agents.length, files.length);
  for (const f of files) {
    const a = agents.find((x) => x.file === `.claude/agents/${f}`);
    assert.ok(a, f);
    assert.equal(a.name, f.replace(/\.md$/, ""));
    assert.match(a.displayName, /^[A-Z][a-z]+$/, `${a.name} displayName`);
    assert.ok(["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"].includes(a.modelId));
    assert.ok(a.personality.length > 10 && !a.personality.includes("**"));
    assert.equal(a.knowledgeDir, `knowledge/${a.name}/`);
    assert.ok(Array.isArray(a.knowledgeFiles) && a.knowledgeFiles.every((p) => p.startsWith(a.knowledgeDir) && !p.includes("node_modules")));
    assert.ok(a.system.includes("## Who you are"));
    assert.ok(a.knowledge.length <= KNOWLEDGE_CAP);
    if (a.knowledgeFiles.length) assert.ok(a.knowledge.startsWith(`=== ${a.knowledgeFiles[0]} ===\n`));
  }
  assert.deepEqual(agents.map((a) => a.name), [...agents.map((a) => a.name)].sort((x, y) => x.localeCompare(y)));
});

test("model map: opus/sonnet/haiku/inherit/unknown", async () => {
  const { modelIdFor } = await import("../../shared/agents.ts");
  assert.equal(modelIdFor("opus"), "claude-opus-5-5");
  assert.equal(modelIdFor("sonnet"), "claude-sonnet-5-5");
  assert.equal(modelIdFor("haiku"), "claude-haiku-5-5");
  assert.equal(modelIdFor("inherit"), "claude-opus-5-5");
  assert.equal(modelIdFor(undefined), "claude-opus-5-5");
  assert.equal(modelIdFor("gpt-x"), "claude-opus-5-5");
  assert.equal(modelIdFor("claude-haiku-5-5"), "claude-haiku-5-5");
  assert.equal(agents.find((a) => a.name === "agent-console-engineer").displayName, "Kit");
});

test("front matter, persona and knowledge cap parsing", () => {
  const { meta, body } = parseFrontMatter('---\nname: x\ndescription: "A \\u2192 B"\nmodel: haiku\nskills:\n  - a\n  - b\n---\n## Who you are\nYour name is **Zed**. Calm.\nYou run on **haiku** because: cheap.\n\nRest');
  assert.deepEqual(meta, { name: "x", description: "A → B", model: "haiku", skills: ["a", "b"] });
  assert.deepEqual(parsePersona(body, "fallback"), { displayName: "Zed", personality: "Calm." });
  assert.deepEqual(parsePersona("no section", "fallback"), { displayName: "", personality: "fallback" });
  const big = bundleKnowledge([{ path: "a.md", text: "x".repeat(70_000) }], 1000);
  assert.equal(big.length, 1000);
  assert.match(big, /knowledge truncated/);
});

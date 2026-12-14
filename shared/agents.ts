// Agent registry for the console (Kit). The model map lives here and only here.
// Generated data comes from scripts/build-agents.mjs (shared/generated/agents.json, git-ignored).
import data from "./generated/agents.json" with { type: "json" };

export type ModelId = "claude-opus-5-5" | "claude-sonnet-5-5" | "claude-haiku-5-5";

export type AgentPublic = {
  name: string;
  displayName: string;
  description: string;
  personality: string;
  model: string;
  modelId: ModelId;
  color: string | null;
  file: string;
  knowledgeDir: string;
  knowledgeFiles: string[];
};

export type AgentFull = AgentPublic & { system: string; knowledge: string };

export const MODEL_MAP: Record<string, ModelId> = {
  opus: "claude-opus-5-5",
  sonnet: "claude-sonnet-5-5",
  haiku: "claude-haiku-5-5",
};

/** opus/sonnet/haiku map to the current model; inherit, missing or unknown values fall back to Opus 5.5. */
export function modelIdFor(model: unknown): ModelId {
  const key = typeof model === "string" ? model.trim().toLowerCase() : "";
  if (key in MODEL_MAP) return MODEL_MAP[key];
  // A full, known id written in front matter is passed through; anything else is not trusted.
  const known = Object.values(MODEL_MAP) as string[];
  if (known.includes(key)) return key as ModelId;
  return "claude-opus-5-5";
}

const AGENTS: AgentFull[] = (Array.isArray(data) ? (data as AgentFull[]) : [])
  .slice()
  .sort((a, b) => a.name.localeCompare(b.name));

export function listAgents(): AgentPublic[] {
  return AGENTS.map(({ system: _s, knowledge: _k, ...pub }) => pub);
}

export function getAgent(name: unknown): AgentFull | null {
  if (typeof name !== "string") return null;
  return AGENTS.find((a) => a.name === name) ?? null;
}

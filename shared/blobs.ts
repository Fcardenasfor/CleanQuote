import { getStore } from "@netlify/blobs";

export type StoreName = "geocode-cache" | "ratelimit" | "proposals";
export interface Store {
  get(key: string, opts?: { type: "json" }): Promise<any | null>;
  setJSON(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
  list(opts?: { prefix?: string }): Promise<{ blobs: { key: string }[] }>;
}

const memory = new Map<string, Map<string, string>>();

function memoryStore(name: string): Store {
  const m = () => {
    if (!memory.has(name)) memory.set(name, new Map());
    return memory.get(name)!;
  };
  return {
    async get(key) { const v = m().get(key); return v === undefined ? null : JSON.parse(v); },
    async setJSON(key, value) { m().set(key, JSON.stringify(value)); },
    async delete(key) { m().delete(key); },
    async list(opts) {
      const prefix = opts?.prefix ?? "";
      return { blobs: [...m().keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })) };
    },
  };
}

export function store(name: StoreName): Store {
  // Test-only switch; ignored on the Netlify runtime (global `Netlify` exists there).
  if (process.env.CQ_BLOBS === "memory" && !(globalThis as any).Netlify) return memoryStore(name);
  const s = name === "proposals" ? getStore({ name, consistency: "strong" }) : getStore(name);
  return {
    get: (key) => s.get(key, { type: "json" }),
    setJSON: async (key, value) => { await s.setJSON(key, value); },
    delete: async (key) => { await s.delete(key); },
    list: async (opts) => {
      const r = await s.list(opts?.prefix ? { prefix: opts.prefix } : undefined);
      return { blobs: r.blobs.map((b) => ({ key: b.key })) };
    },
  };
}

export function resetMemoryStores(): void { memory.clear(); }

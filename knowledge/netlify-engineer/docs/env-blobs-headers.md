# Environment variables, Blobs and headers
Sources: https://docs.netlify.com/build/configure-builds/environment-variables/ · https://docs.netlify.com/build/functions/environment-variables/ · https://docs.netlify.com/build/data-and-storage/netlify-blobs/ · https://docs.netlify.com/manage/routing/headers/ · https://docs.netlify.com/build/configure-builds/file-based-configuration/ (read 2026-12-13)

**Environment variables**
- Set them in the Netlify UI (Project configuration → Environment variables), the CLI (`netlify env:set NAME value`) or the API. Each variable has **scopes** (Builds, Functions, Runtime, Post-processing) and per-context values (production, deploy previews, branch deploys, local).
- Mark secrets as **"Contains secret values"**: they are masked and restricted to the scopes that need them. Give `ANTHROPIC_API_KEY`, `GITHUB_TOKEN` the **Functions scope only**. `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` are public, not secret (D14); the Supabase secret key is never stored anywhere.
- In functions read with `Netlify.env.get("NAME")` (also `process.env.NAME`). Variables in `netlify.toml` are visible in the repo; never put secrets there.
- `netlify dev` injects site env vars locally after `netlify link`.

**Netlify Blobs**
- Built-in key/value and blob store; no setup or extra service. `import { getStore } from "@netlify/blobs"`.
- `const store = getStore("name")` (or `getStore({ name, consistency: "strong" })`). Methods: `set(key, value, { metadata })`, `setJSON(key, obj)`, `get(key, { type: "json" | "text" | "arrayBuffer" | "blob" | "stream" })`, `getWithMetadata`, `getMetadata`, `delete`, `list({ prefix })`.
- Default consistency is **eventual** (fast reads from the edge; writes can take up to ~60 s to show everywhere). Use **strong** where you read right after writing (proposals, jobs).
- Deploy-scoped stores (`getDeployStore`) are tied to one deploy; site-wide stores persist across deploys.

**Headers**
- In `netlify.toml`: `[[headers]] for = "/*"` + `[headers.values]` key/values, or a `_headers` file in the publish directory. Matching rules apply to static files and function responses served on those paths.
- Use them for CSP, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Content-Type` for the manifest, and `Cache-Control: no-cache` on `sw.js`.

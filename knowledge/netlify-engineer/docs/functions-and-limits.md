# Netlify Functions: API and limits
Sources: https://docs.netlify.com/build/functions/overview/ · https://docs.netlify.com/build/functions/configuration/ · https://docs.netlify.com/build/functions/background-functions/ · https://docs.netlify.com/build/functions/scheduled-functions/ (read 2026-12-13)

- A function is a file in `netlify/functions/` (e.g. `hello.mts`). Modern signature: `export default async (req: Request, context: Context) => Response`; route and method via `export const config: Config = { path: "/hello", method: "POST" }`. Path params come through `context.params` (`path: "/haiku/:topic"`).
- Alternative "Fetchable" form: `export default { fetch(req, context) {…}, config: {…} }`. A function can also subscribe to platform events (e.g. `deploySucceeded`).
- Functions are version-controlled and deployed with the site: immutable per deploy, available in Deploy Previews, instant rollback. Listed under the **Functions** tab.

**Default limits (from the configuration page, not configurable):**
| Setting | Value |
|---|---|
| Synchronous execution limit | **60 seconds** |
| Background execution limit | **15 minutes** |
| Streamed response payload | **20 MB** |
| Scheduled functions | **30 seconds** (use them to trigger background functions for longer work) |

- **Background functions:** run up to 15 minutes, separately; "don't need to complete before a visitor can take next steps". Naming: the file name ends in `-background`. The caller gets `202` and no function output, so write results to Blobs.
- Free plan: usage is credit-based. Check https://www.netlify.com/pricing/ and the Usage page; avoid scheduled or chatty functions that burn credits.

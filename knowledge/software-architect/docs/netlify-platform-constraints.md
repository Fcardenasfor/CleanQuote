# Platform constraints that shape the architecture
Sources: https://docs.netlify.com/build/functions/overview/ · https://docs.netlify.com/build/functions/configuration/ · https://docs.netlify.com/build/functions/background-functions/ · https://docs.netlify.com/build/functions/scheduled-functions/ · https://docs.netlify.com/build/data-and-storage/netlify-blobs/ (read 2026-12-13)

- A function is a file in `netlify/functions/` exporting `default async (req: Request, context: Context) => Response`, with `export const config = { path, method }` for routing. Functions deploy with the site: immutable per deploy, Deploy Previews, instant rollback.
- Limits (not configurable): **synchronous 60 s**, **background 15 min**, **streamed response 20 MB**; scheduled functions **30 s**.
- Background functions return `202` immediately and run separately; results must be written somewhere (Blobs) for the client to read.
- Netlify Blobs: key/value + blob store built into the platform (`@netlify/blobs`, `getStore(name)`), no separate service.
- Consequences for CleanQuote: no long-lived server, no in-memory shared state between invocations (use Blobs), keep each request short, put heavy agent work in a background function.

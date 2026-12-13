---
name: github-commits-api
description: "Commit approved Agent Console proposals to GitHub with a fine-grained token. Use when writing the approve flow or reviewing GitHub calls."
user-invocable: false
---

# github-commits-api

Shared by: agent-console-engineer, security-expert, netlify-engineer

- Token: **fine-grained PAT scoped to this one repository only**, permission **Contents: Read and write** (Metadata read is automatic), with an expiry. Stored as `GITHUB_TOKEN` (Functions-scoped secret). Never logged or returned.
- **Approve commits straight to `main`** (decision). The push triggers the Netlify production deploy.
- Headers: `Authorization: Bearer`, `Accept: application/vnd.github+json`, `X-GitHub-Api-Version: 2026-03-10` (current version in the GitHub docs), `User-Agent`.
- One file: `GET /repos/{o}/{r}/contents/{path}?ref=main` for `sha`, then `PUT` same URL with `{ message, content: base64, sha, branch: "main" }`. Sha mismatch (409/422) → proposal `stale`.
- Several files, one commit: `GET git/ref/heads/main` → `POST git/blobs` → `POST git/trees` (`base_tree`) → `POST git/commits` → `PATCH git/refs/heads/main` (no force).
- Commit message trailers: `Proposed-by: <agent> via CleanQuote Agent Console`.
- Re-check the path allow-list on approve, not only on propose.

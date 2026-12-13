# GitHub REST: file contents and commits
Sources: https://docs.github.com/en/rest/repos/contents · https://docs.github.com/en/rest/git/blobs · https://docs.github.com/en/rest/git/trees · https://docs.github.com/en/rest/git/commits · https://docs.github.com/en/rest/git/refs · https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens (read 2026-12-13)

Headers on every call: `Authorization: Bearer <fine-grained PAT>`, `Accept: application/vnd.github+json`, `X-GitHub-Api-Version: 2026-03-10` (current version in the docs), and a `User-Agent`.

**Get file:** `GET /repos/{owner}/{repo}/contents/{path}?ref=main` → JSON with `type: "file"`, `encoding: "base64"`, `content` (base64, may contain newlines), **`sha`** (blob SHA, needed to update). The JSON form returns content only for files up to 1 MB.

**Create or update file:** `PUT /repos/{owner}/{repo}/contents/{path}` with body `{ message, content: <base64>, sha: <current blob sha, required when updating>, branch: "main", committer?: {name,email} }`. Responses: 200 (updated), 201 (created), 404, 409 (conflict, e.g. sha mismatch), 422 (validation). One commit per call; the docs warn not to run it in parallel with other create/update/delete contents calls on the same repo, or they conflict.
Fine-grained token: **Contents: write** (plus Workflows: write only for `.github/workflows/` files).

**Multi-file atomic commit (Git Data API):**
1. `GET /repos/{o}/{r}/git/ref/heads/main` → `object.sha` (head commit)
2. `GET /repos/{o}/{r}/git/commits/{head}` → `tree.sha` (base tree)
3. `POST /repos/{o}/{r}/git/blobs` `{ content, encoding: "utf-8" }` → blob `sha` (per file)
4. `POST /repos/{o}/{r}/git/trees` `{ base_tree, tree: [{ path, mode: "100644", type: "blob", sha }] }` → tree `sha`
5. `POST /repos/{o}/{r}/git/commits` `{ message, tree, parents: [head] }` → commit `sha`
6. `PATCH /repos/{o}/{r}/git/refs/heads/main` `{ sha: commit, force: false }`. A 422 here means main moved: mark the proposal stale.

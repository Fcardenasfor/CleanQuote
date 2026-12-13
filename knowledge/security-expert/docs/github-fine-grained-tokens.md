# GitHub fine-grained personal access tokens
Sources: https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens · https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens · https://docs.github.com/en/rest/repos/contents (read 2026-12-13)

- Fine-grained PATs can be limited to **specific repositories** ("Only select repositories") and to specific permissions, and **must have an expiration**. Prefer them over classic tokens, which cover every repo the user can access.
- `PUT /repos/{owner}/{repo}/contents/{path}` (create/update file) needs the **"Contents" repository permission (write)**, plus **"Workflows" (write)** only when the file is under `.github/workflows/`. CleanQuote denies `.github/**` in the allow-list, so **Contents: Read and write** is enough. "Metadata: Read" is included automatically.
- The Git Data endpoints used for multi-file commits (blobs, trees, commits, refs) are also covered by the **Contents** permission.
- Store the token only in a secret, Functions-scoped env var; rotate before expiry; revoke immediately if leaked (GitHub secret scanning can detect `github_pat_` tokens pushed to repos).
- Current REST API version shown in the docs: `X-GitHub-Api-Version: 2026-03-10`.

# OWASP: session cookies and CSRF
Sources: https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html · https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html · https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html (read 2026-12-13)

Session cookies
- `Secure`: sent only over HTTPS. `HttpOnly`: not readable by scripts (protects confidentiality, does **not** stop XSS from making authenticated requests).
- `SameSite`: session cookies **must explicitly set `Strict` (preferred) or `Lax`**; never `None` without `Secure`; don't rely on browser defaults. SameSite is **defense in depth, not a replacement** for CSRF defenses.
- Prefer the `__Host-` prefix: `Set-Cookie: __Host-SessionID=<value>; Secure; HttpOnly; SameSite=Strict; Path=/` (requires `Secure`, `Path=/`, no `Domain`).
- Don't keep session tokens in `localStorage`; use `HttpOnly; Secure; SameSite=Strict` cookies or a BFF.
- Set expiry (idle + absolute), issue a new session ID on login, invalidate on logout.

CSRF
- SameSite=Strict may be sufficient on its own; add defense in depth: verify the `Origin` (or `Referer`) header against the expected origin, and/or require a custom request header on state-changing requests (cross-origin custom headers trigger a CORS preflight), or a synchronizer/double-submit token.
- Never change state with `GET`.

Password storage
- Store only a slow, salted hash. OWASP prefers Argon2id; **scrypt** is acceptable (e.g. N=2^17, r=8, p=1), or PBKDF2-HMAC-SHA256 with ≥600,000 iterations when FIPS is needed. Compare in constant time. Rate-limit login attempts.

## How this applies after D12 (Supabase Auth)
- The console no longer sets its own cookie or stores a password hash (`CONSOLE_PASSWORD_HASH`, `SESSION_SECRET` retired); Supabase Auth hashes passwords and issues JWTs. See `supabase-auth-security.md`.
- Functions authenticate with `Authorization: Bearer <access token>`. Browsers never attach that header automatically, so classic cookie-based CSRF does not apply; still check `Origin` on state-changing POSTs and never change state with `GET`.
- supabase-js keeps the session in `localStorage` (OWASP advises against this for session tokens): **XSS becomes the main risk**, so strict CSP, no `innerHTML`, no third-party scripts and a short access-token expiry (refresh token rotation) matter more than before.
- Login rate limiting is now Supabase's Auth rate limits (+ optional CAPTCHA); our own limits stay on chat/approve.

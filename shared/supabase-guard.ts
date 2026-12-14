// Server-side guard: verifies a Supabase access token (JWKS) and requires profiles.role = 'super_admin'.
// Uses only the publishable key + the caller's own token. Never a secret / service_role key.
import { createRemoteJWKSet, jwtVerify } from "jose";

type Jwks = ReturnType<typeof createRemoteJWKSet>;
export type GuardResult =
  | { ok: true; userId: string; email: string | null; role: "super_admin" }
  | { ok: false; response: Response };

const jwksCache = new Map<string, Jwks>(); // per SUPABASE_URL, reused across warm invocations

function getJwks(supabaseUrl: string): Jwks {
  let j = jwksCache.get(supabaseUrl);
  if (!j) {
    j = createRemoteJWKSet(new URL(`${supabaseUrl}/auth/v1/.well-known/jwks.json`));
    jwksCache.set(supabaseUrl, j);
  }
  return j;
}

function fail(status: number, code: string, message: string): { ok: false; response: Response } {
  return {
    ok: false,
    response: new Response(JSON.stringify({ error: { code, message } }), {
      status,
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
    }),
  };
}
const unauthorized = () => fail(401, "UNAUTHORIZED", "Sign in to continue.");

export async function requireSuperAdmin(
  req: Request,
  opts: { fetchImpl?: typeof fetch } = {},
): Promise<GuardResult> {
  const supabaseUrl = (process.env.SUPABASE_URL ?? "").replace(/\/+$/, "");
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY ?? "";
  if (!supabaseUrl || !publishableKey) return fail(503, "NOT_CONFIGURED", "Sign-in is not configured.");

  const m = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") ?? "");
  if (!m) return unauthorized();
  const token = m[1];

  let claims;
  try {
    ({ payload: claims } = await jwtVerify(token, getJwks(supabaseUrl), {
      issuer: `${supabaseUrl}/auth/v1`,
      audience: "authenticated",
      algorithms: ["ES256", "RS256"],
      requiredClaims: ["sub", "exp"],
    }));
  } catch (e) {
    // JWKS unreachable is an availability problem, not a bad token.
    const code = (e as { code?: string })?.code;
    if (code === "ERR_JWKS_TIMEOUT" || (e instanceof Error && e.name === "TypeError")) {
      return fail(503, "AUTH_UNAVAILABLE", "Sign-in is temporarily unavailable.");
    }
    return unauthorized();
  }
  if (claims.role !== "authenticated" || claims.is_anonymous === true || typeof claims.sub !== "string") {
    return unauthorized();
  }

  const doFetch = opts.fetchImpl ?? fetch;
  let rows: unknown;
  try {
    const res = await doFetch(
      `${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(claims.sub)}&select=role`,
      {
        headers: { apikey: publishableKey, Authorization: `Bearer ${token}`, Accept: "application/json" },
        signal: AbortSignal.timeout(8000),
      },
    );
    if (res.status === 401) return unauthorized();
    if (!res.ok) return fail(503, "AUTH_UNAVAILABLE", "Sign-in is temporarily unavailable.");
    rows = await res.json();
  } catch {
    return fail(503, "AUTH_UNAVAILABLE", "Sign-in is temporarily unavailable.");
  }
  const role = Array.isArray(rows) ? (rows[0] as { role?: string } | undefined)?.role : undefined;
  if (role !== "super_admin") return fail(403, "FORBIDDEN", "Your account doesn't have console access.");

  return {
    ok: true,
    userId: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    role: "super_admin",
  };
}

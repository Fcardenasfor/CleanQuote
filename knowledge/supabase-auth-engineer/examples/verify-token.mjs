// Server-side guard for every CleanQuote Netlify Function that needs super_admin.
// Verifies the Supabase access token (JWT) against the project's JWKS, then reads the role from
// public.profiles with the PUBLISHABLE key + the user's own token (RLS: user reads own row).
// Never uses the secret / service_role key. Env: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY.
// Run the self-test: node verify-token.mjs
import { createRemoteJWKSet, createLocalJWKSet, jwtVerify, generateKeyPair, exportJWK, SignJWT } from 'jose';

// Production: one cached remote JWKS per function instance (module scope, reused across warm invocations).
let remoteJwks;
export function prodJwks(supabaseUrl) {
  return (remoteJwks ??= createRemoteJWKSet(new URL(`${supabaseUrl}/auth/v1/.well-known/jwks.json`)));
}

const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

/**
 * @returns {Promise<{ ok: true, userId: string, role: string } | { ok: false, response: Response }>}
 */
export async function requireSuperAdmin(req, { supabaseUrl, publishableKey, jwks, fetchImpl = fetch }) {
  const m = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '');
  if (!m) return { ok: false, response: json(401, { error: 'unauthorized' }) };
  const token = m[1];

  let claims;
  try {
    ({ payload: claims } = await jwtVerify(token, jwks, {
      issuer: `${supabaseUrl}/auth/v1`,
      audience: 'authenticated',
      algorithms: ['ES256', 'RS256'], // asymmetric signing keys only
      requiredClaims: ['sub', 'exp'],
    }));
  } catch {
    return { ok: false, response: json(401, { error: 'unauthorized' }) }; // bad signature, expired, wrong iss/aud
  }
  if (claims.role !== 'authenticated' || claims.is_anonymous === true) {
    return { ok: false, response: json(401, { error: 'unauthorized' }) };
  }

  // Role lookup through the Data API as the user (RLS returns only their own row).
  const url = `${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(claims.sub)}&select=role`;
  let role;
  try {
    const res = await fetchImpl(url, {
      headers: { apikey: publishableKey, Authorization: `Bearer ${token}`, Accept: 'application/json' },
    });
    if (res.status === 401) return { ok: false, response: json(401, { error: 'unauthorized' }) };
    if (!res.ok) return { ok: false, response: json(503, { error: 'auth_unavailable' }) }; // fail closed
    role = (await res.json())[0]?.role;
  } catch {
    return { ok: false, response: json(503, { error: 'auth_unavailable' }) };
  }
  if (role !== 'super_admin') return { ok: false, response: json(403, { error: 'forbidden' }) };
  return { ok: true, userId: claims.sub, role };
}

// Usage in netlify/functions/agent-chat.mts:
//   const g = await requireSuperAdmin(req, { supabaseUrl: process.env.SUPABASE_URL,
//     publishableKey: process.env.SUPABASE_PUBLISHABLE_KEY, jwks: prodJwks(process.env.SUPABASE_URL) });
//   if (!g.ok) return g.response;

// ---------------- self-test (runs only when executed directly) ----------------
if (import.meta.url === `file://${process.argv[1]}`) {
  const SUPABASE_URL = 'https://abcdefghijklmnopqrst.supabase.co';
  const PUB = 'sb_publishable_test123';
  const ADMIN = 'aaaaaaaa-0000-4000-8000-000000000001';
  const USER = 'bbbbbbbb-0000-4000-8000-000000000002';

  const { publicKey, privateKey } = await generateKeyPair('ES256');
  const jwk = { ...(await exportJWK(publicKey)), kid: 'test-kid', alg: 'ES256', use: 'sig' };
  const jwks = createLocalJWKSet({ keys: [jwk] });
  const other = await generateKeyPair('ES256'); // attacker key, not in JWKS

  const sign = (claims, { key = privateKey, exp = '1h' } = {}) =>
    new SignJWT({ role: 'authenticated', aal: 'aal1', is_anonymous: false, ...claims })
      .setProtectedHeader({ alg: 'ES256', kid: 'test-kid' })
      .setIssuer(claims.iss ?? `${SUPABASE_URL}/auth/v1`).setAudience(claims.aud ?? 'authenticated')
      .setSubject(claims.sub).setIssuedAt().setExpirationTime(exp).sign(key);

  const calls = [];
  const roles = { [ADMIN]: 'super_admin', [USER]: 'user' };
  const mockFetch = async (url, init) => {
    calls.push({ url, headers: init.headers });
    const id = new URL(url).searchParams.get('id').replace(/^eq\./, '');
    return new Response(JSON.stringify(roles[id] ? [{ role: roles[id] }] : []), { status: 200 });
  };
  const opts = { supabaseUrl: SUPABASE_URL, publishableKey: PUB, jwks, fetchImpl: mockFetch };
  const req = (auth) => new Request('https://cleanquote.example/api/agent/chat', { method: 'POST', headers: auth ? { authorization: auth } : {} });
  const status = async (auth) => { const r = await requireSuperAdmin(req(auth), opts); return r.ok ? 200 : r.response.status; };

  console.assert(await status(null) === 401, 'missing header -> 401');
  console.assert(await status('Basic abc') === 401, 'non-Bearer -> 401');
  console.assert(await status('Bearer not.a.jwt') === 401, 'garbage token -> 401');
  console.assert(await status(`Bearer ${await sign({ sub: ADMIN }, { exp: Math.floor(Date.now() / 1000) - 60 })}`) === 401, 'expired -> 401');
  console.assert(await status(`Bearer ${await sign({ sub: ADMIN }, { key: other.privateKey })}`) === 401, 'wrong signing key -> 401');
  console.assert(await status(`Bearer ${await sign({ sub: ADMIN, aud: 'anon' })}`) === 401, 'wrong aud -> 401');
  console.assert(await status(`Bearer ${await sign({ sub: ADMIN, iss: 'https://evil.supabase.co/auth/v1' })}`) === 401, 'wrong iss -> 401');
  console.assert(await status(`Bearer ${await sign({ sub: ADMIN, is_anonymous: true })}`) === 401, 'anonymous user -> 401');
  console.assert(calls.length === 0, 'no role lookup before the token is valid');

  console.assert(await status(`Bearer ${await sign({ sub: USER })}`) === 403, "role 'user' -> 403");
  console.assert(await status(`Bearer ${await sign({ sub: 'cccccccc-0000-4000-8000-000000000003' })}`) === 403, 'no profile row -> 403');

  const adminToken = await sign({ sub: ADMIN });
  const ok = await requireSuperAdmin(req(`Bearer ${adminToken}`), opts);
  console.assert(ok.ok && ok.userId === ADMIN && ok.role === 'super_admin', 'super_admin -> allowed');
  const last = calls.at(-1);
  console.assert(last.url === `${SUPABASE_URL}/rest/v1/profiles?id=eq.${ADMIN}&select=role`, 'profiles URL', last.url);
  console.assert(last.headers.apikey === PUB && last.headers.Authorization === `Bearer ${adminToken}`, 'publishable key + user token headers');
  console.assert(!JSON.stringify(calls).includes('sb_secret_'), 'never a secret key');

  const down = await requireSuperAdmin(req(`Bearer ${adminToken}`), { ...opts, fetchImpl: async () => new Response('x', { status: 500 }) });
  console.assert(!down.ok && down.response.status === 503, 'profiles lookup failure fails closed (503)');

  console.log('verify-token OK');
}

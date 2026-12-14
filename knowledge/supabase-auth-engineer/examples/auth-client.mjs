// Browser-side auth flows for CleanQuote with @supabase/supabase-js, run in Node against a mocked fetch
// so we can assert the exact requests supabase-js sends. Nothing touches a real Supabase project.
// Run: node auth-client.mjs
import { createClient } from '@supabase/supabase-js';
import { generateKeyPair, exportJWK, SignJWT } from 'jose';

const SUPABASE_URL = 'https://abcdefghijklmnopqrst.supabase.co';
const PUBLISHABLE_KEY = 'sb_publishable_test123'; // the ONLY key the browser ever sees
const SITE = 'https://cleanquote.example';
const USER_ID = 'aaaaaaaa-0000-4000-8000-000000000001';

// Real ES256 key so getClaims() can verify locally via the (mocked) JWKS endpoint.
const { publicKey, privateKey } = await generateKeyPair('ES256');
const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'ES256', use: 'sig', key_ops: ['verify'] };
const accessToken = await new SignJWT({ role: 'authenticated', aal: 'aal1', session_id: 's1', email: 'owner@example.com', is_anonymous: false })
  .setProtectedHeader({ alg: 'ES256', kid: 'k1', typ: 'JWT' })
  .setIssuer(`${SUPABASE_URL}/auth/v1`).setAudience('authenticated').setSubject(USER_ID)
  .setIssuedAt().setExpirationTime('1h').sign(privateKey);
const user = { id: USER_ID, aud: 'authenticated', role: 'authenticated', email: 'owner@example.com', app_metadata: { provider: 'email' }, user_metadata: {} };
const session = { access_token: accessToken, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r1', user };

const calls = [];
async function mockFetch(input, init = {}) {
  const url = new URL(typeof input === 'string' ? input : input.url);
  const headers = new Headers(init.headers);
  const body = init.body ? JSON.parse(init.body) : undefined;
  calls.push({ method: init.method ?? 'GET', path: url.pathname, search: url.search, headers, body });
  const ok = (data) => new Response(JSON.stringify(data), { status: 200, headers: { 'content-type': 'application/json' } });
  switch (url.pathname) {
    case '/auth/v1/signup': return ok({ ...user, confirmation_sent_at: new Date().toISOString() }); // email confirmation ON: no session yet
    case '/auth/v1/token': return ok(session);
    case '/auth/v1/recover': return ok({});
    case '/auth/v1/user': return ok(user);
    case '/auth/v1/logout': return new Response(null, { status: 204 });
    case '/auth/v1/.well-known/jwks.json': return ok({ keys: [jwk] });
    case '/api/agent/chat': return ok({ reply: 'hi' });
    default: return new Response('{}', { status: 404 });
  }
}

const mem = new Map(); // stands in for localStorage
const supabase = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
  auth: {
    flowType: 'pkce',            // code exchange on return from email links / Google
    persistSession: true,
    autoRefreshToken: false,     // true in the browser; off here so Node exits
    detectSessionInUrl: false,   // true in the browser (handles ?code= on redirect)
    storage: { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) },
  },
  global: { fetch: mockFetch },
});
const last = () => calls.at(-1);

// 1. Sign up (email + password). Confirmation email links back to the Site URL / allowed redirect.
let r = await supabase.auth.signUp({ email: 'owner@example.com', password: 'correct horse battery', options: { emailRedirectTo: `${SITE}/account` } });
console.assert(!r.error && r.data.user?.id === USER_ID && r.data.session === null, 'signUp returns user, no session until confirmed', r.error);
console.assert(last().method === 'POST' && last().path === '/auth/v1/signup', 'signUp -> POST /auth/v1/signup');
console.assert(new URLSearchParams(last().search).get('redirect_to') === `${SITE}/account`, 'emailRedirectTo sent as redirect_to');
console.assert(last().body.email === 'owner@example.com' && last().body.password && last().body.code_challenge, 'signUp body has email, password, PKCE challenge');
console.assert(last().headers.get('apikey') === PUBLISHABLE_KEY, 'apikey header = publishable key');

// 2. Log in.
r = await supabase.auth.signInWithPassword({ email: 'owner@example.com', password: 'correct horse battery' });
console.assert(!r.error && r.data.session?.access_token === accessToken, 'signInWithPassword returns session', r.error);
console.assert(last().path === '/auth/v1/token' && last().search === '?grant_type=password', 'POST /auth/v1/token?grant_type=password');

const { data: { session: s } } = await supabase.auth.getSession(); // local read (storage), not verified
console.assert(s?.access_token === accessToken, 'getSession returns stored session');

// 3. getClaims(): verifies the JWT against /auth/v1/.well-known/jwks.json (asymmetric keys) -> no Auth round-trip.
const claims = await supabase.auth.getClaims();
console.assert(!claims.error && claims.data?.claims.sub === USER_ID, 'getClaims verified sub', claims.error);
console.assert(calls.some((c) => c.path === '/auth/v1/.well-known/jwks.json'), 'getClaims fetched JWKS');

// 4. Call a protected Netlify Function with the user's access token.
const res = await mockFetch(`${SITE}/api/agent/chat`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${s.access_token}`, 'content-type': 'application/json' },
  body: JSON.stringify({ message: 'hello' }),
});
console.assert(res.ok && last().headers.get('authorization') === `Bearer ${accessToken}`, 'Bearer token attached to /api/agent/chat');

// 5. Forgot password: email link -> PASSWORD_RECOVERY event in the browser -> updateUser({ password }).
r = await supabase.auth.resetPasswordForEmail('owner@example.com', { redirectTo: `${SITE}/account/update-password` });
console.assert(!r.error && last().path === '/auth/v1/recover', 'resetPasswordForEmail -> POST /auth/v1/recover');
console.assert(new URLSearchParams(last().search).get('redirect_to') === `${SITE}/account/update-password`, 'reset redirect_to');
const events = [];
const { data: sub } = supabase.auth.onAuthStateChange((event) => events.push(event)); // browser: if (event === 'PASSWORD_RECOVERY') show form
r = await supabase.auth.updateUser({ password: 'new long passphrase' });
console.assert(!r.error && last().method === 'PUT' && last().path === '/auth/v1/user' && last().body.password === 'new long passphrase', 'updateUser -> PUT /auth/v1/user');
console.assert(last().headers.get('authorization') === `Bearer ${accessToken}`, 'updateUser sends user token');

// 6. Continue with Google. In the browser this redirects; skipBrowserRedirect lets us inspect the URL.
r = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${SITE}/agents`, skipBrowserRedirect: true } });
const oauth = new URL(r.data.url);
console.assert(oauth.origin + oauth.pathname === `${SUPABASE_URL}/auth/v1/authorize`, 'OAuth -> /auth/v1/authorize', r.data.url);
console.assert(oauth.searchParams.get('provider') === 'google' && oauth.searchParams.get('redirect_to') === `${SITE}/agents`, 'provider + redirect_to');
console.assert(oauth.searchParams.get('code_challenge_method')?.toLowerCase() === 's256', 'PKCE S256 challenge on OAuth URL');

// 7. Log out.
r = await supabase.auth.signOut();
console.assert(!r.error && last().path === '/auth/v1/logout', 'signOut -> POST /auth/v1/logout');
console.assert((await supabase.auth.getSession()).data.session === null, 'session cleared');
await new Promise((ok) => setTimeout(ok, 0));
console.assert(events.includes('USER_UPDATED') && events.includes('SIGNED_OUT'), 'onAuthStateChange events', events);
sub.subscription.unsubscribe();

console.log('auth-client OK');

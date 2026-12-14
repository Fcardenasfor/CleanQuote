// Browser auth wrapper around supabase-js (global window.supabase from /vendor/supabase.js).
import * as built from "/js/config.js";

// Build-time config first; if the build had no SUPABASE_* env vars, ask the server at runtime.
let SUPABASE_URL = built.SUPABASE_URL;
let SUPABASE_PUBLISHABLE_KEY = built.SUPABASE_PUBLISHABLE_KEY;
if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
  try {
    const r = await fetch("/api/auth-config", { headers: { accept: "application/json" } });
    if (r.ok) ({ url: SUPABASE_URL, publishableKey: SUPABASE_PUBLISHABLE_KEY } = await r.json());
  } catch { /* stays unconfigured */ }
}

let client = null;

/** Why sign-in can't run, or "" when it can. */
export function configProblem() {
  if (!window.supabase?.createClient) return "The sign-in library didn't load. Refresh the page and try again.";
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return "Sign-in isn't set up yet: SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are missing.";
  return "";
}

export function isConfigured() {
  return Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY && window.supabase?.createClient);
}

export function getClient() {
  if (!isConfigured()) return null;
  client ??= window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  return client;
}

/** Same-origin absolute paths only (blocks //evil.com, /\evil.com, schemes). Default /console/. */
export function safeNext(raw, fallback = "/console/") {
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return fallback;
  try {
    const u = new URL(raw, location.origin);
    if (u.origin !== location.origin) return fallback;
    return u.pathname + u.search + u.hash;
  } catch {
    return fallback;
  }
}

export function nextFromLocation() {
  return safeNext(new URLSearchParams(location.search).get("next") ?? undefined);
}

/** Current access token (supabase-js refreshes it when near expiry), or null. */
export async function getAccessToken() {
  const c = getClient();
  if (!c) return null;
  const { data } = await c.auth.getSession();
  return data?.session?.access_token ?? null;
}

export async function getUser() {
  const c = getClient();
  if (!c) return null;
  const { data } = await c.auth.getSession();
  return data?.session?.user ?? null;
}

/** cb(event, session); returns an unsubscribe function. */
export function onAuthChange(cb) {
  const c = getClient();
  if (!c) return () => {};
  const { data } = c.auth.onAuthStateChange((event, session) => cb(event, session));
  return () => data.subscription.unsubscribe();
}

export async function signOut() {
  const c = getClient();
  if (c) await c.auth.signOut();
}

/** fetch() with the user's Bearer token (only for same-origin API paths). */
export async function authFetch(url, init = {}) {
  const headers = new Headers(init.headers ?? {});
  // Never send the access token off-origin.
  if (new URL(url, location.origin).origin === location.origin) {
    const token = await getAccessToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }
  return fetch(url, { ...init, headers });
}

export async function signUp(email, password) {
  const c = getClient();
  return c.auth.signUp({ email, password, options: { emailRedirectTo: `${location.origin}/account/login/` } });
}
export const signIn = (email, password) => getClient().auth.signInWithPassword({ email, password });
export const requestPasswordReset = (email) =>
  getClient().auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/account/reset/` });
export const updatePassword = (password) => getClient().auth.updateUser({ password });
export const signInWithGoogle = () =>
  getClient().auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${location.origin}/account/login/` } });

/** Optional for any page: label #nav-account by sign-in state. */
export async function initNavAccount() {
  const link = document.getElementById("nav-account");
  if (!link || !isConfigured()) return;
  const set = (user) => { link.textContent = user ? "Account" : "Sign in"; };
  set(await getUser());
  onAuthChange((_e, session) => set(session?.user ?? null));
}

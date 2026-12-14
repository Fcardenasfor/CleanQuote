// Account pages: login, signup, reset. Binds to the DOM contract; no innerHTML.
import {
  isConfigured, configProblem, getUser, onAuthChange, signOut, signUp, signIn, signInWithGoogle,
  requestPasswordReset, updatePassword, nextFromLocation, safeNext, initNavAccount,
} from "/js/auth.js";

const $ = (id) => document.getElementById(id);
const page = document.body.dataset.page;
const msg = $("auth-message");
const say = (text, isError = false) => {
  if (!msg) return;
  msg.textContent = text;
  msg.classList.toggle("error-text", isError);
};
const busy = (btn, on) => { if (btn) btn.disabled = on; };
const NEXT_KEY = "cq_next";
const goNext = () => {
  const stored = sessionStorage.getItem(NEXT_KEY);
  sessionStorage.removeItem(NEXT_KEY);
  location.assign(stored ? safeNext(stored) : nextFromLocation());
};
const GENERIC = "Something went wrong. Please try again.";
// Turn a Supabase auth error into a clear message (falls back to Supabase's own text).
const authMessage = (error, fallback) => {
  const code = error?.code ?? "";
  const text = error?.message ?? "";
  if (code === "invalid_credentials" || /invalid login credentials/i.test(text)) return "Incorrect email or password.";
  if (code === "email_not_confirmed" || /email not confirmed/i.test(text)) return "Confirm your email first: open the link we sent you, then sign in.";
  if (code === "weak_password" || /password/i.test(text)) return `That password isn't accepted: ${text || "try a longer one."}`;
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit" || error?.status === 429) return "Too many attempts. Please wait a few minutes and try again.";
  if (code === "signup_disabled" || /signups? not allowed/i.test(text)) return "New sign-ups are turned off for this site.";
  if (code === "email_address_invalid" || /invalid.*email|email.*invalid/i.test(text)) return "That email address doesn't look valid.";
  if (code === "validation_failed" && text) return text;
  return text ? `${fallback} (${text})` : fallback;
};

function disable(...ids) { ids.forEach((id) => $(id) && ($(id).disabled = true)); }

async function main() {
  if (!isConfigured()) {
    say(configProblem() || "Sign-in isn't set up yet.", true);
    disable("login-submit", "signup-submit", "reset-submit", "update-submit", "google-btn");
    return;
  }
  initNavAccount();

  $("google-btn")?.addEventListener("click", async () => {
    const next = nextFromLocation();
    sessionStorage.setItem(NEXT_KEY, next);
    say("Redirecting to Google...");
    const { error } = await signInWithGoogle();
    if (error) say("Google sign-in didn't work. Please try again.", true);
  });

  if (page === "login") {
    const showSignedIn = (user) => {
      const box = $("signed-in");
      if (!box) return;
      box.hidden = !user;
      if (user) $("signed-in-email").textContent = user.email ?? "";
      if ($("login-form")) $("login-form").hidden = Boolean(user);
    };
    showSignedIn(await getUser());
    onAuthChange((event, session) => {
      showSignedIn(session?.user ?? null);
      // Returning from Google (PKCE code exchanged by supabase-js).
      if (event === "SIGNED_IN" && sessionStorage.getItem(NEXT_KEY)) goNext();
    });
    $("signout-btn")?.addEventListener("click", async () => {
      await signOut();
      showSignedIn(null);
      say("You've been signed out.");
    });
    $("login-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = $("login-submit");
      busy(btn, true);
      say("Signing in...");
      try {
        const { error } = await signIn($("login-email").value.trim(), $("login-password").value);
        if (error) return say(authMessage(error, "We couldn't sign you in."), true);
        goNext();
      } catch (err) { say(`${GENERIC} (${err?.message ?? "network error"})`, true); } finally { busy(btn, false); }
    });
  }

  if (page === "signup") {
    $("signup-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = $("signup-submit");
      const password = $("signup-password").value;
      if (password.length < 8) return say("Use a password of at least 8 characters.", true);
      busy(btn, true);
      say("Creating your account...");
      try {
        const { error } = await signUp($("signup-email").value.trim(), password);
        // Supabase itself avoids account enumeration (an existing address gets the same success reply).
        if (error) return say(authMessage(error, "We couldn't create your account."), true);
        say("Check your email to finish creating your account.");
        $("signup-form").reset();
      } catch (err) { say(`${GENERIC} (${err?.message ?? "network error"})`, true); } finally { busy(btn, false); }
    });
  }

  if (page === "reset") {
    const form = $("reset-update-form");
    onAuthChange((event) => {
      if (event === "PASSWORD_RECOVERY" && form) {
        form.hidden = false;
        if ($("reset-request-form")) $("reset-request-form").hidden = true;
        say("Choose a new password.");
        $("new-password")?.focus();
      }
    });
    $("reset-request-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = $("reset-submit");
      busy(btn, true);
      try {
        await requestPasswordReset($("reset-email").value.trim());
      } catch { /* ignore: same message either way */ }
      say("If that email has an account, a reset link is on its way.");
      busy(btn, false);
    });
    form?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = $("update-submit");
      const pw = $("new-password").value;
      if (pw.length < 8) return say("Use a password of at least 8 characters.", true);
      busy(btn, true);
      try {
        const { error } = await updatePassword(pw);
        if (error) return say("We couldn't update your password. Request a new reset link and try again.", true);
        say("Password updated. Taking you to sign in...");
        await signOut();
        setTimeout(() => location.assign("/account/login/"), 1200);
      } catch { say(GENERIC, true); } finally { busy(btn, false); }
    });
  }
}
main();

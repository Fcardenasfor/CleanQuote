// Service worker registration, update banner, install prompts.
const $ = (id) => document.getElementById(id);
const standalone = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

if ("serviceWorker" in navigator) {
  let reloading = false;
  let updateRequested = false;
  // First install (no prior controller) gets clients.claim(); never reload for that.
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloading || !updateRequested || !hadController) return;
    reloading = true;
    location.reload();
  });
  window.addEventListener("load", async () => {
    try {
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      const offer = (worker) => {
        const banner = $("update-banner");
        if (!banner) return;
        banner.hidden = false;
        const btn = $("update-reload-btn");
        if (btn) btn.onclick = () => { updateRequested = true; worker.postMessage({ type: "SKIP_WAITING" }); };
      };
      if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const w = reg.installing;
        if (!w) return;
        w.addEventListener("statechange", () => {
          if (w.state === "installed" && navigator.serviceWorker.controller) offer(w);
        });
      });
    } catch (err) {
      console.warn("Service worker registration failed", err);
    }
  });
}

// Chromium install button
let deferred = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferred = e;
  const btn = $("install-btn");
  if (btn && !standalone()) btn.hidden = false;
});
document.addEventListener("DOMContentLoaded", () => {
  const btn = $("install-btn");
  if (btn) {
    btn.addEventListener("click", async () => {
      if (!deferred) return;
      deferred.prompt();
      await deferred.userChoice.catch(() => {});
      deferred = null;
      btn.hidden = true;
    });
  }
  // iOS Safari hint (no beforeinstallprompt there)
  const hint = $("ios-install-hint");
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const safari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  let dismissed = false;
  try { dismissed = localStorage.getItem("cq-ios-hint-dismissed") === "1"; } catch {}
  if (hint && ios && safari && !standalone() && !dismissed) hint.hidden = false;
  const close = $("ios-install-close");
  if (close) close.addEventListener("click", () => {
    if (hint) hint.hidden = true;
    try { localStorage.setItem("cq-ios-hint-dismissed", "1"); } catch {}
  });
});
window.addEventListener("appinstalled", () => { const b = $("install-btn"); if (b) b.hidden = true; });

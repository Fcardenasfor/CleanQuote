// Install button for Chromium + instructions for iOS. Include as a module on every page.
const btn = document.querySelector("#install");            // <button id="install" hidden>Install CleanQuote</button>
const iosHint = document.querySelector("#ios-install-hint"); // <p id="ios-install-hint" hidden>Tap Share, then "Add to Home Screen".</p>
const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
let deferred = null;

addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; btn.hidden = false; });
btn?.addEventListener("click", async () => {
  if (!deferred) return;
  deferred.prompt();
  await deferred.userChoice;          // { outcome: "accepted" | "dismissed" }
  deferred = null; btn.hidden = true; // the event can only be used once
});
addEventListener("appinstalled", () => { btn.hidden = true; });
if (isIOS && !standalone && !localStorage.getItem("iosHintDismissed")) iosHint.hidden = false;

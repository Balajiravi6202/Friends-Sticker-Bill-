import React, { useEffect, useState } from "react";
import { Download } from "lucide-react";
import "./install.css";

const standalone = window.matchMedia("(display-mode: standalone)");
let installed = standalone.matches || navigator.standalone === true;
let promptEvent;
const changed = () => window.dispatchEvent(new Event("billing-install-change"));
window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  promptEvent = event;
  changed();
});
window.addEventListener("appinstalled", () => {
  installed = true;
  promptEvent = null;
  changed();
});
if ("serviceWorker" in navigator && window.isSecureContext) {
  navigator.serviceWorker.register("/sw.js").catch(() => {
    // A restricted browser should still be able to open the regular website.
  });
}

export default function InstallApp() {
  const [hidden, hide] = useState(installed);
  const [help, showHelp] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const refresh = () => hide(installed || standalone.matches);
    refresh();
    window.addEventListener("billing-install-change", refresh);
    return () => window.removeEventListener("billing-install-change", refresh);
  }, []);
  if (hidden) return null;
  async function install() {
    if (!promptEvent) return showHelp(!help);
    const event = promptEvent;
    promptEvent = null;
    setBusy(true);
    try {
      await event.prompt();
      if ((await event.userChoice).outcome === "accepted") hide(true);
      else showHelp(true);
    } catch {
      showHelp(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="installBilling">
      <button type="button" onClick={install} disabled={busy} aria-expanded={help}>
        <Download /> Install app
      </button>
      {help && (
        <div role="status">
          <b>Android · Chrome</b>
          <div>Open this page in Chrome. Tap ⋮ → Add to Home screen or Install and create shortcut → Install.</div>
          <small>Already installed? Open Friends Billing from your home screen. Internet is required for cloud sync.</small>
        </div>
      )}
    </div>
  );
}

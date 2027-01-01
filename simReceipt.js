// The Android companion transfers a private port to this origin after page load.
// Regular browsers keep the existing billing flow and have no SMS channel.
let port;
window.addEventListener("message", event => {
  if (!navigator.userAgent.includes("FriendsBillSIM/1") ||
      event.data !== "friends-billing/sim/v1" || !event.ports[0] ||
      window !== window.top || event.source) return;
  port?.close();
  port = event.ports[0];
  port.postMessage("ready");
});

export function notifyNewInvoice({ num, phone, total, paid, due }) {
  if (!port) return;
  try {
    port.postMessage(JSON.stringify({
      num, phone, total: Number(total), paid: Number(paid), due: Number(due),
    }));
  } catch {
    port = null;
  }
}

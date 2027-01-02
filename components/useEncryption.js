import { syncEncryption } from "../domain/encryptionSync.js";
import { useEffect, useState } from "react";
import { send, online } from "../cloud.js";

const messages = {
  active: "Cloud billing fields encrypted · AES-256-GCM",
  pending: "Encrypting existing records. Keep this page open.",
  unconfigured:
    "Cloud field encryption is off. Check the server key in Vercel.",
  retrying: "Encryption temporarily interrupted. Retrying automatically…",
  paused: "Encryption check paused. Refresh to retry.",
};

// Resume on the next authenticated load. Background work never renews a session.
export default function useEncryption(enabled, generation) {
  const [status, setStatus] = useState("");
  useEffect(() => {
    if (!enabled) return;
    setStatus("Checking cloud encryption…");
    return syncEncryption({
      isSignedIn: online,
      run: () => send({ action: "encryptBatch" }),
      report: (state) => setStatus(messages[state] || messages.paused),
    });
  }, [enabled, generation]);
  return enabled ? status : "";
}

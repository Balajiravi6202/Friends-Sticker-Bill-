import { useEffect, useState } from "react";
import { send, online } from "../cloud.js";

const messages = {
  active: "Cloud billing fields encrypted · AES-256-GCM",
  pending: "Encrypting existing records. Keep this page open.",
  unconfigured:
    "Cloud field encryption is off. Check the server key in Vercel.",
  paused: "Encryption check paused. Refresh to retry.",
};

// Resume on the next authenticated load. Background work never renews a session.
export default function useEncryption(enabled, generation) {
  const [status, setStatus] = useState("");
  useEffect(() => {
    if (!enabled) return;
    let stopped = false,
      timer;
    async function next() {
      if (stopped || !online()) return;
      try {
        const { encryption } = await send({ action: "encryptBatch" });
        if (stopped) return;
        setStatus(messages[encryption] || messages.paused);
        if (encryption === "pending") timer = setTimeout(next, 400);
      } catch {
        if (!stopped) setStatus(messages.paused);
      }
    }
    setStatus("Checking cloud encryption…");
    next();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [enabled, generation]);
  return enabled ? status : "";
}

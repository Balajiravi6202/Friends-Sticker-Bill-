import React, { useEffect, useRef, useState } from "react";
import { LockKeyhole, EyeOff } from "lucide-react";
import { send, online } from "../cloud.js";
import "./ownerGate.css";

export default function OwnerGate({ label, children }) {
  const [stage, setStage] = useState("locked");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const sequence = useRef(0);
  const setup = stage === "setup";
  function lock() {
    sequence.current++;
    setStage("locked");
    setBusy(false);
    setError("");
  }
  useEffect(() => {
    const hide = () => { if (document.hidden) lock(); };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", lock);
    window.addEventListener("billingLock", lock);
    return () => {
      sequence.current++;
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", lock);
      window.removeEventListener("billingLock", lock);
    };
  }, []);
  useEffect(() => {
    if (stage !== "open") return;
    const timer = setTimeout(lock, 60000);
    return () => clearTimeout(timer);
  }, [stage]);

  async function check(event) {
    event.preventDefault();
    if (busy) return;
    if (!online()) return setError("Sign in to cloud billing to use Owner PIN.");
    const seq = ++sequence.current;
    const status = stage === "locked";
    const body = { action: status ? "pinStatus" : setup ? "pinSetup" : "pinVerify" };
    if (!status) {
      const form = event.currentTarget;
      const values = new FormData(form);
      body.pin = values.get("pin");
      if (setup) {
        if (body.pin !== values.get("confirm"))
          return setError("PINs do not match.");
        body.password = values.get("password");
      }
      form.reset();
    }
    setBusy(true);
    setError("");
    try {
      const result = await send(body);
      if (seq !== sequence.current || document.hidden) return;
      if (status && typeof result.configured === "boolean")
        setStage(result.configured ? "verify" : "setup");
      else if (!status && result.verified === true) setStage("open");
      else throw Error("Please sign in again.");
    } catch (e) {
      if (seq === sequence.current) setError(e.message);
    } finally {
      if (seq === sequence.current) setBusy(false);
    }
  }

  if (stage === "open") return (
    <>
      <div className="ownerPanel">
        <span>{label} · Locks in 1 min</span>
        <button type="button" onClick={lock}><EyeOff /> Hide now</button>
      </div>
      {children}
    </>
  );
  return (
    <div className="ownerPanel">
      <strong><LockKeyhole /> {label} · Hidden</strong>
      {stage === "locked" ? (
        <button type="button" disabled={busy} onClick={check}>
          {busy ? "Checking…" : "Owner PIN"}
        </button>
      ) : (
        <form autoComplete="off" onSubmit={check}>
          {setup && <label>Billing login password
            <input type="password" name="password" autoComplete="off" required />
          </label>}
          <label>{setup ? "Set 6-digit Owner PIN" : "6-digit Owner PIN"}
            <input type="password" name="pin" inputMode="numeric" pattern="[0-9]{6}"
              maxLength={6} required autoComplete="new-password" />
          </label>
          {setup && <label>Confirm PIN
            <input type="password" name="confirm" inputMode="numeric" pattern="[0-9]{6}"
              maxLength={6} required autoComplete="new-password" />
          </label>}
          <div>
            <button type="button" onClick={lock}>Cancel</button>
            <button disabled={busy}>{busy ? "Checking…" : setup ? "Set PIN & show" : "Show"}</button>
          </div>
        </form>
      )}
      {error && <span role="alert">{error}</span>}
    </div>
  );
}

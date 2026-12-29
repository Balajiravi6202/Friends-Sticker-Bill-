import React, { useEffect, useRef, useState } from "react";
import { record } from "./receipts.js";
import "./gpay.css";

export default function GpayMatch({ bill, money, onSave }) {
  const [ready, enable] = useState(!!window.friendsGpay);
  const [state, set] = useState("idle");
  const [checked, confirm] = useState(false);
  const [busy, lock] = useState(false);
  const id = useRef("");
  const deadline = useRef(0);
  const amount = Math.round(bill.due * 100);

  function stop(next = "idle") {
    if (id.current) window.friendsGpay?.stop(id.current);
    id.current = "";
    confirm(false);
    set(next);
  }
  useEffect(() => {
    const activate = () => enable(true);
    function update({ detail }) {
      if (!id.current || detail?.id !== id.current) return;
      if (Date.now() >= deadline.current) return stop("expired");
      if (detail.state === "match" && state === "waiting") set("match");
      else if (detail.state === "waiting" && state === "starting") set("waiting");
      else if (["permission", "disconnected", "expired", "idle"].includes(detail.state))
        stop(detail.state);
    }
    window.addEventListener("friends-payment-ready", activate);
    window.addEventListener("friends-payment", update);
    if (window.friendsGpay) activate();
    return () => {
      window.removeEventListener("friends-payment-ready", activate);
      window.removeEventListener("friends-payment", update);
    };
  }, [state]);
  useEffect(() => () => {
    if (id.current) window.friendsGpay?.stop(id.current);
    id.current = "";
  }, []);
  useEffect(() => {
    if (!id.current) return;
    const timer = setTimeout(() => stop("expired"), Math.max(0, deadline.current - Date.now()));
    return () => clearTimeout(timer);
  }, [state]);
  if (!ready || !Number.isSafeInteger(amount) || amount <= 0) return null;

  function start() {
    id.current = Date.now().toString(36) + Math.random().toString(36).slice(2);
    deadline.current = Date.now() + 300000;
    set("starting");
    window.friendsGpay.watch(id.current, bill.num, amount);
  }
  async function save() {
    if (!checked || state !== "match" || !id.current || busy) return;
    if (Date.now() >= deadline.current) return stop("expired");
    const date = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" });
    if (date < bill.date) return alert("Check the bill date before recording payment.");
    lock(true);
    try {
      await onSave(record(bill, date, "UPI", amount / 100));
    } catch (error) {
      alert(error.message);
    } finally {
      lock(false);
    }
  }
  return (
    <div className="gpayMatch">
      <strong>GPay Business · {money(amount / 100)}</strong>
      <div role="status">
        {state === "idle" && "Start before the customer pays the full balance on your shop QR."}
        {state === "permission" && "After granting notification access, tap Check GPay again. You can also record payment manually."}
        {state === "starting" && "Confirm on your phone to begin."}
        {state === "waiting" && "Watching for a new matching alert for up to 5 minutes. Keep this bill open."}
        {state === "expired" && "Check expired. Check GPay history before recording a payment."}
        {state === "disconnected" && "Notification access disconnected. Check GPay manually."}
        {state === "match" && "Amount matched only. Check the payer, time and successful credit in GPay. Another customer could pay the same amount."}
      </div>
      {state === "match" && (
        <>
          <label>
            <input type="checkbox" checked={checked} onChange={e => confirm(e.target.checked)} />
            I checked this credit for {bill.num} in GPay and have not recorded it before.
          </label>
          <button type="button" className="collect" disabled={!checked || busy} onClick={save}>
            {busy ? "Saving…" : "Confirm UPI payment"}
          </button>
        </>
      )}
      {["starting", "waiting", "match"].includes(state)
        ? <button type="button" disabled={busy} onClick={() => stop()}>Cancel check</button>
        : <button type="button" onClick={start}>Check GPay</button>}
    </div>
  );
}

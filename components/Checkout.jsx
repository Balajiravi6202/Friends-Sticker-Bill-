import React, { useState, useEffect, useRef } from "react";
import qrCode from "qrcode-generator";
import { QrCode } from "lucide-react";
import { readReceiver } from "../Upi.jsx";
import MobileField from "../MobileField.jsx";
import { send, online } from "../cloud.js";
import { money, toPaise } from "../shared/format.js";
import "./checkout.css";

function image(code) {
  const qr = qrCode(0, "M");
  qr.addData(location.origin + "/#pay=" + code);
  qr.make();
  return qr.createDataURL(6);
}

export function CheckoutButton({ draft, due, change }) {
  const dialog = useRef(null);
  const [session, setSession] = useState(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const receiver = readReceiver();
  async function start() {
    setBusy(true);
    setNotice("");
    try {
      const { id, name, staticCode } = receiver;
      const mc = staticCode ? new URL(staticCode).searchParams.get("mc") : null;
      const data = await send({
        action: "qrStart",
        amount: toPaise(due),
        id,
        name,
        mc,
      });
      if (!data.code || !dialog.current) return;
      setSession({ ...data, image: image(data.code) });
      dialog.current.showModal();
    } catch (e) {
      setNotice(e.message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!session) return;
    let stopped = false,
      timer;
    const code = session.code;
    function end(message) {
      dialog.current?.close();
      setSession(null);
      setNotice(message);
    }
    async function poll() {
      if (stopped) return;
      if (Date.now() >= Date.parse(session.expires))
        return end("QR expired. Create a new one.");
      try {
        const { customer } = await send({ action: "qrStatus", code });
        if (stopped) return;
        if (customer) {
          change({ ...customer, mode: "UPI", consent: false });
          return end(
            "Details received. Check the credit in GPay before recording payment.",
          );
        }
        setNotice("");
      } catch (e) {
        if (stopped) return;
        if (e.status === 410) return end(e.message);
        setNotice("Connection lost. Retrying…");
      }
      timer = setTimeout(poll, 3000);
    }
    poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
      send({ action: "qrClose", code }).catch(() => {});
    };
  }, [session]);
  if (!online() || !receiver.enabled) return null;
  const filled = !!(draft.name.trim() || draft.phone);
  return (
    <div className="smartQr">
      <button
        type="button"
        disabled={busy || due <= 0 || filled}
        onClick={start}
      >
        <QrCode /> {busy ? "Creating QR…" : "Customer QR"}
      </button>
      <small role="status">
        {notice ||
          (filled
            ? "Clear customer fields to use a new QR."
            : due > 0
              ? "Scan to enter name and phone, then pay by UPI."
              : "Add items to generate a customer QR.")}
      </small>
      <dialog ref={dialog} onCancel={() => setSession(null)}>
        {session && (
          <>
            <h2>{receiver.name}</h2>
            <strong>{money(due)}</strong>
            <img src={session.image} alt="Customer details and payment QR" />
            <p>Scan with your phone camera to enter details and pay.</p>
            <small>
              {notice || "Waiting for customer · Valid for 10 minutes"}
            </small>
            <button
              type="button"
              onClick={() => {
                dialog.current.close();
                setSession(null);
                setNotice("");
              }}
            >
              Cancel QR
            </button>
          </>
        )}
      </dialog>
    </div>
  );
}

function paymentUrl(payment) {
  const params = {
    pa: payment.id,
    pn: payment.name,
    tr: payment.ref,
    am: (payment.amount / 100).toFixed(2),
    cu: "INR",
    ...(payment.mc ? { mc: payment.mc } : {}),
  };
  return (
    "upi://pay?" +
    Object.entries(params)
      .map(([k, v]) => k + "=" + encodeURIComponent(v))
      .join("&")
  );
}
export function CustomerPay({ code }) {
  const [info, setInfo] = useState(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    send({ action: "qrPreview", code })
      .then(setInfo)
      .catch((e) => setError(e.message));
  }, [code]);
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await send({
        action: "qrSubmit",
        code,
        name,
        phone,
        agree: true,
      });
      setInfo(result);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="customerPay">
      <article>
        <small>FRIENDS BILLING · UPI</small>
        {!info && !error && <p>Loading payment…</p>}
        {info && (
          <>
            <h1>{info.name}</h1>
            <strong>{money(info.amount / 100)}</strong>
            {info.id ? (
              <>
                <p>
                  Details sent. Confirm the payee and amount in your UPI app.
                </p>
                <a href={paymentUrl(info)}>Pay now with UPI</a>
                <p>If the app doesn't open, use this UPI ID</p>
                <b>{info.id}</b>
                <p>
                  Already paid? Show your receipt to the shop. Do not pay twice.
                </p>
              </>
            ) : (
              <form onSubmit={submit}>
                <label>
                  Your name
                  <input
                    required
                    autoComplete="name"
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                <MobileField value={phone} onChange={setPhone} />
                <label className="agree">
                  <input type="checkbox" required />I agree to share my name and
                  mobile number with {info.name} for billing.
                </label>
                <button className="primary" disabled={busy || !name.trim()}>
                  {busy ? "Sending…" : "Continue to payment"}
                </button>
              </form>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </article>
    </main>
  );
}

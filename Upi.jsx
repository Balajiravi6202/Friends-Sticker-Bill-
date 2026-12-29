import React, { useState } from "react";
import qrCode from "qrcode-generator";
import jsQR from "jsqr";
import { QrCode } from "lucide-react";
const validId = (v) => /^[a-zA-Z0-9._-]{2,128}@[a-zA-Z0-9.-]{2,64}$/.test(v);
const validName = (v) =>
  typeof v === "string" &&
  v.trim().length > 0 &&
  v.length <= 70 &&
  !/[\u0000-\u001f\u202a-\u202e]/.test(v);
function valid(p) {
  return p && validId(p.id) && validName(p.name);
}
const shopCode =
  "upi://pay?pa=9566456992@okbizaxis&pn=Friends%20Stickers&mc=5198&aid=uGICAgID92fexBQ&ver=01&mode=01&tr=BCR2DN6TYXZ5LHZ6";
function read() {
  try {
    const saved = localStorage.getItem("upiReceiver");
    return saved === null
      ? { ...decode(shopCode), enabled: true }
      : JSON.parse(saved) || {};
  } catch {
    return {};
  }
}
export function paymentQR(bill) {
  const p = read();
  if (!p.enabled || !valid(p) || !(bill.due > 0)) return null;
  const data = {
    pa: p.id,
    pn: p.name,
    tn: "Bill " + bill.num,
    am: Number(bill.due).toFixed(2),
    cu: "INR",
  };
  const url =
    p.staticCode ||
    "upi://pay?" +
      Object.entries(data)
        .map(([k, v]) => k + "=" + encodeURIComponent(v))
        .join("&");
  if (p.staticCode) {
    try {
      const parsed = decode(url);
      if (parsed.id !== p.id || parsed.name !== p.name) return null;
    } catch {
      return null;
    }
  }
  const qr = qrCode(0, "M");
  qr.addData(url, "Byte");
  qr.make();
  return { ...p, qr };
}
function decode(raw) {
  if (
    !/^upi:\/\/pay\?/i.test(raw) ||
    raw.length > 1200 ||
    /[^\x21-\x7E]/.test(raw)
  )
    throw Error();
  const params = new URL(raw).searchParams,
    id = params.get("pa"),
    name = params.get("pn");
  if (
    params.getAll("pa").length !== 1 ||
    params.getAll("pn").length !== 1 ||
    !valid({ id, name }) ||
    ["am", "mam", "expire", "expiry", "exp"].some((k) => params.has(k)) ||
    // Reusable Google Pay merchant codes can include a fixed store reference.
    (params.has("tr") &&
      !(
        params.get("mode") === "01" &&
        /^BCR[A-Z0-9]+$/.test(params.get("tr")) &&
        /^\d{4}$/.test(params.get("mc")) &&
        params.get("aid")
      )) ||
    (params.has("cu") && params.get("cu") !== "INR")
  )
    throw Error();
  return { id, name, staticCode: raw };
}
async function scan(file) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  const r = jsQR(
    ctx.getImageData(0, 0, c.width, c.height).data,
    c.width,
    c.height,
  );
  return decode(r?.data);
}
export function UpiSettings() {
  const [p, set] = useState(read),
    [confirmed, check] = useState(!!p.enabled),
    [msg, say] = useState(""),
    [busy, lock] = useState(false);
  function change(k, v) {
    set({ ...p, [k]: v, staticCode: "" });
    check(false);
    say("");
  }
  async function upload(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    lock(true);
    check(false);
    say("Reading QR…");
    try {
      set({ ...(await scan(file)), enabled: true });
      say("QR read. Check the name and UPI ID before saving.");
    } catch {
      set({ enabled: true });
      say(
        "Use a clear, reusable UPI payment QR or enter the UPI ID and name below.",
      );
    } finally {
      lock(false);
    }
  }
  return (
    <>
      <strong>
        <QrCode />
        GPay / UPI QR
      </strong>
      <small>
        Display a payment QR on unpaid invoices in this browser. Check your bank
        before recording payment.
      </small>
      <label className="opt">
        <input
          type="checkbox"
          name="qrEnabled"
          checked={!!p.enabled}
          onChange={(e) => {
            set({ ...p, enabled: e.target.checked });
            check(false);
            say("");
          }}
        />
        Show QR on bills
      </label>
      <button
        type="button"
        onClick={() => {
          set({ ...decode(shopCode), enabled: true });
          check(false);
          say("Friends Stickers QR restored. Check and save settings.");
        }}
      >
        Use Friends Stickers QR
      </button>
      {p.enabled && (
        <>
          <label>
            Upload GPay QR image
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={busy}
              onChange={upload}
            />
          </label>
          <small role="status">{msg}</small>
          <label>
            UPI ID
            <input
              required
              name="qrId"
              placeholder="yourname@bank"
              value={p.id || ""}
              onChange={(e) => change("id", e.target.value.trim())}
            />
          </label>
          <label>
            UPI payee name
            <input
              required
              maxLength={70}
              name="qrName"
              value={p.name || ""}
              onChange={(e) => change("name", e.target.value)}
            />
          </label>
          <input type="hidden" name="qrRaw" value={p.staticCode || ""} />
          <small>
            {p.staticCode
              ? "Your original QR is preserved. Customers enter the balance shown on the bill. Editing the ID or name switches to an amount QR."
              : "The QR requests the current balance. Test the payee and amount in your UPI app before sharing."}
          </small>
          <label className="opt">
            <input
              type="checkbox"
              name="qrVerified"
              required
              checked={confirmed}
              onChange={(e) => check(e.target.checked)}
            />
            I checked the receiving UPI ID and name
          </label>
        </>
      )}
      <hr />
    </>
  );
}
export function saveReceiver(s) {
  const { qrId, qrName, qrEnabled, qrRaw, qrVerified, ...shop } = s;
  const p = {
    id: qrId,
    name: qrRaw ? qrName : qrName?.trim(),
    staticCode: qrRaw,
    enabled: true,
  };
  if (qrEnabled && (!qrVerified || !valid(p))) {
    alert("Verify the UPI ID and payee name.");
    return null;
  }
  try {
    if (qrEnabled) localStorage.setItem("upiReceiver", JSON.stringify(p));
    else
      localStorage.setItem("upiReceiver", JSON.stringify({ enabled: false }));
  } catch {
    alert("Could not save QR settings.");
    return null;
  }
  return shop;
}
export function PrintQR({ bill, money }) {
  const p = paymentQR(bill);
  if (!p) return null;
  const n = p.qr.getModuleCount();
  let path = "";
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++)
      if (p.qr.isDark(i, j)) path += "M" + j + " " + i + "h1v1h-1z";
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 14,
        breakInside: "avoid",
        marginTop: 12,
      }}
    >
      <svg
        aria-label="UPI payment QR"
        style={{ width: 180, height: 180 }}
        viewBox={"-4 -4 " + (n + 8) + " " + (n + 8)}
        shapeRendering="crispEdges"
      >
        <path d={path} />
      </svg>
      <div>
        <strong>Scan to pay {money(bill.due)}</strong>
        <p>{p.name}</p>
        {p.id}
        <small>
          {p.staticCode
            ? "Enter the balance shown above."
            : "Check amount before paying."}
        </small>
      </div>
    </div>
  );
}

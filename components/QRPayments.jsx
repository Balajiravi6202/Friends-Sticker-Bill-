import React, { useState, useEffect, useRef, useMemo } from "react";
import { QrCode, RefreshCw, Check, Download } from "lucide-react";
import { paymentQR } from "../Upi.jsx";
import { online, send } from "../cloud.js";
import { money } from "../shared/format.js";
import { downloadCsv } from "../shared/downloads.js";
import { paymentFields, knownName, fromMessage } from "../domain/qrPayments.js";
import "./qrPayments.css";

const blank = () => ({
  name: "",
  amount: "",
  phone: "",
  _id: crypto.randomUUID(),
});
const stamp = (value) =>
  new Date(value).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  });
function exportRows(items) {
  downloadCsv(
    [
      [
        "Customer",
        "Phone",
        "Amount INR",
        "Status",
        "Created IST",
        "Confirmed IST",
      ],
      ...items.map((r) => [
        r.name,
        r.phone,
        r.amount,
        r.done ? "Done" : "Pending",
        stamp(r.created),
        r.done ? stamp(r.done) : "",
      ]),
    ],
    "QR-Payments.csv",
  );
}
function ShopQR({ amount }) {
  const payment = useMemo(
    () => paymentQR({ num: "UPI", due: Number(amount) || 1 }),
    [amount],
  );
  if (!payment) return <small>Enable the shop UPI QR in Settings.</small>;
  return (
    <div className="shopPay">
      <strong>{payment.name}</strong>
      <img alt="Shop UPI payment QR" src={payment.qr.createDataURL(7)} />
      {+amount > 0 && <b>{money(amount)}</b>}
      <span>{payment.id}</span>
      <small>
        Scan in GPay or another UPI app
        {payment.staticCode ? " and enter the amount" : ""}.
      </small>
    </div>
  );
}

export default function QRPayments({ bills }) {
  const [items, setItems] = useState([]);
  const [draft, setDraft] = useState(blank);
  const [done, setDone] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [query, search] = useState("");
  const [checking, confirm] = useState(null);
  const dialog = useRef(null);
  const autoName = useRef(false);
  const edit = !!draft.version;
  const filtered = items.filter(
    (r) =>
      !!r.done === done &&
      [r.name, r.phone, r.amount]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  async function refresh() {
    setBusy(true);
    setMessage("");
    try {
      const entries = [];
      let after;
      do {
        const result = await send({ action: "registerList", after });
        if (!result.items) return;
        entries.push(...result.items);
        after = result.items.length === 500 ? result.items.at(-1)._id : null;
      } while (after);
      setItems(entries.sort((a, b) => b.created.localeCompare(a.created)));
    } catch (e) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (online()) refresh();
  }, []);
  function choose(item) {
    setDraft(item);
    confirm(null);
    setMessage("");
    autoName.current = false;
    window.scrollTo(0, 0);
  }
  function phoneChanged(phone) {
    const name = autoName.current ? "" : draft.name;
    const found = !name.trim() && knownName([...items, ...bills], phone);
    autoName.current = !!found;
    setDraft({ ...draft, phone, name: found || name });
  }
  function paste(event) {
    const fields = fromMessage(event.clipboardData.getData("text"));
    if (!fields) return;
    event.preventDefault();
    autoName.current = false;
    setDraft({ ...draft, ...fields });
    setMessage("Check the suggested name and amount before saving.");
  }
  async function save(row, action) {
    setMessage("");
    setBusy(true);
    try {
      const fields = paymentFields(row);
      const { entry } = await send({
        action,
        id: row._id,
        version: row.version,
        ...fields,
      });
      if (!entry) return;
      setItems((old) => [
        entry,
        ...old.filter((item) => item._id !== entry._id),
      ]);
      if (action !== "registerDone" || draft._id === entry._id) {
        setDraft(blank());
        autoName.current = false;
      }
      setDone(!!entry.done);
      search("");
      setMessage(entry.done ? "Payment marked Done." : "Saved as Pending.");
    } catch (e) {
      setMessage(e.message);
      window.scrollTo(0, 0);
    } finally {
      setBusy(false);
      confirm(null);
    }
  }
  if (!online())
    return <section>Sign in to cloud billing to use QR Payments.</section>;
  return (
    <div className="biz qrRegister">
      <div className="bizTitle">
        <h1>QR Payments</h1>
        <button onClick={() => dialog.current.showModal()}>
          <QrCode />
          Show QR
        </button>
      </div>
      <dialog ref={dialog}>
        <ShopQR amount={draft.amount} />
        <button onClick={() => dialog.current.close()}>Close</button>
      </dialog>
      <div className="qrColumns">
        <section>
          <ShopQR amount={draft.amount} />
        </section>
        <section>
          <h2>{edit ? "Edit pending payment" : "New payment"}</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save(draft, edit ? "registerEdit" : "registerNew");
            }}
          >
            <fieldset disabled={busy}>
              <label>
                Amount (₹)
                <input
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  max="999999999.99"
                  placeholder="0.00"
                  value={draft.amount}
                  onChange={(e) =>
                    setDraft({ ...draft, amount: e.target.value })
                  }
                />
              </label>
              <label>
                Customer name
                <input
                  maxLength={80}
                  placeholder="Type name or paste GPay message"
                  onPaste={paste}
                  value={draft.name}
                  onChange={(e) => {
                    autoName.current = false;
                    setDraft({ ...draft, name: e.target.value });
                  }}
                />
              </label>
              <label>
                Customer mobile (optional)
                <input
                  type="tel"
                  placeholder="Add now or while pending"
                  value={draft.phone}
                  onChange={(e) => phoneChanged(e.target.value)}
                />
              </label>
              <small>
                Original QR payments do not send payer details to this page. A
                matching mobile number fills a saved name.
              </small>
              <div className="qrActions">
                <button className="primary">
                  {edit ? "Save changes" : "Save as Pending"}
                </button>
                {edit && (
                  <button type="button" onClick={() => choose(blank())}>
                    Cancel
                  </button>
                )}
              </div>
            </fieldset>
          </form>
        </section>
      </div>
      <div role="status">{message}</div>
      <section>
        <div className="qrActions">
          {[false, true].map((tab) => (
            <button
              key={String(tab)}
              className={tab === done ? "primary" : ""}
              onClick={() => {
                setDone(tab);
                search("");
                confirm(null);
              }}
            >
              {tab ? "Done" : "Pending"} (
              {items.filter((i) => !!i.done === tab).length})
            </button>
          ))}
          <button
            aria-label="Refresh payments"
            disabled={busy}
            onClick={refresh}
          >
            <RefreshCw />
          </button>
          <button disabled={!items.length} onClick={() => exportRows(items)}>
            <Download />
            CSV
          </button>
        </div>
        <input
          type="search"
          placeholder="Search name, mobile or amount"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        {!filtered.length && (
          <p>{busy ? "Loading…" : "No matching payments"}</p>
        )}
        {filtered.map((item) => (
          <div className="qrRow" key={item._id}>
            <div>
              <strong>{item.name || "Walk-in customer"}</strong>
              <small>
                {item.phone || "No number"} · {stamp(item.created)}
              </small>
            </div>
            <b>{money(item.amount)}</b>
            {done ? (
              <small>Done · {stamp(item.done)}</small>
            ) : checking === item._id ? (
              <div className="qrActions">
                <small>Received {money(item.amount)} in GPay?</small>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => save(item, "registerDone")}
                >
                  Yes, received
                </button>
                <button disabled={busy} onClick={() => confirm(null)}>
                  Cancel
                </button>
              </div>
            ) : (
              <div className="qrActions">
                <button disabled={busy} onClick={() => choose(item)}>
                  {item.phone ? "Edit" : "Add number / Edit"}
                </button>
                <button
                  disabled={busy || draft._id === item._id}
                  onClick={() => confirm(item._id)}
                >
                  <Check />
                  Payment Done
                </button>
              </div>
            )}
          </div>
        ))}
        <small>QR payments are tracked separately from invoice sales.</small>
      </section>
    </div>
  );
}

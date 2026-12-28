import { pdf, phone, billText, share } from "./wa.js";
const chat = (d) =>
  "https://wa.me/" +
  phone(d.phone) +
  "?text=" +
  encodeURIComponent(billText(d));
import React, { useState as state } from "react";
import { createRoot } from "react-dom/client";
import {
  Layers,
  ReceiptText,
  History,
  Settings,
  UserRound,
  Package,
  Plus,
  Trash2,
  Printer,
  Check,
  Sticker,
  Scroll,
  PanelTop,
  Lightbulb,
  ArrowLeft,
  Download,
  Wallet,
  Smartphone,
  CreditCard,
  CalendarDays,
  Save,
  Store,
} from "lucide-react";
import "./style.css";
const money = (n) =>
    "₹" +
    Number(n).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }),
  round = (n) => Math.round(n * 100) / 100;
const today = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" });
const blank = () => ({
  date: today(),
  name: "",
  phone: "",
  items: [],
  discount: "",
  tax: "",
  paid: "",
  mode: "Cash",
  note: "",
});
const row = (name = "", unit = "Piece") => ({
  name,
  unit,
  w: "",
  h: "",
  qty: 1,
  rate: "",
});
function line(i) {
  return round(
    i.qty *
      i.rate *
      (i.unit === "Piece" ? 1 : (i.w * i.h) / (i.unit === "Inches" ? 144 : 1)),
  );
}
function totals(b) {
  let sub = round(b.items.reduce((s, i) => s + line(i), 0)),
    taxAmt = round(((sub - b.discount) * b.tax) / 100),
    total = round(sub - b.discount + taxAmt);
  return { sub, taxAmt, total, due: round(total - b.paid) };
}
const services = [
  ["Sticker", Sticker],
  ["Flex print", Scroll],
  ["Vinyl print", PanelTop],
  ["LED board", Lightbulb],
];
const read = (k, d) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? d;
  } catch {
    return d;
  }
};
function write(k, v) {
  try {
    localStorage.setItem(k, JSON.stringify(v));
    return true;
  } catch {
    alert("Storage unavailable. Changes could not be saved.");
    return false;
  }
}
function App() {
  const [ready, connected] = state(false),
    [notice, status] = state({});
  React.useEffect(() => {
    fetch("/api/status")
      .then((r) => r.json())
      .then((r) => connected(!!r.ready))
      .catch(() => {});
  }, []);
  async function send(d) {
    const info = (m) => status((v) => ({ ...v, [d.num]: m }));
    info("Sending PDF…");
    try {
      const res = await fetch(
        "/api/invoice?bill=" + d.num + "&to=" + phone(d.phone),
        {
          method: "POST",
          headers: { "X-Invoice": "1", "Content-Type": "application/pdf" },
          body: pdf(d),
        },
      );
      if (!(await res.json()).accepted) throw Error();
      info("WhatsApp accepted the PDF. Delivery is not confirmed.");
    } catch {
      info("Send unconfirmed. Check WhatsApp before sharing again.");
    }
  }
  const [page, go] = state(0),
    [shop, setShop] = state(() =>
      read("shop", {
        name: "Friends Sticker and Digital",
        phone: "",
        address: "",
      }),
    ),
    [b, edit] = state(blank),
    [all, set] = state(() => read("bills", [])),
    [view, show] = state(null),
    [q, search] = state("");
  const change = (o) => edit({ ...b, ...o }),
    num = "INV-" + String(all.length + 1).padStart(4, "0");
  const { sub, taxAmt, total, due } = totals(b);
  function field(label, key, ph = "", type = "text", i = null, extra = {}) {
    let obj = i === null ? b : b.items[i];
    return (
      <label>
        {label}
        <input
          type={type}
          value={obj[key]}
          placeholder={ph}
          {...(type === "number" ? { min: 0, step: "0.01" } : {})}
          {...extra}
          onChange={(e) => {
            let v = { [key]: e.target.value };
            i === null ? change(v) : update(i, v);
          }}
        />
      </label>
    );
  }
  function update(i, v) {
    change({ items: b.items.map((r, j) => (j === i ? { ...r, ...v } : r)) });
  }
  function add(name = "", unit) {
    change({ items: [...b.items, row(name, unit)] });
  }
  function save(e) {
    e.preventDefault();
    if (!b.items.length || b.items.some((r) => !r.name.trim() || !line(r)))
      return alert("Add an item with a name and a positive amount.");
    if (+b.discount > sub || due < 0 || !Number.isFinite(total))
      return alert("Check the discount and amount received.");
    if (JSON.stringify(read("bills", [])) !== JSON.stringify(all))
      return alert("Bills changed in another tab. Refresh before saving.");
    if (b.consent && !phone(b.phone))
      return alert("Enter a valid Indian WhatsApp number.");
    let doc = { ...b, shop, num, sub, taxAmt, total, due },
      next = [doc, ...all];
    if (write("bills", next)) {
      set(next);
      show(doc);
      edit(blank());
      window.scrollTo(0, 0);
      if (doc.consent) {
        if (ready) send(doc);
        else if (!window.open(chat(doc), "_blank"))
          status({ [doc.num]: "Tap WhatsApp below to open the bill." });
      }
    }
  }
  function nav(i) {
    go(i);
    show(null);
  }
  function csv() {
    let data = [
      [
        "Bill",
        "Date",
        "Customer",
        "Phone",
        "Items",
        "Discount",
        "Tax",
        "Total",
        "Received",
        "Balance",
        "Method",
      ],
      ...all.map((d) => [
        d.num,
        d.date,
        d.name,
        d.phone,
        d.items
          .map((r) => r.name + " x " + r.qty + " = " + line(r))
          .join(" | "),
        d.discount,
        d.taxAmt,
        d.total,
        d.paid,
        d.due,
        d.mode,
      ]),
    ];
    let a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(
        [
          "\ufeff" +
            data
              .map((r) =>
                r
                  .map(
                    (x) =>
                      '"' +
                      String(x)
                        .replace(/^([=+@-])/, "'$1")
                        .replaceAll('"', '""') +
                      '"',
                  )
                  .join(","),
              )
              .join("\r\n"),
        ],
        { type: "text/csv" },
      ),
    );
    a.download = "Friends-bills.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <>
      <header>
        <div className="wrap bar">
          <strong>
            <i>
              <Layers />
            </i>
            Friends Billing
          </strong>
          <nav>
            {[ReceiptText, History, Settings].map((Icon, i) => (
              <button
                key={i}
                className={page === i ? "active" : ""}
                onClick={() => nav(i)}
              >
                <Icon />
                {["New bill", "History", "Settings"][i]}
              </button>
            ))}
          </nav>
          <span className="shop">
            <Store />
            {shop.name}
          </span>
        </div>
      </header>
      <main className="wrap">
        {view ? (
          <>
            <div className="bar tools">
              <button onClick={() => nav(page)}>
                <ArrowLeft />
                {page ? "History" : "New bill"}
              </button>
              <button className="primary" onClick={() => window.print()}>
                <Printer />
                Print / PDF
              </button>
            </div>
            <section className="wa">
              <strong>
                WhatsApp ·{" "}
                {phone(view.phone)
                  ? "+" + phone(view.phone)
                  : "No valid Indian number"}
              </strong>
              {notice[view.num] && <p role="status">{notice[view.num]}</p>}
              <div className="actions">
                {phone(view.phone) && (
                  <a href={chat(view)} target="_blank" rel="noreferrer">
                    WhatsApp text
                  </a>
                )}
                <button onClick={() => share(view)}>Share / save PDF</button>
              </div>
              <small>
                Text opens the customer chat. Tap Send there. For PDF, select
                WhatsApp and confirm the recipient or attach the downloaded
                file.
              </small>
            </section>
            <article>
              <h1>{view.shop.name}</h1>
              {view.shop.address} {view.shop.phone}
              <hr />
              <h2>
                Invoice #{view.num} · {view.date}
              </h2>
              {view.name || "Walk-in customer"} {view.phone}
              <hr />
              {view.items.map((r, i) => (
                <p key={i}>
                  <span>
                    {r.name}
                    <small>
                      {r.unit !== "Piece" &&
                        r.w + " × " + r.h + " " + r.unit + " · "}
                      {r.qty} × {money(r.rate)}{" "}
                      {r.unit === "Piece" ? "each" : "/ sq ft"}
                    </small>
                  </span>
                  {money(line(r))}
                </p>
              ))}
              <hr />
              <p>
                Subtotal<span>{money(view.sub)}</span>
              </p>
              <p>
                Discount<span>− {money(view.discount)}</span>
              </p>
              <p>
                Tax ({view.tax || 0}%)<span>{money(view.taxAmt)}</span>
              </p>
              <h2>
                Total<span>{money(view.total)}</span>
              </h2>
              <p>
                Received ({view.mode})<span>{money(view.paid)}</span>
              </p>
              <h2>
                Balance<span>{money(view.due)}</span>
              </h2>
              <hr />
              {view.note}
              <center>Thank you for your business!</center>
            </article>
          </>
        ) : page === 2 ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              let s = Object.fromEntries(new FormData(e.target));
              if (write("shop", s)) {
                setShop(s);
                nav(0);
              }
            }}
          >
            <h1>Shop settings</h1>
            <article>
              <strong>
                WhatsApp {ready ? "· API configured" : "· Manual sending"}
              </strong>
              <small>
                {ready
                  ? "Tick customer consent on a bill to send the PDF on save."
                  : "Auto-send requires Meta Cloud API and an approved document template. Your WhatsApp Business app can send drafts manually."}
              </small>
              <hr />
              {Object.keys(shop).map((k) => (
                <label key={k}>
                  Shop {k}
                  <input
                    name={k}
                    required={k === "name"}
                    defaultValue={shop[k]}
                  />
                </label>
              ))}
              <button className="primary">
                <Save />
                Save settings
              </button>
            </article>
          </form>
        ) : page === 1 ? (
          <>
            <div className="bar tools">
              <h1>Bill history</h1>
              <button onClick={csv}>
                <Download />
                Export CSV
              </button>
            </div>
            <section>
              <input
                placeholder="Search customer, phone, date or bill number"
                value={q}
                onChange={(e) => search(e.target.value)}
              />
              {all
                .filter((d) =>
                  [d.name, d.phone, d.num, d.date]
                    .join(" ")
                    .toLowerCase()
                    .includes(q.toLowerCase()),
                )
                .map((d) => (
                  <button key={d.num} className="entry" onClick={() => show(d)}>
                    <span>
                      {d.name || "Walk-in customer"}
                      <small>
                        {d.num} · {d.date}
                      </small>
                    </span>
                    <span>
                      {money(d.total)}
                      <small>{d.due ? money(d.due) + " due" : "Paid"}</small>
                    </span>
                  </button>
                ))}
              <small>
                {all.length
                  ? "Bills are stored in this browser only."
                  : "No bills saved on this browser yet."}
              </small>
            </section>
          </>
        ) : (
          <form onSubmit={save}>
            <div className="bar title">
              <h1>New bill</h1>
              <b>#{num}</b>
              <label className="date">
                <CalendarDays />
                <input
                  type="date"
                  required
                  value={b.date}
                  onChange={(e) => change({ date: e.target.value })}
                />
              </label>
            </div>
            <div className="grid">
              <div>
                <section>
                  <h2>
                    <UserRound />
                    Customer details
                  </h2>
                  <div className="pair">
                    {field("Customer name", "name", "Walk-in customer")}
                    {field("Phone number", "phone", "Mobile number", "tel")}
                  </div>
                  <label className="opt">
                    <input
                      type="checkbox"
                      checked={!!b.consent}
                      onChange={(e) => change({ consent: e.target.checked })}
                    />
                    <span>
                      Customer agreed to receive this bill on WhatsApp
                      <small>
                        {ready
                          ? "Save to send the PDF automatically"
                          : "Save to open a WhatsApp draft. Tap Send in WhatsApp."}{" "}
                        {phone(b.phone)
                          ? "+" + phone(b.phone)
                          : "Enter a 10-digit Indian mobile number."}
                      </small>
                    </span>
                  </label>
                </section>
                <section>
                  <h2>
                    <Package />
                    Bill items <b>{b.items.length}</b>
                  </h2>
                  <div className="quick">
                    {services.map(([n, I], i) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => add(n, i ? "Feet" : "Piece")}
                      >
                        <i>
                          <I />
                        </i>
                        {n}
                      </button>
                    ))}
                  </div>
                  {b.items.map((r, i) => (
                    <div className="item" key={i}>
                      <div className="fields">
                        {field(
                          "Item description",
                          "name",
                          "Item name",
                          "text",
                          i,
                          { required: true },
                        )}
                        <label>
                          Unit
                          <select
                            value={r.unit}
                            onChange={(e) =>
                              update(i, { unit: e.target.value })
                            }
                          >
                            <option>Piece</option>
                            <option value="Feet">Sq ft (ft)</option>
                            <option value="Inches">Sq ft (in)</option>
                          </select>
                        </label>
                        {field("Qty", "qty", "", "number", i, {
                          required: true,
                          min: 1,
                          step: 1,
                        })}
                        {field(
                          r.unit === "Piece" ? "Rate (₹)" : "₹ / sq ft",
                          "rate",
                          "0",
                          "number",
                          i,
                          { required: true, min: 0.01 },
                        )}
                        <button
                          type="button"
                          aria-label="Remove item"
                          onClick={() =>
                            change({ items: b.items.filter((_, j) => j !== i) })
                          }
                        >
                          <Trash2 />
                        </button>
                      </div>
                      {r.unit !== "Piece" && (
                        <div className="pair">
                          {["w", "h"].map((k, j) => (
                            <div key={k}>
                              {field(
                                (j ? "Height" : "Width") + " (" + r.unit + ")",
                                k,
                                "0",
                                "number",
                                i,
                                { required: true, min: 0.01 },
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                      <p>
                        {r.unit === "Piece"
                          ? "Amount"
                          : round(
                              ((r.w * r.h) / (r.unit === "Inches" ? 144 : 1)) *
                                r.qty,
                            ) + " sq ft"}
                        <strong>{money(line(r))}</strong>
                      </p>
                    </div>
                  ))}
                  <button type="button" className="add" onClick={() => add()}>
                    <Plus />
                    Add custom item
                  </button>
                </section>
                <section>
                  {field(
                    "Bill notes",
                    "note",
                    "Add a note for the customer (optional)",
                  )}
                </section>
              </div>
              <aside>
                <div className="dark">
                  <h2>
                    <ReceiptText />
                    Bill summary
                  </h2>
                  <p>
                    Subtotal<span>{money(sub)}</span>
                  </p>
                  <p>
                    Discount (₹)
                    {field("", "discount", "0", "number", null, {
                      max: sub,
                      "aria-label": "Discount",
                    })}
                  </p>
                  <p>
                    Tax (%)
                    {field("", "tax", "0", "number", null, {
                      max: 100,
                      "aria-label": "Tax",
                    })}
                  </p>
                  <hr />
                  <p>
                    Total amount<strong>{money(total)}</strong>
                  </p>
                </div>
                <div className="payment">
                  <label>Payment method</label>
                  <div className="pair modes">
                    {[Wallet, Smartphone, CreditCard].map((I, i) => {
                      let m = ["Cash", "UPI", "Card"][i];
                      return (
                        <button
                          key={m}
                          type="button"
                          className={b.mode === m ? "active" : ""}
                          onClick={() => change({ mode: m })}
                        >
                          <I />
                          {m}
                        </button>
                      );
                    })}
                  </div>
                  <div className="paid">
                    {field(
                      "Amount received (₹)",
                      "paid",
                      "0.00",
                      "number",
                      null,
                      { max: Math.max(0, total) },
                    )}
                    <button
                      type="button"
                      onClick={() => change({ paid: Math.max(0, total) })}
                    >
                      Paid in full
                    </button>
                  </div>
                  <p>
                    Balance due<strong>{money(due)}</strong>
                  </p>
                  <button className="primary">
                    <Check />
                    {b.consent
                      ? ready
                        ? "Save & send PDF"
                        : "Save & open WhatsApp"
                      : "Save bill"}
                  </button>
                </div>
              </aside>
            </div>
          </form>
        )}
      </main>
    </>
  );
}
createRoot(document.querySelector("#root")).render(<App />);

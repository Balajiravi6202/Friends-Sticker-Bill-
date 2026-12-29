import InstallApp from "./InstallApp.jsx";
import MobileField from "./MobileField.jsx";
import { mobile, mobileHint } from "./mobile.js";
import { UpiSettings, saveReceiver, PrintQR } from "./Upi.jsx";
import { useActions } from "./workflows.jsx";
import Workbook from "./Workbook.jsx";
import { nextNumber } from "./ledger.js";
import BillImage from "./BillImage.jsx";
import React, { useState as state } from "react";
import { createRoot } from "react-dom/client";
import {
  Layers,
  ChartColumn,
  ClipboardList,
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
import DailySales from "./DailySales.jsx";
import Orders from "./Orders.jsx";
import "./business.css";
import { useCustomers, CustomerPanel, LastPrice } from "./CustomerSearch.jsx";
import { Payments, Receipt } from "./Payments.jsx";
import { entries } from "./receipts.js";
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
import Login from "./Login.jsx";
import { get as read, put as write } from "./cloud.js";
function App() {
  const actions = useActions(money, line);
  const [reportDate, setReportDate] = state(today);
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
    num = nextNumber(all);
  const customers = useCustomers(all, b, change);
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
            if (i === null && (key === "name" || key === "phone"))
              return customers.input(key, e.target.value);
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
  async function save(e) {
    e.preventDefault();
    if (!b.items.length || b.items.some((r) => !r.name.trim() || !line(r)))
      return alert("Add an item with a name and a positive amount.");
    if (+b.discount > sub || due < 0 || !Number.isFinite(total))
      return alert("Check the discount and amount received.");
    if (JSON.stringify(read("bills", [])) !== JSON.stringify(all))
      return alert("Bills changed in another tab. Refresh before saving.");
    if (actions.busy) return;
    const phone = mobile(b.phone);
    if (!phone) return alert(mobileHint);
    if (!actions.validate(b))
      return alert("Enter a valid Indian WhatsApp number.");
    let doc = { ...b, phone, shop, num, sub, taxAmt, total, due },
      next = [doc, ...all];
    if (await write("bills", next)) {
      set(next);
      actions.saved(doc, next);
      show(doc);
      edit(blank());
      window.scrollTo(0, 0);
    }
  }
  async function postPayment(doc) {
    if (JSON.stringify(read("bills", [])) !== JSON.stringify(all))
      return alert("Bills changed. Refresh before recording a payment.");
    const next = all.map((d) => (d.num === doc.num ? doc : d));
    if (await write("bills", next)) {
      set(next);
      show(doc);
      actions.saved(doc, next);
      window.scrollTo(0, 0);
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
            {[
              ReceiptText,
              ChartColumn,
              ClipboardList,
              History,
              Wallet,
              Settings,
            ].map((Icon, index) => {
              const i = [0, 4, 5, 1, 3, 2][index];
              return (
                <button
                  key={i}
                  className={page === i ? "active" : ""}
                  onClick={() => nav(i)}
                >
                  <Icon />
                  {
                    [
                      "New bill",
                      "History",
                      "Settings",
                      "Payments",
                      "Sales",
                      "Orders",
                    ][i]
                  }
                </button>
              );
            })}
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
                {page === 4
                  ? "Sales"
                  : page === 3
                    ? "Payments"
                    : page
                      ? "History"
                      : "New bill"}
              </button>
              <button className="primary" onClick={() => window.print()}>
                <Printer />
                Print / PDF
              </button>
            </div>
            {actions.notice(view)}
            <Receipt
              key={view.num + "-" + view.paid}
              bill={view}
              money={money}
              today={today()}
              onSave={postPayment}
            />
            <BillImage
              key={view.num + "-" + view.due}
              bill={view}
              money={money}
              line={line}
            />
            <article className="printBill">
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
              {view.payments?.length > 0 &&
                entries(view).map((r, i) => (
                  <p key={i}>
                    {r.date} · {r.method}
                    <span>{money(r.amount)}</span>
                  </p>
                ))}
              <hr />
              <PrintQR bill={view} money={money} />
              {view.note}
              <center>Thank you for your business!</center>
            </article>
          </>
        ) : page === 4 ? (
          <DailySales
            all={all}
            money={money}
            date={reportDate}
            choose={setReportDate}
            today={today()}
            open={(d) => {
              show(d);
              window.scrollTo(0, 0);
            }}
          />
        ) : page === 5 ? (
          <Orders today={today()} money={money} />
        ) : page === 3 ? (
          <Payments
            all={all}
            money={money}
            today={today()}
            open={(d) => {
              show(d);
              window.scrollTo(0, 0);
            }}
          />
        ) : page === 2 ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              let s = saveReceiver(Object.fromEntries(new FormData(e.target)));
              if (!s) return;
              if (await write("shop", s.shop, { upiReceiver: s.receiver })) {
                setShop(s.shop);
                nav(0);
              }
            }}
          >
            <h1>Shop settings</h1>
            <article>
              <InstallApp />
              <UpiSettings />
              {actions.settings}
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
            <Workbook
              all={all}
              line={line}
              onMerge={async (history) => {
                if (!(await write("bills", history))) return false;
                set(history);
                search("");
                return true;
              }}
            />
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
                  ? all.length +
                    (all.length === 1 ? " bill" : " bills") +
                    " in History"
                  : "No bills saved yet."}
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
                  <div className="pair customerInputs">
                    <MobileField
                      value={b.phone}
                      onChange={(value) => customers.input("phone", value)}
                    />
                    {field(
                      "Customer name",
                      "name",
                      "Walk-in customer",
                      "text",
                      null,
                      { autoComplete: "off" },
                    )}
                  </div>
                  <CustomerPanel
                    lookup={customers}
                    money={money}
                    open={(d) => {
                      show(d);
                      window.scrollTo(0, 0);
                    }}
                  />
                  {actions.option(b, change)}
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
                      <LastPrice
                        person={customers.current}
                        item={r}
                        money={money}
                        apply={(rate) => update(i, { rate })}
                      />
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
                    {actions.busy
                      ? "Sending…"
                      : actions.enabled && b.consent
                        ? "Save bill & send image"
                        : "Save bill & preview image"}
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
createRoot(document.querySelector("#root")).render(
  <Login>
    <App />
  </Login>,
);

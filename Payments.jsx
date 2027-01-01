import CollectionDashboard from "./components/CollectionDashboard.jsx";
import OwnerGate from "./components/OwnerGate.jsx";
import { toPaise } from "./shared/format.js";
import { downloadCsv } from "./shared/downloads.js";
import React, { useState } from "react";
import {
  Banknote,
  ChevronRight,
  Search,
  ArrowDownLeft,
  Clock3,
  CheckCircle2,
  Wallet,
  Download,
} from "lucide-react";
import { entries, record, paymentMethods } from "./receipts.js";
import "./payments.css";
const age = (d, t) =>
  Math.max(0, Math.round((Date.parse(t) - Date.parse(d.date)) / 86400000));
const sum = (rows, key) => rows.reduce((s, d) => s + toPaise(d[key]), 0) / 100;
function exportLog(rows) {
  const values = [
    ["Payment date", "Invoice", "Customer", "Phone", "Method", "Amount INR"],
    ...rows.map((r) => [r.date, r.num, r.name, r.phone, r.method, r.amount]),
  ];
  downloadCsv(values, "Payments.csv");
}
export function Payments({ all, open, money, today }) {
  const [q, search] = useState(""),
    [tab, choose] = useState("Unpaid"),
    [sort, order] = useState("Oldest first");
  const due = all.filter((b) => b.due > 0),
    older = due.filter((b) => age(b, today) >= 30);
  const payments = all
    .flatMap((b) =>
      entries(b).map((r) => ({
        ...r,
        num: b.num,
        name: b.name || "Walk-in customer",
        phone: b.phone,
      })),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  const filtered = (
    tab === "Unpaid"
      ? due
      : tab === "30+ days"
        ? older
        : tab === "Settled"
          ? all.filter((b) => !b.due)
          : all
  )
    .filter((b) =>
      [b.name || "Walk-in customer", b.phone, b.num]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
    )
    .sort((a, b) =>
      sort === "Highest balance"
        ? b.due - a.due
        : sort === "Newest first"
          ? b.date.localeCompare(a.date)
          : a.date.localeCompare(b.date),
    );
  const daily = payments.filter((r) => r.date === today);
  return (
    <div className="pay">
      <h1>Payments</h1>
      <OwnerGate label="Smart Collection Dashboard">
        <div className="bar tools">
          <button disabled={!payments.length} onClick={() => exportLog(payments)}>
            <Download />
            Payment CSV
          </button>
        </div>
        <div className="pCards">
          {[
            [
              Wallet,
              "Outstanding",
              sum(due, "due"),
              due.length + (due.length === 1 ? " open bill" : " open bills"),
            ],
            [
              ArrowDownLeft,
              "Received today",
              sum(daily, "amount"),
              daily.length + (daily.length === 1 ? " payment" : " payments"),
            ],
            [
              Clock3,
              "30+ days unpaid",
              sum(older, "due"),
              older.length +
                (older.length === 1 ? " bill" : " bills") +
                " by invoice date",
            ],
          ].map(([Icon, title, total, sub]) => (
            <div key={title}>
              <strong>
                <Icon />
                {title}
              </strong>
              <h2>{money(total)}</h2>
              <small>{sub}</small>
            </div>
          ))}
        </div>
        <CollectionDashboard bills={due} today={today} open={open} money={money} />
      </OwnerGate>
      <section>
        <div className="pSearch">
          <label>
            <Search />
            <input
              type="search"
              value={q}
              onChange={(e) => search(e.target.value)}
              placeholder="Customer, mobile or invoice"
              aria-label="Find a bill"
            />
          </label>
          <select
            aria-label="Sort payments"
            value={sort}
            onChange={(e) => order(e.target.value)}
          >
            <option>Oldest first</option>
            <option>Highest balance</option>
            <option>Newest first</option>
          </select>
        </div>
        <div className="pTabs">
          {["Unpaid", "30+ days", "Settled", "All"].map((v) => (
            <button key={v} aria-pressed={tab === v} onClick={() => choose(v)}>
              {v}
            </button>
          ))}
        </div>
        {filtered.map((d) => (
          <button className="pRow" key={d.num} onClick={() => open(d)}>
            <span>
              {d.name || "Walk-in customer"}
              <small>
                {d.num} · {d.date}
                {d.phone && " · " + d.phone}
              </small>
            </span>
            <span>
              {d.due ? money(d.due) : "Paid in full"}
              <small>
                {d.due
                  ? age(d, today) === 0
                    ? "Billed today"
                    : age(d, today) === 1
                      ? "Billed yesterday"
                      : age(d, today) + " days since bill"
                  : "Total " + money(d.total)}
              </small>
            </span>
            <ChevronRight />
          </button>
        ))}
        {!filtered.length && (
          <div className="pEmpty">
            <CheckCircle2 />
            {q
              ? "No matching bills"
              : !all.length
                ? "Saved invoices will appear here."
                : tab === "Unpaid"
                  ? "All bills are settled."
                  : "No bills in this group."}
          </div>
        )}
      </section>
    </div>
  );
}
export function Receipt({ bill: d, money, today, onSave }) {
  const [value, set] = useState(""),
    [date, pick] = useState(today),
    [method, select] = useState("Cash"),
    [shown, toggle] = useState(false);
  const list = entries(d);
  return (
    <section className="receipt">
      <div className="pHead">
        <strong>
          <Banknote />
          {d.num} · {d.name || "Walk-in customer"}
        </strong>
        <b>{d.due ? money(d.due) + " due" : "Paid in full"}</b>
      </div>
      {list.length > 0 && (
        <details open={shown || list.length > 1}>
          <summary>Payment history · {money(d.paid)} received</summary>
          {list.map((r, i) => (
            <p key={i}>
              {r.date} · {r.method}
              <strong>{money(r.amount)}</strong>
            </p>
          ))}
        </details>
      )}
      {d.due > 0 && !shown && (
        <button className="collect" onClick={() => toggle(true)}>
          Record payment
        </button>
      )}
      {shown && d.due > 0 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!value || date < d.date || date > today) return;
            try {
              onSave(record(d, date, method, value));
            } catch (err) {
              alert(err.message);
            }
          }}
        >
          <div className="pInputs">
            <label>
              Amount (₹)
              <input
                type="number"
                required
                min=".01"
                step=".01"
                max={d.due}
                placeholder="0.00"
                value={value}
                onChange={(e) => set(e.target.value)}
              />
            </label>
            <label>
              Payment date
              <input
                type="date"
                required
                min={d.date}
                max={today}
                value={date}
                onChange={(e) => pick(e.target.value)}
              />
            </label>
            <label>
              Method
              <select value={method} onChange={(e) => select(e.target.value)}>
                {paymentMethods.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
          </div>
          <p>
            <button type="button" onClick={() => set(d.due)}>
              Full balance
            </button>
            <span>Remaining {money(d.due - value)}</span>
          </p>
          <small>
            {method === "UPI"
              ? "Confirm the credit in your bank or UPI app before saving. This invoice is updated manually."
              : "Record money already received. This will update the invoice and Excel totals."}
          </small>
          <div className="actions">
            <button type="button" onClick={() => toggle(false)}>
              Cancel
            </button>
            <button
              disabled={
                !+value || value > d.due || date < d.date || date > today
              }
              className="collect"
            >
              Save payment
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

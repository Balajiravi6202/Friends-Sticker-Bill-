import { toPaise } from "./shared/format.js";
import React, { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  IndianRupee,
  CalendarDays,
} from "lucide-react";
import Storage from "./Storage.jsx";
import { entries } from "./receipts.js";
import { phone } from "./mobile.js";

const shift = (d, n) =>
  new Date(Date.parse(d) + 86400000 * n).toISOString().slice(0, 10);
const dayName = (d) =>
  new Date(d).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

export function daily(all, date) {
  const customers = new Map(),
    byDay = new Map();
  let sales = 0,
    received = 0,
    count = 0;
  for (const bill of all) {
    byDay.set(bill.date, (byDay.get(bill.date) || 0) + toPaise(bill.total));
    for (const p of entries(bill))
      if (p.date === date) received += toPaise(p.amount);
    if (bill.date !== date) continue;
    count++;
    sales += toPaise(bill.total);
    const name = bill.name
      .trim()
      .normalize()
      .toLowerCase()
      .replace(/\s+/g, " ");
    const number = phone(bill.phone) || bill.phone.replace(/\D/g, "");
    const key = number
      ? "tel" + number
      : name && name !== "walk-in customer"
        ? "name" + name
        : bill.num;
    if (!customers.has(key))
      customers.set(key, {
        key,
        name: bill.name || "Walk-in customer",
        phone: bill.phone,
        paid: 0,
        due: 0,
        bills: [],
      });
    const c = customers.get(key);
    c.paid += toPaise(bill.paid);
    c.due += toPaise(bill.due);
    c.bills.push(bill);
  }
  const people = [...customers.values()].map((c) => ({
    ...c,
    status: c.due === 0 ? "Fully paid" : c.paid > 0 ? "Part paid" : "Unpaid",
  }));
  return { people, count, sales, received, byDay };
}
export default function DailySales({ all, date, choose, today, money, open }) {
  const [filter, set] = useState("All");
  const { people, count, sales, received, byDay } = daily(all, date);
  const days = Array.from({ length: 7 }, (_, i) => shift(date, i - 6));
  const max = Math.max(1, ...days.map((d) => byDay.get(d) || 0));
  const list = people.filter((c) => filter === "All" || c.status === filter);
  function change(d) {
    if (d && d.length === 10 && d > "0001-01-07" && d < "9999-12-31") {
      choose(d);
      set("All");
    }
  }
  return (
    <div className="biz">
      <div className="bizTitle">
        <h1>Daily sales</h1>
        <div className="picker">
          <button
            aria-label="Previous day"
            onClick={() => change(shift(date, -1))}
          >
            <ChevronLeft />
          </button>
          <input
            aria-label="Sales date"
            type="date"
            value={date}
            onChange={(e) => change(e.target.value)}
          />
          <button aria-label="Next day" onClick={() => change(shift(date, 1))}>
            <ChevronRight />
          </button>
          <button onClick={() => change(today)}>Today</button>
        </div>
      </div>
      <section className="revenue">
        <div>
          <strong>
            <IndianRupee />
            Sales · {dayName(date)}
          </strong>
          <h2>{money(sales / 100)}</h2>
          <span>
            {count} {count === 1 ? "bill" : "bills"} · {people.length}{" "}
            {people.length === 1 ? "customer" : "customers"}
          </span>
        </div>
        <div>
          <small>Collected on this date</small>
          <strong>{money(received / 100)}</strong>
          <small>Includes payments on older bills</small>
        </div>
        <div>
          <small>Still due on these bills</small>
          <strong>{money(people.reduce((s, c) => s + c.due, 0) / 100)}</strong>
          <small>
            {people.filter((c) => c.due > 0).length} customers with a balance
          </small>
        </div>
      </section>
      <Storage />
      <div className="counts">
        {["Fully paid", "Part paid", "Unpaid"].map((label, i) => {
          const group = people.filter((c) => c.status === label);
          return (
            <button
              key={label}
              aria-pressed={filter === label}
              onClick={() => set(filter === label ? "All" : label)}
            >
              <span>{label}</span>
              <strong>{group.length}</strong>
              <small>
                {money(
                  group.reduce((s, c) => s + (i ? c.due : c.paid), 0) / 100,
                )}{" "}
                {i ? "due" : "paid"}
              </small>
            </button>
          );
        })}
      </div>
      <div className="columns">
        <section>
          <div className="between">
            <h2>Customers · {list.length}</h2>
            {filter !== "All" && (
              <button onClick={() => set("All")}>Show all</button>
            )}
          </div>
          <small>
            Current payment status for bills dated {dayName(date)}. Tap a
            customer for invoices.
          </small>
          {list.map((c) => (
            <details key={c.key} className="person">
              <summary>
                <span>
                  {c.name}
                  <small>
                    {c.phone || "No phone"} · {c.bills.length}{" "}
                    {c.bills.length === 1 ? "bill" : "bills"}
                  </small>
                </span>
                <span>
                  {money((c.paid + c.due) / 100)}
                  <small style={{ color: c.due ? "#a04114" : "#006a56" }}>
                    {c.status}
                    {c.due ? " · " + money(c.due / 100) + " due" : ""}
                  </small>
                </span>
              </summary>
              {c.bills.map((b) => (
                <button key={b.num} onClick={() => open(b)}>
                  {b.num}
                  <span>
                    {money(b.total)} · {b.due ? money(b.due) + " due" : "Paid"}
                  </span>
                  <ChevronRight />
                </button>
              ))}
            </details>
          ))}
          {!list.length && (
            <p className="nothing">
              {count ? "No customers in this group." : "No bills on this date."}
            </p>
          )}
        </section>
        <section>
          <h2>
            <CalendarDays />
            7-day sales
          </h2>
          {days.map((d) => (
            <button
              className="dayBar"
              key={d}
              aria-current={date === d ? "date" : undefined}
              onClick={() => change(d)}
            >
              <span>{dayName(d)}</span>
              <span>
                <span
                  style={{ width: (100 * (byDay.get(d) || 0)) / max + "%" }}
                />
              </span>
              <span>{money((byDay.get(d) || 0) / 100)}</span>
            </button>
          ))}
          <small>
            Customers are grouped by phone, then by name if no number is saved.
            Anonymous bills count separately.
          </small>
        </section>
      </div>
    </div>
  );
}

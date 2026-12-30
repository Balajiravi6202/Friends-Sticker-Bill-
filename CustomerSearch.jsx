import { toPaise } from "./shared/format.js";
import React from "react";
import {
  History,
  UserRoundCheck,
  CircleAlert,
  ArrowUpRight,
} from "lucide-react";
import { phone } from "./mobile.js";
import "./customers.css";

const norm = (s) =>
  String(s || "")
    .trim()
    .normalize()
    .replace(/\s+/g, " ")
    .toLowerCase();
const customerName = (s) => (norm(s) === "walk-in customer" ? "" : norm(s));
const rateKey = (r) =>
  JSON.stringify([norm(r.name), r.unit === "Piece" ? "piece" : "area"]);
const unit = (r) => (r.unit === "Piece" ? "each" : "/ sq ft");

export function directory(all) {
  const numbers = new Map(),
    people = [];
  const ordered = [...all].sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      Number(b.num.slice(4)) - Number(a.num.slice(4)),
  );
  for (const d of ordered) {
    const number = phone(d.phone || "");
    if (!number) continue;
    const name = customerName(d.name);
    if (!numbers.has(number)) numbers.set(number, new Map());
    const group = numbers.get(number);
    if (!group.has(name)) {
      const person = {
        number,
        key: name,
        name: name ? d.name.trim() : "",
        bills: [],
        due: 0,
        rates: new Map(),
      };
      group.set(name, person);
      people.push(person);
    }
    const person = group.get(name);
    person.bills.push(d);
    person.due += toPaise(d.due);
    for (const r of [...d.items].reverse()) {
      const k = rateKey(r);
      if (!person.rates.has(k))
        person.rates.set(k, { item: r, date: d.date, num: d.num });
    }
  }
  return { numbers, people };
}

export function useCustomers(all, b, change) {
  const index = React.useMemo(() => directory(all), [all]);
  const filled = React.useRef(false);
  const group = index.numbers.get(phone(b.phone));
  const current =
    group?.size > 1 && !b.name.trim()
      ? undefined
      : group?.get(customerName(b.name));
  function select(person) {
    filled.current = true;
    change({
      name: person.name || "Walk-in customer",
      phone: person.number.slice(-10),
      consent: false,
    });
  }
  function input(key, value) {
    if (key === "name") {
      filled.current = false;
      change({ name: value, consent: false });
      return;
    }
    let name = filled.current ? "" : b.name;
    filled.current = false;
    const matches = index.numbers.get(phone(value));
    if (matches?.size === 1 && !name.trim()) {
      name = matches.values().next().value.name;
      filled.current = !!name;
    }
    change({ phone: value, name, consent: false });
  }
  let matches = [];
  const digits = b.phone.replace(/\D/g, ""),
    term = customerName(b.name);
  if (!current) {
    if (group) matches = [...group.values()];
    else if (!phone(b.phone)) {
      const partial = digits.replace(/^0/, "");
      if (partial.length >= 3 || (!digits && term.length >= 2)) {
        matches = index.people
          .filter((p) =>
            digits
              ? p.number.slice(-10).includes(partial) ||
                p.number.startsWith(partial)
              : p.key.includes(term),
          )
          .slice(0, 6);
      }
    }
  }
  return { current, matches, select, input, group };
}

export function CustomerPanel({ lookup, money, open }) {
  const { current: p, matches, select, group } = lookup;
  if (!p) {
    if (!matches.length) return null;
    return (
      <div className="customerList">
        <small>
          {group
            ? "Choose the saved customer for this number"
            : "Saved customers"}
        </small>
        {matches.map((m) => (
          <button
            type="button"
            key={m.number + "-" + m.key}
            onClick={() => select(m)}
          >
            <span>{m.name || "Walk-in customer"}</span>
            <span>{m.number.slice(-10)}</span>
            <ArrowUpRight />
          </button>
        ))}
      </div>
    );
  }
  const last = p.bills[0],
    pending = p.bills.filter((d) => d.due > 0);
  return (
    <div className="customerCard">
      <div className="customerTop">
        <strong>
          <UserRoundCheck />
          Returning customer
        </strong>
        <span>
          {p.bills.length} {p.bills.length === 1 ? "bill" : "bills"}
        </span>
      </div>
      <div role="status" className={p.due ? "customerDue" : "customerClear"}>
        {p.due ? (
          <>
            <CircleAlert />
            Previous balance <strong>{money(p.due / 100)}</strong>
          </>
        ) : (
          "No pending balance"
        )}
      </div>
      {p.due > 0 && (
        <details>
          <summary>
            {pending.length} unpaid {pending.length === 1 ? "bill" : "bills"} ·
            separate from this invoice
          </summary>
          {pending.map((d) => (
            <button type="button" key={d.num} onClick={() => open(d)}>
              {d.num} · {d.date}
              <span>{money(d.due)} due</span>
              <ArrowUpRight />
            </button>
          ))}
        </details>
      )}
      <button type="button" onClick={() => open(last)}>
        <History />
        Last bill · {last.date}
        <span>{money(last.total)}</span>
        <ArrowUpRight />
      </button>
      <details open key={p.number + p.key}>
        <summary>Previous prices</summary>
        <div className="pastRates">
          {Array.from(p.rates, ([key, { item, date }]) => (
            <div key={key}>
              <span>
                {item.name}
                <small>{date}</small>
              </span>
              <span>
                {money(item.rate)} {unit(item)}
              </span>
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}
export function LastPrice({ person, item, money, apply }) {
  const previous = person?.rates.get(rateKey(item));
  if (!previous) return null;
  return (
    <div className="lastRate">
      <span>
        Last rate · {money(previous.item.rate)} {unit(item)}
        <small>
          {previous.num} · {previous.date}
        </small>
      </span>
      {+item.rate !== +previous.item.rate && (
        <button type="button" onClick={() => apply(previous.item.rate)}>
          Use rate
        </button>
      )}
    </div>
  );
}

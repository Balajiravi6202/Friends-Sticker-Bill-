import React, { useMemo, useState } from "react";
import { ChevronDown, Phone, ListOrdered, ArrowUpRight } from "lucide-react";
import { collectionQueue } from "../domain/collections.js";
import "./collections.css";

const initialLimit = 3;
const descriptions = {
  Priority: "Oldest unpaid bill first · Larger balance breaks a tie",
  "Highest balance": "Largest total first · Tap a name for unpaid bills",
  "30+ days": "Oldest bill at least 30 days old · Includes newer balances",
};

function oldestBillLabel(age) {
  if (age === null) return "Date unknown";
  if (age === 0) return "Today";
  return "Oldest " + age + (age === 1 ? " day" : " days");
}

export default function CollectionDashboard({ bills, today, open, money }) {
  const [mode, setMode] = useState("Priority");
  const [limit, setLimit] = useState(initialLimit);
  const rows = useMemo(
    () => collectionQueue(bills, today, mode),
    [bills, today, mode],
  );
  return (
    <section className="collections" aria-label="Collection priority">
      <strong>
        <ListOrdered /> Who to follow up with today
      </strong>
      <div className="collectionModes">
        {Object.keys(descriptions).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={mode === option}
            onClick={() => {
              setMode(option);
              setLimit(initialLimit);
            }}
          >
            {option}
          </button>
        ))}
      </div>
      <small aria-live="polite">
        {rows.length
          ? descriptions[mode]
          : mode === "30+ days"
            ? "No unpaid bills aged 30 days or more."
            : "All clear. No unpaid bills."}
      </small>
      {rows
        .slice(0, limit)
        .map(({ key, mobile, name, amount, age, bills }, i) => (
          <details key={key}>
            <summary>
              <span className="collectionRank">{i + 1}</span>
              <span>
                {name}
                <small>
                  {bills.length} {bills.length === 1 ? "bill" : "bills"} ·{" "}
                  {oldestBillLabel(age)}
                </small>
              </span>
              <span>{money(amount / 100)}</span>
              <ChevronDown />
            </summary>
            {mobile && (
              <a href={"tel:+" + mobile}>
                <Phone /> Call {mobile.slice(2)}
              </a>
            )}
            {bills.map((b) => (
              <button type="button" key={b.num} onClick={() => open(b)}>
                <span>
                  {b.num}
                  <small>{b.date}</small>
                </span>
                {money(b.due)} <ArrowUpRight />
              </button>
            ))}
          </details>
        ))}
      {rows.length > initialLimit && (
        <button
          type="button"
          onClick={() =>
            setLimit(limit >= rows.length ? initialLimit : limit + 5)
          }
        >
          {limit >= rows.length
            ? "Show less"
            : "Show more (" + (rows.length - limit) + " left)"}
        </button>
      )}
    </section>
  );
}

import OwnerGate from "./OwnerGate.jsx";
import React from "react";
import { Download } from "lucide-react";
import Workbook from "../Workbook.jsx";
import { downloadCsv } from "../shared/downloads.js";
import { money } from "../shared/format.js";
import { line } from "../domain/billing.js";
export default function BillHistory({ all, q, search, show, onMerge }) {
  function csv() {
    const data = [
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
    downloadCsv(data, "Friends-bills.csv");
  }
  return (
    <>
      <div className="bar tools">
        <h1>Bill history</h1>
      </div>
      <OwnerGate label="CSV & Excel">
        <button onClick={csv}>
          <Download />
          Export CSV
        </button>
        <Workbook all={all} line={line} onMerge={onMerge} />
      </OwnerGate>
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
  );
}

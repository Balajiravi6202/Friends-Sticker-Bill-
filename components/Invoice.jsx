import React from "react";
import { ArrowLeft, Printer } from "lucide-react";
import { Receipt } from "../Payments.jsx";
import BillImage from "../BillImage.jsx";
import { entries } from "../receipts.js";
import { PrintQR } from "../Upi.jsx";
import { money, today } from "../shared/format.js";
import { line } from "../domain/billing.js";
export default function Invoice({
  view,
  actions,
  onBack,
  backLabel,
  postPayment,
}) {
  return (
    <>
      <div className="bar tools">
        <button onClick={onBack}>
          <ArrowLeft />
          {backLabel}{" "}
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
                {r.unit !== "Piece" && r.w + " × " + r.h + " " + r.unit + " · "}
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
  );
}

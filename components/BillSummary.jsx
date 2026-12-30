import React from "react";
import {
  ReceiptText,
  Check,
  Wallet,
  Smartphone,
  CreditCard,
} from "lucide-react";
import { money } from "../shared/format.js";
import { paymentMethods } from "../receipts.js";
import Field from "./Field.jsx";
const icons = { Cash: Wallet, UPI: Smartphone, Card: CreditCard };
export default function BillSummary({ draft, change, amounts, actions }) {
  const { sub, total, due } = amounts;
  const binding = {
    record: draft,
    change,
    type: "number",
    step: 0.01,
    min: 0,
    placeholder: "0",
  };
  return (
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
          <Field
            {...binding}
            field="discount"
            max={sub}
            aria-label="Discount"
          />
        </p>
        <p>
          Tax (%)
          <Field {...binding} field="tax" max={100} aria-label="Tax" />
        </p>
        <hr />
        <p>
          Total amount<strong>{money(total)}</strong>
        </p>
      </div>
      <div className="payment">
        <label>Payment method</label>
        <div className="pair modes">
          {paymentMethods.map((m) => {
            const I = icons[m];
            return (
              <button
                key={m}
                type="button"
                className={draft.mode === m ? "active" : ""}
                onClick={() => change({ mode: m })}
              >
                <I />
                {m}
              </button>
            );
          })}
        </div>
        {draft.mode === "UPI" && (
          <small>Check the bank credit before entering a UPI payment. Leave it blank for a pending bill.</small>
        )}
        <div className="paid">
          <Field
            {...binding}
            field="paid"
            placeholder="0.00"
            label="Amount received (₹)"
            max={Math.max(0, total)}
          />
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
            : actions.enabled && draft.consent
              ? "Save bill & send image"
              : "Save bill & preview image"}
        </button>
      </div>
    </aside>
  );
}

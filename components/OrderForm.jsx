import React from "react";
import { ClipboardList, Check } from "lucide-react";
import { mobile, mobileHint } from "../mobile.js";
import MobileField from "../MobileField.jsx";
import Field from "./Field.jsx";
import { balance } from "../domain/orderWorkbook.js";
import { money } from "../shared/format.js";
export default function OrderForm({ draft, set, commit, say, busy, today }) {
  function field(label, key, type, props) {
    return (
      <Field
        record={draft}
        field={key}
        change={(patch) => set({ ...draft, ...patch })}
        type={type}
        label={label}
        {...props}
      />
    );
  }
  return (
    <section className="booking">
      <h2>
        <ClipboardList />
        {draft.id || "Book an order"}
      </h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const phone = mobile(draft.phone);
          if (!phone) return say(mobileHint);
          if (!draft.name.trim() || !draft.work.trim())
            return say("Enter a customer and work description.");
          if (+draft.advance > +draft.amount)
            return say("Advance exceeds the order value.");
          commit({
            ...draft,
            phone,
            name: draft.name.trim(),
            work: draft.work.trim(),
            qty: +draft.qty,
            amount: +draft.amount,
            advance: +draft.advance,
          });
        }}
      >
        <div className="bookGrid">
          {field("Customer name", "name", "text", {
            required: true,
            maxLength: 100,
          })}
          <MobileField
            value={draft.phone}
            onChange={(phone) => set({ ...draft, phone })}
          />
          {field("Booking date", "date", "date", {
            required: true,
            max: draft.done || today,
          })}
          {field("Delivery date", "delivery", "date", {
            required: true,
            min: draft.date,
          })}
          <div className="wide">
            {field("Work description", "work", "text", {
              required: true,
              placeholder: "e.g. 8 × 4 ft vinyl banner",
              maxLength: 500,
            })}
          </div>
          {field("Quantity", "qty", "number", {
            required: true,
            min: 1,
            max: 999999,
          })}
          {field("Total order value (₹)", "amount", "number", {
            required: true,
            min: 0,
            step: 0.01,
            max: 999999999,
          })}
          {field("Advance received (₹)", "advance", "number", {
            placeholder: "0.00",
            min: 0,
            max: +draft.amount,
            step: 0.01,
          })}
          <div className="remaining">
            Balance <strong>{money(balance(draft))}</strong>
          </div>
          <div className="wide">
            {field("Notes", "notes", "text", {
              maxLength: 1000,
              placeholder: "Colour, measurements, design or delivery notes",
            })}
          </div>
        </div>
        <small>
          Orders and advances stay separate from invoiced sales. Completing an
          order does not mark it paid.
        </small>
        <div className="actions">
          <button
            type="button"
            onClick={() => {
              set(null);
              say("");
            }}
          >
            Cancel
          </button>
          <button className="primary" disabled={busy}>
            <Check />
            Save order
          </button>
        </div>
      </form>
    </section>
  );
}

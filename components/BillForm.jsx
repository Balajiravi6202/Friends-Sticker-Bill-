import React from "react";
import { CalendarDays, UserRound } from "lucide-react";
import { mobile, mobileHint } from "../mobile.js";
import MobileField from "../MobileField.jsx";
import { CustomerPanel } from "../CustomerSearch.jsx";
import { money } from "../shared/format.js";
import { line, totals } from "../domain/billing.js";
import Field from "./Field.jsx";
import BillItems from "./BillItems.jsx";
import BillSummary from "./BillSummary.jsx";
export default function BillForm({
  draft,
  change,
  customers,
  actions,
  shop,
  num,
  show,
  onCreate,
}) {
  const amounts = totals(draft);
  const { sub, total, due } = amounts;
  async function save(e) {
    e.preventDefault();
    if (
      !draft.items.length ||
      draft.items.some((r) => !r.name.trim() || !line(r))
    )
      return alert("Add an item with a name and a positive amount.");
    if (+draft.discount > sub || due < 0 || !Number.isFinite(total))
      return alert("Check the discount and amount received.");
    if (actions.busy) return;
    const phone = mobile(draft.phone);
    if (!phone) return alert(mobileHint);
    if (!actions.validate(draft))
      return alert("Enter a valid Indian WhatsApp number.");

    return onCreate({ ...draft, phone, shop, num, ...amounts });
  }
  return (
    <form onSubmit={save}>
      <div className="bar title">
        <h1>New bill</h1>
        <b>#{num}</b>
        <label className="date">
          <CalendarDays />
          <input
            type="date"
            required
            value={draft.date}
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
                value={draft.phone}
                onChange={(value) => customers.input("phone", value)}
              />

              <Field
                label="Customer name"
                field="name"
                placeholder="Walk-in customer"
                autoComplete="off"
                record={draft}
                change={({ name }) => customers.input("name", name)}
              />
            </div>
            <CustomerPanel lookup={customers} money={money} open={show} />
            {actions.option(draft, change)}
          </section>
          <BillItems
            items={draft.items}
            person={customers.current}
            change={change}
          />
          <section>
            <Field
              label="Bill notes"
              field="note"
              placeholder="Add a note for the customer (optional)"
              record={draft}
              change={change}
            />
          </section>
        </div>
        <BillSummary
          key={num}
          draft={draft}
          change={change}
          amounts={amounts}
          actions={actions}
        />
      </div>
    </form>
  );
}

import React from "react";
import { CalendarDays, UserRound } from "lucide-react";
import { mobile, mobileHint } from "../mobile.js";
import MobileField from "../MobileField.jsx";
import { CustomerPanel } from "../CustomerSearch.jsx";
import { money } from "../shared/format.js";
import { completeItem, totals } from "../domain/billing.js";
import Field from "./Field.jsx";
import { billWithEntry } from "../domain/itemEntry.js";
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
  const summary = React.useRef(null);
  const itemPanel = React.useRef(null);
  const bill = billWithEntry(draft);
  const amounts = totals(bill);
  function backToItems() {
    itemPanel.current?.scrollIntoView({ block: "start" });
  }
  const { sub, total, due } = amounts;
  async function save(e) {
    e.preventDefault();
    if (!bill.items.length || (draft.entry && !completeItem(draft.entry.item))) {
      backToItems();
      itemPanel.current?.querySelector(".finishItem")?.click();
      return;
    }
    if (+draft.discount > sub || due < 0 || !Number.isFinite(total))
      return alert("Check the discount and amount received.");
    if (actions.busy) return;
    const phone = mobile(draft.phone);
    if (!phone) return alert(mobileHint);
    if (!actions.validate(draft))
      return alert("Enter a valid Indian WhatsApp number.");

    return onCreate({ ...bill, phone, shop, num, ...amounts });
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
            panel={itemPanel}
            entry={draft.entry}
            readyItems={bill.items}
            total={total}
            review={() => summary.current?.scrollIntoView({ block: "start" })}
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
        <div ref={summary} className="billReview">
          <button type="button" className="returnItems" onClick={backToItems}>
            ↑ Back to items ({bill.items.length})
          </button>
          <BillSummary
            key={num}
            draft={draft}
            change={change}
            amounts={amounts}
            actions={actions}
          />
        </div>
      </div>
    </form>
  );
}

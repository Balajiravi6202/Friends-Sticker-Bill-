import React from "react";
import { CalendarDays, UserRound } from "lucide-react";
import { mobile, mobileHint } from "../mobile.js";
import MobileField from "../MobileField.jsx";
import { CustomerPanel } from "../CustomerSearch.jsx";
import { money } from "../shared/format.js";
import { completeItem, totals } from "../domain/billing.js";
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
  const [editing, edit] = React.useState(null);
  const summary = React.useRef(null);
  const itemPanel = React.useRef(null);
  function openItem(index) {
    edit(index);
    requestAnimationFrame(() => {
      const panel = itemPanel.current;
      if (!panel) return;
      const editor = panel.querySelector(".itemEditor");
      const target = editor || panel;
      const bounds = target.getBoundingClientRect();
      if (bounds.top < 0 || bounds.bottom > window.innerHeight)
        target.scrollIntoView({ block: "start" });
      if (editor) {
        const field = editor.querySelector("input:invalid") || editor.querySelector("input");
        field?.focus({ preventScroll: true });
        if (field && field.value && field.type === "text") field.select();
      }
    });
  }
  const amounts = totals(draft);
  const { sub, total, due } = amounts;
  async function save(e) {
    e.preventDefault();
    const invalid = draft.items.findIndex((item) => !completeItem(item));
    if (invalid >= 0) {
      openItem(invalid);
      return;
    }
    if (!draft.items.length) {
      openItem(null);
      return alert("Add at least one item.");
    }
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
            panel={itemPanel}
            editing={editing}
            openItem={openItem}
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
          <button type="button" className="returnItems" onClick={() => openItem(null)}>
            ↑ Back to items ({draft.items.length})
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

import React from "react";
import {
  Sticker,
  Scroll,
  PanelTop,
  Lightbulb,
  Package,
  Plus,
  Trash2, Copy, Check, ArrowRight, Pencil, Search,
} from "lucide-react";
import { LastPrice } from "../CustomerSearch.jsx";
import { money, round } from "../shared/format.js";
import { line, area, newItem, completeItem } from "../domain/billing.js";
import Field from "./Field.jsx";
import "./billItems.css";
const services = [
  ["Sticker", Sticker, "Piece"],
  ["Flex print", Scroll, "Feet"],
  ["Vinyl print", PanelTop, "Feet"],
  ["LED board", Lightbulb, "Feet"],
];

export default function BillItems({
  items, change, person, editing, openItem, total, review, panel,
}) {
  const [query, search] = React.useState("");
  const list = React.useRef(null);
  const current = items[editing];
  const pending = items.findIndex((item) => !completeItem(item));
  const term = items.length > 4 ? query.trim().toLowerCase() : "";
  const rows = items.map((item, index) => ({ item, index })).reverse()
    .filter(({ item, index }) => !term || item.name.toLowerCase().includes(term)
      || String(index + 1) === term);

  function add(item) {
    search("");
    if (list.current) list.current.scrollTop = 0;
    change({ items: [...items, item] });
    openItem(items.length);
  }
  function finish() {
    openItem(completeItem(current) ? null : editing);
  }
  function nextField(event) {
    if (event.key !== "Enter" || event.nativeEvent.isComposing ||
        event.target.tagName !== "INPUT") return;
    event.preventDefault();
    if (!event.target.reportValidity()) return;
    const fields = [...event.currentTarget.querySelectorAll("input")];
    const next = fields[fields.indexOf(event.target) + 1];
    if (next) next.focus();
    else finish();
  }
  function update(patch) {
    change({ items: items.map((item, i) =>
      i === editing ? { ...item, ...patch } : item) });
  }
  function remove() {
    change({ items: items.filter((_, i) => i !== editing) });
    search("");
    openItem(null);
  }
  return (
    <section className="itemDesk" ref={panel}>
      <h2><Package /> Bill items <b>{items.length}</b></h2>
      <div className="quick">
        {services.map(([name, Icon, unit]) => (
          <button key={name} type="button" onClick={() => add(newItem(name, unit))}>
            <i><Icon /></i>{name}
          </button>
        ))}
      </div>
      <button type="button" className="add" onClick={() => add(newItem())}>
        <Plus /> Add custom item
      </button>
      {current && (
        <div className="itemEditor" key={editing} onKeyDown={nextField}>
          <div className="itemTools">
            <strong>Item #{editing + 1}</strong>
            <button type="button" onClick={() => add({ ...current })}>
              <Copy /> Duplicate
            </button>
          </div>
          <Item item={current} person={person} change={update} remove={remove} />
          <button type="button" className="finishItem"
            onClick={finish}>
            <Check /> {completeItem(current) ? "Done" : "Complete item"}
          </button>
        </div>
      )}
      {items.length > 0 && (
        <>
          <div className="itemTotal">
            <div><span>Bill total</span><strong>{money(total)}</strong></div>
            <button type="button" onClick={() => pending >= 0 ? openItem(pending) : review()}>
              {pending >= 0 ? "Finish #" + (pending + 1) : "Review bill"} <ArrowRight />
            </button>
          </div>
          {items.length > 4 && (
            <div className="itemSearch">
              <Search aria-hidden="true" />
              <input type="search" placeholder="Find by name or item number"
                aria-label="Find bill item" value={query}
                onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
                onChange={(e) => {
                  search(e.target.value);
                  list.current.scrollTop = 0;
                }} />
            </div>
          )}
          <div className="itemList" ref={list} role="group" aria-label="Items, newest first">
            {rows.map(({ item, index }) => (
              <button type="button" key={index} aria-pressed={index === editing}
                onClick={() => openItem(index)}>
                <span className="itemNumber">{index + 1}</span>
                <span className="itemText">
                  <span>{item.name.trim() || "Custom item"}</span>
                  <small>Qty {item.qty || "–"}{item.unit !== "Piece" &&
                    " · " + (item.w || "–") + " × " + (item.h || "–") +
                    (item.unit === "Feet" ? " ft" : " in")}</small>
                </span>
                {completeItem(item) ? <span>{money(line(item))}</span> :
                  <span className="needsItem">Incomplete</span>}
                <Pencil aria-hidden="true" />
              </button>
            ))}
            {!rows.length && <p>No matching items</p>}
          </div>
        </>
      )}
    </section>
  );
}
function Item({ item, change, person, remove }) {
  const binding = { record: item, change, required: true };
  const decimal = {
    ...binding,
    type: "number",
    min: 0.01,
    step: 0.01,
    placeholder: "0",
  };
  const piece = item.unit === "Piece";
  return (
    <div className="item">
      <div className="fields">
        <Field
          {...binding}
          label="Item description"
          field="name"
          placeholder="Item name"
        />
        <label>
          Unit
          <select
            value={item.unit}
            onChange={(e) => change({ unit: e.target.value })}
          >
            <option>Piece</option>
            <option value="Feet">Sq ft (ft)</option>
            <option value="Inches">Sq ft (in)</option>
          </select>
        </label>
        <Field
          {...binding}
          label="Qty"
          field="qty"
          type="number"
          min={1}
          step={1}
        />
        <Field
          {...decimal}
          label={piece ? "Rate (₹)" : "₹ / sq ft"}
          field="rate"
        />
        <button type="button" aria-label="Remove item" onClick={remove}>
          <Trash2 />
        </button>
      </div>
      <LastPrice
        person={person}
        item={item}
        money={money}
        apply={(rate) => change({ rate })}
      />
      {!piece && (
        <div className="pair">
          {["w", "h"].map((key) => (
            <div key={key}>
              <Field
                {...decimal}
                label={
                  (key === "w" ? "Width" : "Height") + " (" + item.unit + ")"
                }
                field={key}
              />
            </div>
          ))}
        </div>
      )}
      <p>
        {piece ? "Amount" : round(area(item) * item.qty) + " sq ft"}
        <strong>{money(line(item))}</strong>
      </p>
    </div>
  );
}

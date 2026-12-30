import React from "react";
import {
  Sticker,
  Scroll,
  PanelTop,
  Lightbulb,
  Package,
  Plus,
  Trash2,
} from "lucide-react";
import { LastPrice } from "../CustomerSearch.jsx";
import { money, round } from "../shared/format.js";
import { line, area, newItem } from "../domain/billing.js";
import Field from "./Field.jsx";
const services = [
  ["Sticker", Sticker, "Piece"],
  ["Flex print", Scroll, "Feet"],
  ["Vinyl print", PanelTop, "Feet"],
  ["LED board", Lightbulb, "Feet"],
];

export default function BillItems({ items, change, person }) {
  function add(name, unit) {
    change({ items: [...items, newItem(name, unit)] });
  }
  function update(index, patch) {
    change({
      items: items.map((item, i) =>
        i === index ? { ...item, ...patch } : item,
      ),
    });
  }
  return (
    <section>
      <h2>
        <Package />
        Bill items <b>{items.length}</b>
      </h2>
      <div className="quick">
        {services.map(([name, Icon, unit]) => (
          <button key={name} type="button" onClick={() => add(name, unit)}>
            <i>
              <Icon />
            </i>
            {name}
          </button>
        ))}
      </div>

      {items.map((item, index) => (
        <Item
          key={index}
          item={item}
          person={person}
          change={(patch) => update(index, patch)}
          remove={() => change({ items: items.filter((_, i) => i !== index) })}
        />
      ))}
      <button type="button" className="add" onClick={() => add()}>
        <Plus />
        Add custom item
      </button>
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

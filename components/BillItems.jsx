import React, { useRef, useState } from "react";
import {
  Plus, Check, ArrowRight, Pencil, Trash2, Copy, Search, Sticker,
  ScrollText, PanelsTopLeft, Lightbulb, Undo2, PackageOpen, X, ReceiptText,
} from "lucide-react";
import { LastPrice } from "../CustomerSearch.jsx";
import { money } from "../shared/format.js";
import { line, newItem, completeItem } from "../domain/billing.js";
import "./billItems.css";

const services = [
  ["Sticker", Sticker, "coral"],
  ["Flex print", ScrollText, "purple"],
  ["Vinyl print", PanelsTopLeft, "blue"],
  ["LED board", Lightbulb, "amber"],
];

export default function BillItems({
  items, readyItems, entry, change, person, total, review, panel,
}) {
  const editor = useRef(null);
  const list = useRef(null);
  const [query, search] = useState("");
  const [error, warn] = useState("");
  const [removed, remember] = useState(null);
  const [feedback, setFeedback] = useState(null);
  React.useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(null), 1500);
    return () => clearTimeout(timer);
  }, [feedback]);
  function highlight(row, action) {
    setFeedback({ row, action });
  }
  const index = entry?.index ?? null;
  const editing = index !== null;
  const item = entry?.item ?? newItem();
  const piece = item.unit === "Piece";
  const term = items.length > 4 ? query.trim().toLowerCase() : "";
  const rows = items.map((row, i) => ({ row, i })).reverse()
    .filter(({ row, i }) => !term || row.name.toLowerCase().includes(term)
      || String(i + 1) === term);

  function update(patch) {
    warn("");
    const next = { ...item, ...patch };
    const blank = !editing && !next.name && !next.rate && +next.qty === 1 &&
      next.unit === "Piece" && !next.w && !next.h;
    change({ entry: blank ? null : { index, item: next } });
  }
  function focus(field) {
    const input = editor.current?.querySelector('[data-key="' + field + '"]');
    input?.focus();
    input?.select();
  }
  function reset(patch = {}) {
    change({ entry: null, ...patch });
    warn("");
  }
  function commit(goToPayment = false) {
    if (!entry && goToPayment && items.length) return review();
    if (!completeItem(item)) {
      const invalid = [...editor.current.querySelectorAll("input")].find(
        el => !el.value.trim() || !el.validity.valid,
      );
      warn(invalid ? "Check " + invalid.getAttribute("aria-label").toLowerCase() + "."
        : "Item amount must be at least ₹0.01.");
      (invalid || editor.current.querySelector('[data-key="rate"]')).focus();
      return;
    }
    highlight(index ?? items.length, editing ? "Updated" : "Added");
    reset({ items: readyItems });
    search("");
    remember(null);
    if (list.current) list.current.scrollTop = 0;
    if (goToPayment) requestAnimationFrame(review);
    else focus("name");
  }
  function edit(i) {
    if (entry && index !== i) {
      warn("Add or clear the current item first.");
    } else {
      warn("");
      setFeedback(null);
      change({ entry: { index: i, item: { ...items[i] } } });
    }
    editor.current.scrollIntoView({ block: "nearest" });
    focus("name");
  }
  function remove() {
    setFeedback(null);
    remember({ index, item: items[index] });
    reset({ items: items.filter((_, i) => i !== index) });
    search("");
  }
  function undo() {
    const next = [...items];
    next.splice(removed.index, 0, removed.item);
    highlight(removed.index, "Restored");
    change({ items: next });
    remember(null);
  }
  function enter(e) {
    if (e.key !== "Enter" || e.nativeEvent.isComposing || e.target.tagName !== "INPUT") return;
    e.preventDefault();
    const fields = [...editor.current.querySelectorAll("input")];
    const next = fields[fields.indexOf(e.target) + 1];
    if (next) { next.focus(); next.select(); }
    else commit();
  }
  function field(key, label, placeholder = "0") {
    const numeric = key !== "name";
    return (
      <label>
        {label}
        <input data-key={key} aria-label={label} value={item[key]}
          autoComplete="off" type={numeric ? "number" : "text"}
          inputMode={numeric ? (key === "qty" ? "numeric" : "decimal") : "text"}
          step={numeric ? (key === "qty" ? 1 : 0.01) : undefined}
          min={numeric ? (key === "qty" ? 1 : 0.01) : undefined}
          placeholder={placeholder} enterKeyHint={key === "rate" ? "done" : "next"}
          onFocus={e => { if (numeric) e.target.select(); }}
          onChange={e => update({ [key]: e.target.value })} />
      </label>
    );
  }
  return (
    <section className="itemDesk" ref={panel}>
      <div className="deskHeading">
        <h2>
          {editing ? <Pencil aria-hidden="true" /> : <PackageOpen aria-hidden="true" />}
          {editing ? "Edit item #" + (index + 1) : "Bill items"}
        </h2>
        {entry ? <button type="button" onClick={() => reset()}><X aria-hidden="true" />{editing ? "Cancel" : "Clear"}</button>
          : <span role="status" className={feedback ? "deskSuccess" : ""}>
            {feedback ? <><Check aria-hidden="true" />{feedback.action} #{feedback.row + 1}</>
              : items.length + " added"}
          </span>}
      </div>
      <div className="itemEditor" ref={editor} onKeyDown={enter}>
        <div className="itemPresets">
          {services.map(([name, Icon, tint]) => (
            <button key={name} data-tint={tint} type="button" aria-pressed={item.name === name}
              onClick={() => {
                const unit = name === "Sticker" ? "Piece" : "Feet";
                update({ name, unit, ...(unit !== item.unit ? { rate: "", h: "", w: "" } : {}) });
                requestAnimationFrame(() => focus(unit === "Piece" ? "rate" : "w"));
              }}>
              <Icon className="serviceIcon" aria-hidden="true" />
              {name}
              {item.name === name && <Check className="serviceTick" aria-hidden="true" />}
            </button>
          ))}
        </div>
        <div className="nameUnit">
          {field("name", "Item name", "Type or choose above")}
          <label>Unit
            <select value={item.unit} onChange={e => update({ unit: e.target.value })}>
              <option>Piece</option>
              <option value="Feet">Sq ft (ft)</option>
              <option value="Inches">Sq ft (in)</option>
            </select>
          </label>
        </div>
        {!piece && <div className="sizeEntry">
          {field("w", item.unit === "Feet" ? "Width (ft)" : "Width (in)")}
          {field("h", item.unit === "Feet" ? "Height (ft)" : "Height (in)")}
        </div>}
        <div className="priceEntry">
          {field("qty", "Qty")}
          {field("rate", piece ? "Rate (₹)" : "₹ / sq ft")}
          <button type="button" className="finishItem" onClick={() => commit()}>
            {editing ? <Check /> : <Plus />}{editing ? "Update" : "Add"}
          </button>
        </div>
        <LastPrice person={person} item={item} money={money} apply={rate => update({ rate })} />
        {error && <div role="alert">{error}</div>}
        {entry && <div className="entryDetails">
          {editing && <>
            <button type="button" onClick={remove}><Trash2 /> Delete</button>
            <button type="button" disabled={!completeItem(item)} onClick={() => {
              highlight(readyItems.length, "Duplicated");
              reset({ items: [...readyItems, { ...item }] });
              search("");
              remember(null);
              list.current.scrollTop = 0;
            }}><Copy /> Duplicate</button>
          </>}
          <strong>{money(line(item))}</strong>
        </div>}
      </div>
      {(items.length > 0 || completeItem(item)) && <div className="itemTotal">
        <div><span><ReceiptText aria-hidden="true" /> Bill total</span><strong>{money(total)}</strong></div>
        <button type="button" onClick={() => commit(true)}>Payment <ArrowRight /></button>
      </div>}
      {removed && !editing && <div className="undoEntry">
        Item removed <button type="button" onClick={undo}><Undo2 aria-hidden="true" /> Undo</button>
      </div>}
      {items.length > 4 && <div className="itemSearch">
        <Search aria-hidden="true" />
        <input type="search" placeholder="Find item or #" aria-label="Find bill item"
          value={query} onKeyDown={e => { if (e.key === "Enter") e.preventDefault(); }}
          onChange={e => { search(e.target.value); list.current.scrollTop = 0; }} />
      </div>}
      <div className="itemList" ref={list}>
        {rows.map(({ row, i }) => (
          <button type="button" key={i} className={feedback?.row === i ? "rowUpdated" : ""}
            aria-pressed={i === index} onClick={() => edit(i)}>
            <span className="itemNumber">{i + 1}</span>
            <span className="itemText">
              <span>{row.name}</span>
              <small>{row.unit !== "Piece" && row.w + " × " + row.h +
                (row.unit === "Feet" ? " ft · " : " in · ")}{row.qty} × {money(row.rate)}</small>
            </span>
            <span>{money(line(row))}</span><Pencil aria-hidden="true" />
          </button>
        ))}
        {term && !rows.length && <p>No matching items</p>}
      </div>
    </section>
  );
}

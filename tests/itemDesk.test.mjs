import test from "node:test";
import assert from "node:assert/strict";
import { completeItem, newItem, totals, emptyBill } from "../domain/billing.js";

test("collapsed bill rows retain required fields and numeric constraints", () => {
  const item = { ...newItem("Vinyl", "Feet"), rate: "25.50", w: "2", h: "3" };
  assert.equal(completeItem(item), true);
  for (const patch of [{ name: " " }, { rate: "" }, { rate: -1 }, { rate: "1.001" },
    { w: 0 }, { h: "" }, { qty: 1.5 }, { qty: 0 }])
    assert.equal(completeItem({ ...item, ...patch }), false);
  assert.equal(completeItem({ ...item, unit: "Piece", w: "", h: "" }), true);
});

test("a large bill includes all rows after a duplicate and a price edit", () => {
  const items = Array.from({ length: 50 }, () => ({ ...newItem("Sticker"), rate: "10" }));
  items.push({ ...items[0], rate: "22.50" });
  assert.ok(items.every(completeItem));
  assert.equal(totals({ ...emptyBill(), items }).total, 522.5);
});

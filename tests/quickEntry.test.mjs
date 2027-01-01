import test from "node:test";
import assert from "node:assert/strict";
import { billWithEntry, matchingItems } from "../domain/itemEntry.js";
import { emptyBill, newItem, totals } from "../domain/billing.js";

test("completed entry is counted once when going straight to payment", () => {
  const original = {
    ...emptyBill(),
    entry: { index: null, item: { ...newItem("Sticker"), qty: 3, rate: "20" } },
  };
  const bill = billWithEntry(original);
  assert.equal(original.items.length, 0);
  assert.equal(bill.items.length, 1);
  assert.equal(totals(billWithEntry(bill)).total, 60);
  assert.ok(!Object.hasOwn(bill, "entry"));
});
test("editing retains invoice order and includes square-foot conversion", () => {
  const items = ["Sticker", "Print"].map((name) => ({
    ...newItem(name),
    rate: 5,
  }));
  const item = { ...newItem("Flex", "Inches"), w: 24, h: 36, rate: 10 };
  const bill = billWithEntry({
    ...emptyBill(),
    items,
    entry: { index: 0, item },
  });
  assert.deepEqual(
    bill.items.map((row) => row.name),
    ["Flex", "Print"],
  );
  assert.equal(totals(bill).total, 65);
  assert.equal(items[0].name, "Sticker");
});
test("unfinished edits do not overwrite saved rows in a draft", () => {
  const items = [{ ...newItem("Sticker"), rate: 50 }];
  const draft = { ...emptyBill(), items, entry: { index: 0, item: newItem() } };
  assert.equal(totals(billWithEntry(draft)).total, 50);
});

test("search uses the invoice row number and keeps newest items first", () => {
  const items = ["Sticker", "Vinyl", "Bike sticker"].map((name) =>
    newItem(name),
  );
  const indexes = (query) => matchingItems(items, query).map(({ i }) => i);
  assert.deepEqual(indexes("  "), [2, 1, 0]);
  assert.deepEqual(indexes("  STICKER "), [2, 0]);
  assert.deepEqual(indexes("2"), [1]);
  assert.deepEqual(indexes("missing"), []);
  assert.equal(items[0].name, "Sticker");
});

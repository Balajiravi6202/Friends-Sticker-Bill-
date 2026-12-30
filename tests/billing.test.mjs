import test from "node:test";
import assert from "node:assert/strict";
import { unzipSync, strFromU8 } from "fflate";
import { emptyBill, newItem, line, totals } from "../domain/billing.js";
import { balance, sheet, writeFile } from "../domain/orderWorkbook.js";
import { record, parseLog, logText } from "../receipts.js";
import { nextNumber } from "../ledger.js";
import { nextId } from "../shared/ids.js";
import { csvText } from "../shared/downloads.js";
import { phone } from "../mobile.js";

test("new drafts do not share items", () => {
  const first = emptyBill(),
    second = emptyBill();
  first.items.push(newItem("Sticker"));
  assert.deepEqual(second.items, []);
});
test("inch and foot prices agree, piece prices ignore old dimensions", () => {
  const item = { qty: 2, rate: "10.25", unit: "Feet", w: 2, h: 3 };
  assert.equal(line(item), 123);
  assert.equal(line({ ...item, unit: "Inches", w: 24, h: 36 }), 123);
  assert.equal(line({ ...item, unit: "Piece" }), 20.5);
});
test("discount precedes tax and split payments reconcile to the paise", () => {
  const bill = {
    ...emptyBill(),
    items: [{ ...newItem(), qty: 2, rate: "55.50" }],
    discount: "10",
    tax: "18",
    paid: "50",
  };
  const amounts = totals(bill);
  assert.deepEqual(amounts, {
    sub: 111,
    taxAmt: 18.18,
    total: 119.18,
    due: 69.18,
  });
  const saved = { ...bill, ...amounts };
  assert.throws(() => record(saved, bill.date, "UPI", "69.19"));
  const paid = record(saved, bill.date, "UPI", "69.18");
  assert.equal(paid.due, 0);
  assert.equal(paid.paid, 119.18);
  assert.equal(paid.mode, "Mixed");
  assert.deepEqual(parseLog(logText(paid), paid), paid.payments);
});
test("IDs follow the highest existing value, independent of list order", () => {
  assert.equal(
    nextNumber([{ num: "INV-9999" }, { num: "INV-1000" }]),
    "INV-10000",
  );
  assert.equal(nextId([], "id", "ORD-"), "ORD-0001");
});
test("CSV preserves quotes and escapes spreadsheet formulas after whitespace", () => {
  assert.equal(
    csvText([
      ['A,"B"', " =1+2"],
      ["₹5", "ok"],
    ]),
    '\ufeff"A,""B""","\' =1+2"\r\n"₹5","ok"',
  );
});
test("legacy phone numbers share one customer key", () => {
  for (const value of ["+91 98765-43210", "09876543210", "9876543210"])
    assert.equal(phone(value), "919876543210");
  assert.equal(phone("123"), "");
});
test("order workbook keeps pending and completed orders separate", async () => {
  const order = { id: "ORD-0001", amount: 10.1, advance: 3.05, done: "" };
  assert.equal(balance(order), 7.05);
  const blob = sheet([order, { ...order, id: "ORD-0002", done: "2026-12-01" }]);
  const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  const rows = (n) =>
    strFromU8(files["xl/worksheets/sheet" + n + ".xml"])
      .match(/ORD-\d+/g)
      .sort();
  assert.deepEqual(rows(1), ["ORD-0001", "ORD-0002"]);
  assert.deepEqual(rows(2), ["ORD-0001"]);
  assert.deepEqual(rows(3), ["ORD-0002"]);
});
test("order sync refuses an externally edited file even if size is unchanged", async () => {
  const handle = { getFile: async () => new Blob(["new"]) };
  await assert.rejects(
    writeFile(handle, new Blob(), new Blob(["old"])),
    /External changes/,
  );
});

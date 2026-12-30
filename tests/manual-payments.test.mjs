import assert from "node:assert/strict";
import test from "node:test";
import { record } from "../receipts.js";
import { emptyBill, newItem, totals } from "../domain/billing.js";
import worker from "../worker.js";

test("selecting UPI leaves the full invoice due until a receipt is recorded", () => {
  const bill = {
    ...emptyBill(),
    mode: "UPI",
    items: [{ ...newItem("Sticker"), rate: 500 }],
  };
  const invoice = { ...bill, ...totals(bill) };
  assert.equal(invoice.due, 500);
  const partial = record(invoice, bill.date, "UPI", 125.5);
  assert.equal(partial.due, 374.5);
  const settled = record(partial, bill.date, "Cash", 374.5);
  assert.equal(settled.due, 0);
  assert.equal(settled.paid, 500);
  assert.equal(settled.mode, "Mixed");
  assert.equal(settled.payments.length, 2);
  assert.equal(partial.payments.length, 1);
  assert.throws(() => record(settled, bill.date, "UPI", 500));
});

test("the billing worker does not expose gateway checkout endpoints", async () => {
  for (const path of ["/api/phonepe", "/api/razorpay-test"]) {
    const req = new Request("https://billing.example" + path, { method: "POST" });
    const response = await worker.fetch(req, {});
    assert.equal(response.status, 404);
  }
});

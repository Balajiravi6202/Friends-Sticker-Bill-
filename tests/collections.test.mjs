import test from "node:test";
import assert from "node:assert/strict";
import { collectionQueue, pendingCount } from "../domain/collections.js";

const today = "2027-01-02";
const bill = {
  name: "Test",
  phone: "9000000000",
  date: "2026-12-03",
  due: 12.1,
  num: "A",
};

test("combines name and normalized mobile, sums only unpaid paise and keeps oldest first", () => {
  const newer = {
    ...bill,
    name: " TEST ",
    phone: "+91 90000 00000",
    date: today,
    due: 0.2,
    num: "B",
  };
  const rows = collectionQueue(
    [newer, bill, { ...bill, due: 0, num: "C" }],
    today,
    "30+ days",
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].amount, 1230);
  assert.equal(rows[0].age, 30);
  assert.deepEqual(rows[0].bills, [bill, newer]);
});
test("priority ranks age then balance, supports largest first and 30-day threshold", () => {
  const list = [
    bill,
    { ...bill, name: "B", due: 20, num: "B" },
    { ...bill, name: "C", date: "2026-12-04", due: 100, num: "C" },
  ];
  const order = (mode) => collectionQueue(list, today, mode).map((g) => g.name);
  assert.deepEqual(order(), ["B", "Test", "C"]);
  assert.deepEqual(order("Highest balance"), ["C", "B", "Test"]);
  assert.deepEqual(order("30+ days"), ["B", "Test"]);
});
test("walk-ins stay separate and unusable phone numbers cannot be dialed", () => {
  const rows = collectionQueue(
    ["", "invalid", "", ""].map((phone, num) => ({ ...bill, phone, num })),
    today,
  );
  assert.equal(rows.length, 4);
  assert.ok(rows.every((g) => !g.mobile));
  assert.deepEqual(collectionQueue([{ ...bill, due: 0 }], today), []);
});

test("badge matches the full queue without reading dates or sorting invoices", () => {
  const bills = [
    bill,
    { ...bill, name: " TEST ", phone: "+91 90000 00000", num: "B" },
    { ...bill, name: "Shared mobile", num: "C" },
    { ...bill, phone: "", num: "D" },
    { ...bill, phone: "", num: "E" },
    { ...bill, phone: "", num: "F", due: 0 },
    { ...bill, phone: "", num: "G", due: NaN },
  ];
  assert.equal(pendingCount(bills), 4);
  assert.equal(pendingCount(bills), collectionQueue(bills, today).length);
  assert.equal(
    pendingCount([
      {
        ...bill,
        get date() {
          throw Error("unexpected date access");
        },
      },
    ]),
    1,
  );
  assert.equal(pendingCount([]), 0);
});

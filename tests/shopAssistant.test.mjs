import test from "node:test";
import assert from "node:assert/strict";
import { answer } from "../domain/shopAssistant.js";
const day = "2026-12-31";
const print = (name, qty) => ({ name, unit: "Piece", rate: 25, qty });
const bills = [
  {
    name: "Anu",
    num: "INV-1",
    phone: "9876543210",
    date: "2026-12-27",
    total: 500,
    due: 250,
    items: [print("Board", 20)],
    payments: [
      { amount: 50, date: "2026-12-30", method: "UPI" },
      { amount: 200, date: day, method: "UPI" },
    ],
  },
  {
    name: "Anu",
    num: "INV-2",
    phone: "+91 9876543210",
    date: day,
    total: 100,
    due: 70,
    paid: 30,
    mode: "Cash",
    items: [print("Vinyl", 2), print("Board", 2)],
  },
  {
    name: "Mani",
    num: "INV-3",
    date: "2026-12-28",
    total: 25,
    due: 25,
    items: [print(" vinyl ", 1)],
  },
];
const orders = [
  { id: "ORD-1", name: "Mani", work: "Board", qty: 1, delivery: "2027-01-01" },
  { id: "ORD-2", done: day, delivery: "2027-01-01" },
  { id: "ORD-3", delivery: day },
];
const ask = (q) => answer(q, { bills, orders, day });
test("collections include money received on earlier invoices and legacy receipts", () => {
  for (const q of [
    "இன்னைக்கு collection எவ்வளவு?",
    "இன்று வசூல்",
    "today collection",
  ])
    assert.equal(ask(q).value, "₹230.00");
  assert.equal(ask("Nethu UPI collection").value, "₹50.00");
  assert.equal(ask("இன்று விற்பனை").value, "₹100.00");
  assert.equal(ask("This month sales").value, "₹625.00");
  assert.equal(ask("last month sales").value, "₹0.00");
});
test("customer balances combine phone variants without showing phone numbers", () => {
  const result = ask("யாரெல்லாம் balance வெச்சிருக்காங்க?");
  assert.equal(result.rows.length, 2);
  assert.equal(result.rows[0][2], "₹320.00");
  assert.equal(result.value, "₹345.00");
  assert.ok(!JSON.stringify(result).includes("9876543210"));
});
test("tomorrow crosses the year boundary and excludes completed jobs", () => {
  for (const q of [
    "நாளைக்கு delivery என்ன இருக்கு?",
    "naalaiku delivery",
    "tomorrow orders",
  ]) {
    assert.equal(ask(q).rows.length, 1);
    assert.match(ask(q).rows[0][1], /ORD-1/);
  }
});
test("services combine different casing, rank by units and start Monday", () => {
  for (const q of [
    "இந்த வாரம் அதிகம் விற்ற service எது?",
    "top service",
    "intha week athigama vitha item",
  ]) {
    assert.equal(ask(q).value, "Vinyl");
    assert.equal(ask(q).rows[0][1], "Qty 3");
  }
  assert.equal(ask("last week best selling item").value, "Board");
});
test("no invented records or actions on invalid queries", () => {
  assert.equal(answer("இன்று வசூல்", { day }).value, "₹0.00");
  assert.equal(ask("2026-02-30 sales").value, undefined);
  assert.equal(ask("delete all bills").value, undefined);
  assert.equal(ask("profit").value, undefined);
});

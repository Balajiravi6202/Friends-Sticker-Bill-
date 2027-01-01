import { phone } from "../mobile.js";
import { toPaise } from "../shared/format.js";

// The badge and the dashboard must use identical customer and balance rules.
function* outstandingBills(bills) {
  for (const bill of bills) {
    const amount = toPaise(bill.due);
    if (!Number.isSafeInteger(amount) || amount <= 0) continue;
    const mobile = phone(String(bill.phone || ""));
    const name = String(bill.name || "")
      .trim()
      .replace(/\s+/g, " ");
    const key =
      mobile && name ? mobile + ":" + name.toLowerCase() : "bill:" + bill.num;
    yield { bill, amount, mobile, name, key };
  }
}

export function pendingCount(bills) {
  const keys = new Set();
  for (const { key } of outstandingBills(bills)) keys.add(key);
  return keys.size;
}

export function collectionQueue(bills, today, mode = "Priority") {
  const groups = new Map();
  const now = Date.parse(today);
  for (const { bill, amount, mobile, name, key } of outstandingBills(bills)) {
    const group = groups.get(key) || {
      key,
      mobile,
      name: name || "Walk-in customer",
      amount: 0,
      bills: [],
      age: null,
    };
    group.amount += amount;
    group.bills.push(bill);
    const days = Math.floor((now - Date.parse(bill.date)) / 86400000);
    if (Number.isFinite(days)) group.age = Math.max(0, group.age, days);
    groups.set(key, group);
  }
  const rows = [...groups.values()].filter(
    (g) => mode !== "30+ days" || g.age >= 30,
  );
  for (const row of rows) {
    row.bills.sort((a, b) => (a.date || "~").localeCompare(b.date || "~"));
  }
  return rows.sort((a, b) => {
    const age = (b.age ?? -1) - (a.age ?? -1);
    const balance = b.amount - a.amount;
    return (
      (mode === "Highest balance" ? balance || age : age || balance) ||
      a.key.localeCompare(b.key)
    );
  });
}

import { toPaise } from "./shared/format.js";
export const paymentMethods = ["Cash", "UPI", "Card"];
export const entries = (d) =>
  d.payments ||
  (+d.paid > 0 ? [{ date: d.date, method: d.mode, amount: +d.paid }] : []);
export const logText = (d) =>
  entries(d)
    .map((r) => [r.date, r.method, r.amount.toFixed(2)].join(" | "))
    .join("\n");
export function parseLog(raw, b) {
  if (!raw) return entries(b);
  const list = raw.split("\n").map((row) => {
    const [date, method, v] = row.split(" | "),
      amount = Number(v);
    if (
      !/^\d{4}-\d\d-\d\d$/.test(date) ||
      !paymentMethods.includes(method) ||
      !Number.isFinite(amount) ||
      amount <= 0
    )
      throw Error("Invalid payment record for " + b.num);
    return { date, method, amount };
  });
  if (Math.abs(list.reduce((s, r) => s + r.amount, 0) - b.paid) > 0.001)
    throw Error("Payment total mismatch for " + b.num);
  return list;
}
export function record(d, date, method, value) {
  const paise = toPaise(value),
    due = toPaise(d.due);
  if (!Number.isSafeInteger(paise) || paise <= 0 || paise > due)
    throw Error("Enter an amount within the balance.");
  const payments = [...entries(d), { date, method, amount: paise / 100 }];
  if (payments.length > 900) throw Error("Payment log is full.");
  const mode =
    new Set(payments.map((p) => p.method)).size > 1 ? "Mixed" : method;
  return {
    ...d,
    consent: false,
    payments,
    mode,
    paid: (toPaise(d.paid) + paise) / 100,
    due: (due - paise) / 100,
  };
}

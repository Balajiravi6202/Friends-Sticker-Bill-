import { round, today } from "../shared/format.js";
export const emptyBill = () => ({
  date: today(),
  name: "",
  phone: "",
  items: [],
  discount: "",
  tax: "",
  paid: "",
  mode: "Cash",
  note: "",
});
export const newItem = (name = "", unit = "Piece") => ({
  name,
  unit,
  w: "",
  h: "",
  qty: 1,
  rate: "",
});

export function area(item) {
  return (item.w * item.h) / (item.unit === "Inches" ? 144 : 1);
}
export function line(item) {
  return round(item.qty * item.rate * (item.unit === "Piece" ? 1 : area(item)));
}
export function totals(bill) {
  const sub = round(bill.items.reduce((sum, item) => sum + line(item), 0)),
    taxAmt = round(((sub - bill.discount) * bill.tax) / 100),
    total = round(sub - bill.discount + taxAmt);
  return { sub, taxAmt, total, due: round(total - bill.paid) };
}

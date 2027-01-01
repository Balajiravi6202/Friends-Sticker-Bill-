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

// Collapsed rows have no mounted inputs, so enforce their field constraints here too.
export function completeItem(item) {
  const decimal = (value) => {
    const n = Number(value);
    return Number.isFinite(n) && n >= 0.01 && round(n) === n;
  };
  return Boolean(item.name.trim()) && Number.isInteger(+item.qty) && +item.qty >= 1 &&
    decimal(item.rate) && (item.unit === "Piece" || (decimal(item.w) && decimal(item.h))) &&
    Number.isFinite(line(item)) && line(item) > 0;
}

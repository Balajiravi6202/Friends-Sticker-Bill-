import { mobile, mobileHint, phone } from "../mobile.js";
import { toPaise } from "../shared/format.js";

export function paymentFields(input) {
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (name.length > 80 || /[\x00-\x1f]/.test(name))
    throw Error("Check customer name.");
  const number = input.phone ? mobile(input.phone) : "";
  if (input.phone && !number) throw Error(mobileHint);
  if (
    !/^\d{1,9}(?:\.\d{1,2})?$/.test(String(input.amount)) ||
    toPaise(input.amount) <= 0
  )
    throw Error("Enter a positive amount with up to two decimals.");
  return { name, phone: number, amount: toPaise(input.amount) / 100 };
}

export function knownName(rows, number) {
  const key = phone(number);
  if (!key) return "";
  const names = new Map();
  for (const row of rows) {
    const name = row.name?.trim();
    if (
      name &&
      phone(row.phone || "") === key &&
      name.toLowerCase() !== "walk-in customer"
    )
      names.set(name.toLowerCase(), name);
  }
  return names.size === 1 ? names.values().next().value : "";
}

// Pasted notifications supply suggestions only. They never confirm a payment.
export function fromMessage(text) {
  const value = text.trim();
  if (
    /failed|pending|refunded|request|declined|reversed|processing|debited|unsuccessful/i.test(
      value,
    )
  )
    return null;
  const amount = /(?:₹|INR|Rs\.?)\s*([\d,]+(?:\.\d{1,2})?)(?![\d.])/i;
  const match = value.match(amount);
  if (!match || amount.test(value.slice(match.index + match[0].length)))
    return null;
  const name =
    value.match(
      /\bfrom\s+([^\n:;]+?)(?=\s+(?:via|on|using|at|to|ref|UPI)\b|[\n;]|$)/i,
    )?.[1] ||
    value.match(/^([^\n]+?)\s+(?:paid|sent)\s+(?:you\s+)?(?:₹|INR|Rs)/i)?.[1];
  if (
    !name ||
    !/[\p{L}]/u.test(name) ||
    /[@₹\d]/.test(name) ||
    name.length > 80
  )
    return null;
  return {
    name: name.trim().replace(/[.!]+$/, ""),
    amount: match[1].replaceAll(",", ""),
  };
}

// A receipt reference is for reconciliation only. It is not proof of a credit.
export function transactionId(value = "") {
  if (typeof value !== "string") throw Error("Enter a transaction ID.");
  const raw = value.trim();
  if (!raw) return "";
  if (!/^[a-zA-Z0-9 -]+$/.test(raw))
    throw Error("Enter only the transaction ID, without a label.");
  const id = raw.replace(/[ -]/g, "").toUpperCase();
  if (!/^[A-Z0-9]{6,64}$/.test(id))
    throw Error("Check the transaction ID (6–64 letters or digits).");
  return id;
}
export const duplicateWarning =
  "Transaction ID already recorded. Check Done payments.";

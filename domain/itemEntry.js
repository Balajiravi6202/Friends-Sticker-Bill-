import { completeItem } from "./billing.js";

// Keep unfinished work when navigating between tabs. Never persist editor metadata.
export function billWithEntry({ entry, ...bill }) {
  if (!entry || !completeItem(entry.item)) return bill;
  const items = [...bill.items];
  if (entry.index == null) items.push(entry.item);
  else items[entry.index] = entry.item;
  return { ...bill, items };
}

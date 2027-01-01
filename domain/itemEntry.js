import { completeItem } from "./billing.js";

// Keep unfinished work when navigating between tabs. Never persist editor metadata.
export function billWithEntry({ entry, ...bill }) {
  if (!entry || !completeItem(entry.item)) return bill;
  const items = [...bill.items];
  if (entry.index == null) items.push(entry.item);
  else items[entry.index] = entry.item;
  return { ...bill, items };
}

// Keep the original index so filtered rows edit the correct invoice item.
export function matchingItems(items, query) {
  const term = query.trim().toLowerCase();
  const rows = [];
  for (let i = items.length - 1; i >= 0; i--) {
    const row = items[i];
    if (
      !term ||
      row.name.toLowerCase().includes(term) ||
      String(i + 1) === term
    )
      rows.push({ row, i });
  }
  return rows;
}

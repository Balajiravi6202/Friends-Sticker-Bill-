import { workbook } from "../excel.js";
import { linked } from "../ledger.js";
import { round } from "../shared/format.js";
export const link = "orders.file",
  filename = "Friends-Orders.xlsx";
export const balance = (order) => round(order.amount - order.advance);
export function sheet(orders) {
  const header = [
    "Order ID",
    "Booking date",
    "Delivery date",
    "Customer",
    "Phone",
    "Item / work",
    "Quantity",
    "Order value ₹",
    "Advance ₹",
    "Balance ₹",
    "Status",
    "Completed date",
    "Notes",
  ];
  const rows = [...orders]
    .reverse()
    .map((o) => [
      o.id,
      o.date,
      o.delivery,
      o.name,
      o.phone,
      o.work,
      o.qty,
      o.amount,
      o.advance,
      balance(o),
      o.done ? "Completed" : "Pending",
      o.done,
      o.notes,
    ]);
  return workbook({
    "All orders": [header, ...rows],
    Pending: [header, ...rows.filter((r) => !r[11])],
    Completed: [header, ...rows.filter((r) => r[11])],
  });
}
export async function writeFile(handle, blob, prior) {
  const file = await handle.getFile();
  if (prior) {
    if (file.size !== prior.size)
      throw Error(
        "Order file changed outside this app. Link a new file to avoid overwriting it.",
      );
    const before = new Uint8Array(await prior.arrayBuffer()),
      actual = new Uint8Array(await file.arrayBuffer());
    if (actual.some((x, i) => x !== before[i]))
      throw Error("External changes detected. File left untouched.");
  } else if (file.size)
    throw Error("Choose a new empty file. Existing data was left untouched.");
  const stream = await handle.createWritable();
  try {
    await stream.write(blob);
    await stream.close();
  } catch (err) {
    await stream.abort().catch(() => {});
    throw err;
  }
  await linked({ handle, prior: blob }, link);
}
let queue = Promise.resolve();
export function syncOrders(fn) {
  const run = () =>
    navigator.locks ? navigator.locks.request("friends-orders", fn) : fn();
  queue = queue.then(run, run);
  return queue;
}

import { transfer } from "./transfer.js";
export const ordersKey = "friends.orders.v1";
const field = (k) => (k === ordersKey ? "orders" : k);
export const local = (k, d) =>
  JSON.parse(localStorage.getItem(k) || "null") ?? d;
let snapshot = null,
  writing = false;
export const online = () => !!snapshot;
export const revision = () => snapshot?.version;
export const get = (k, d) =>
  snapshot ? (snapshot.data[field(k)] ?? d) : local(k, d);
export function activate(s) {
  snapshot = s?.mode === "cloud" ? s : null;
}
export const hasMeter = () => snapshot?.format === 2;
export const usage = () => send(null, "?check=storage");
export async function request(body, check = false, base = snapshot) {
  if (check) return send(null, "?check=1");
  return transfer(send, body, base);
}
export async function send(body, query = "") {
  const r = await fetch("/api/cloud" + query, {
    cache: "no-store",
    headers: {
      "X-Friends": "1",
      "X-Friends-Format": "2",
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
  });
  const result = await r.json();
  if (r.status === 401 && body?.action !== "login") {
    window.dispatchEvent(new Event("locked"));
    return { mode: "login" };
  }
  if (!r.ok)
    throw Object.assign(Error(result.error || "Cloud request failed."), {
      status: r.status,
    });
  return result;
}
export async function persist(changes) {
  if (writing) throw Error("A save is in progress. Please wait.");
  if (!snapshot) {
    for (const [key, v] of Object.entries(changes))
      localStorage.setItem(key, JSON.stringify(v));
    return;
  }
  const old = snapshot;
  const data = {
    ...old.data,
    ...Object.fromEntries(
      Object.entries(changes).map(([k, v]) => [field(k), v]),
    ),
  };
  writing = true;
  try {
    const r = await request({ action: "save", version: old.version, data });
    if (
      !Number.isInteger(r.version) ||
      r.version !== old.version + (r.committed || 1) ||
      snapshot !== old
    )
      throw Error("Save not confirmed. Refresh to check your records.");
    activate({ ...old, data, version: r.version });
  } finally {
    writing = false;
  }
}
export async function put(key, value, extra = {}) {
  try {
    await persist({ [key]: value, ...extra });
    return true;
  } catch (e) {
    alert("Save not confirmed. " + e.message);
    return false;
  }
}
export function legacy() {
  const bills = local("bills", []),
    orders = local(ordersKey, []),
    shop = local("shop", null);
  if (!Array.isArray(bills) || !Array.isArray(orders))
    throw Error("Invalid browser records.");
  return { bills, orders, shop };
}

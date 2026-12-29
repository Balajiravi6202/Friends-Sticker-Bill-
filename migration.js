// Preserve cloud payments and order status even if a browser has older copies.
export function planImport(source, data) {
  const conflicts = [];
  let invalid = 0;
  function missing(records, existing, key, valid, fields) {
    const seen = new Map(existing.map(row => [row[key], row]));
    const added = [];
    for (const row of records) {
      if (!row || !valid(row)) {
        invalid++;
        continue;
      }
      const id = row[key];
      const saved = seen.get(id);
      if (saved) {
        if (fields.some(k => String(row[k] ?? "") !== String(saved[k] ?? "")))
          conflicts.push(id);
        continue;
      }
      seen.set(id, row);
      added.push(row);
    }
    return added;
  }
  const addBills = missing(source.bills, data.bills, "num",
    b => /^INV-\d{1,12}$/.test(b.num) && Array.isArray(b.items) &&
      typeof b.name === "string" && typeof b.phone === "string" && Number.isFinite(b.total),
    ["name", "phone", "date", "total"]);
  const addOrders = missing(source.orders, data.orders, "id",
    o => /^ORD-\d{1,12}$/.test(o.id) && typeof o.work === "string",
    ["name", "phone", "date", "work", "amount"]);
  const shop = source.shop;
  return {
    addBills, addOrders, conflicts, invalid,
    skipped: source.bills.length + source.orders.length - addBills.length - addOrders.length,
    shop: !data.shop && typeof shop?.name === "string" && shop.name.trim()
      ? { name: shop.name, phone: String(shop.phone || ""), address: String(shop.address || "") }
      : null,
  };
}

export function combine(data, plan) {
  const merge = (rows, added, key) => added.length
    ? [...rows, ...added].sort((a,b) => Number(b[key].slice(4)) - Number(a[key].slice(4)))
    : rows;
  return {
    ...data,
    bills: merge(data.bills, plan.addBills, "num"),
    orders: merge(data.orders, plan.addOrders, "id"),
    ...(plan.shop ? { shop: plan.shop } : {}),
  };
}

// Only run after authentication, before the billing form becomes editable.
export async function migrate(state, readBrowser, request) {
  if (state.mode !== "cloud" || state.site) return { state };
  let source;
  try {
    source = readBrowser();
  } catch {
    return { state, notice: "Browser records could not be read. Cloud records are shown." };
  }
  for (let attempt = 0; ; attempt++) {
    const plan = planImport(source, state.data);
    const { addBills, addOrders, conflicts, invalid, shop } = plan;
    const notes = [];
    if (conflicts.length)
      notes.push("Different records share these IDs: " + conflicts.slice(0, 5).join(", ") +
        (conflicts.length > 5 ? " …" : "") + ". Cloud versions kept. Review your browser backup.");
    if (invalid) notes.push(invalid + " invalid browser records skipped.");
    if (!addBills.length && !addOrders.length && !shop)
      return { state, notice: notes.join(" ") };
    const data = combine(state.data, plan);
    try {
      const saved = await request({ action: "save", version: state.version, data }, false, state);
      if (saved.mode === "login") return { state: saved };
      if (saved.version !== state.version + (saved.committed || 1)) throw Error("Save not confirmed.");
      notes.unshift("Synced from this browser: " + addBills.length + " bills, " +
        addOrders.length + " orders" + (shop ? " and shop details" : "") + ".");
      return { state: { ...state, data, version: saved.version }, notice: notes.join(" ") };
    } catch (error) {
      if (error.status !== 409 || attempt >= 2) throw error;
      // Re-read and re-plan instead of replaying login or overwriting another device.
      state = await request();
      if (state.mode !== "cloud") return { state };
    }
  }
}

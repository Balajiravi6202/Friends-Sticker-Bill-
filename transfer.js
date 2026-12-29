// Group changed rows only. Browser imports may be larger than one Vercel request.
export function batches(previous, next) {
  const pending = [];
  const fresh = () => ({ bills: [], orders: [] });
  let part = fresh();
  for (const key of ["shop", "upiReceiver"])
    if (
      next[key] !== undefined &&
      JSON.stringify(next[key]) !== JSON.stringify(previous[key])
    )
      part[key] = next[key];
  let bytes = new Blob([JSON.stringify(part)]).size;
  for (const [key, field] of [
    ["bills", "num"],
    ["orders", "id"],
  ]) {
    const old = new Map(previous[key].map((row) => [row[field], row]));
    const seen = new Set();
    for (const row of next[key]) {
      const id = row[field];
      if (seen.has(id)) throw Error("Duplicate record: " + id);
      seen.add(id);
      const before = old.get(id);
      old.delete(id);
      if (before === row) continue;
      const text = JSON.stringify(row);
      if (before && JSON.stringify(before) === text) continue;
      const size = new Blob([text]).size + 1;
      if (size > 3800000) throw Error("Individual record too large.");
      if (
        bytes + size > 3800000 ||
        part.bills.length + part.orders.length >= 1000
      ) {
        pending.push(part);
        part = fresh();
        bytes = 32;
      }
      part[key].push(row);
      bytes += size;
    }
    if (old.size)
      throw Error("Missing records. Refresh to preserve cloud data.");
  }
  pending.push(part);
  return pending;
}

export async function transfer(send, body, base) {
  if (body?.action === "save" && base?.format === 2) {
    let version = body.version;
    const chunks = batches(base.data, body.data);
    for (const data of chunks) {
      const result = await send({ action: "patch", version, data });
      if (result.mode === "login") return result;
      if (result.version !== version + 1)
        throw Error("Save not confirmed. Refresh your records.");
      version = result.version;
    }
    return { version, committed: chunks.length };
  }
  const state = await send(body);
  if (state.format !== 2 || state.mode !== "cloud") return state;
  let after = state.after;
  while (after) {
    const page = await send(
      null,
      "?version=" + state.version + "&after=" + encodeURIComponent(after),
    );
    if (page.mode === "login") return page;
    if (page.version !== state.version || page.after === after)
      throw Error("Records changed. Refresh and try again.");
    state.data.bills.push(...page.data.bills);
    state.data.orders.push(...page.data.orders);
    after = page.after;
  }
  state.data.bills.sort(
    (a, b) => Number(b.num.slice(4)) - Number(a.num.slice(4)),
  );
  state.data.orders.sort(
    (a, b) => Number(b.id.slice(4)) - Number(a.id.slice(4)),
  );
  delete state.after;
  return state;
}

import { test } from "node:test";
import assert from "node:assert/strict";
import { database } from "./database.mjs";
import { records } from "../records.js";
import { transfer, batches } from "../transfer.js";
const api = (db) => (body, query) =>
  records(
    db,
    {
      headers: { "x-friends-format": "2" },
      body,
      method: body ? "POST" : "GET",
      query: Object.fromEntries(new URLSearchParams(query)),
    },
    body?.action,
  );
const old = {
  bills: [{ num: "INV-0001", name: "Alice", phone: "9123456789", paid: 0 }],
  orders: [
    { id: "ORD-0001", name: "alice", phone: "+91 9123456789", work: "Print" },
  ],
  shop: { name: "Friends" },
  upiReceiver: { enabled: false },
};
test("upgrade preserves data, backups, shared customer and payment edits", async () => {
  const db = database(),
    send = api(db);
  db.docs.set("shop", { _id: "shop", version: 8, data: old });
  const state = await transfer(send);
  assert.deepEqual(state.data, old);
  assert.equal(state.version, 9);
  assert.equal(db.docs.get("shop").data, undefined);
  assert.deepEqual(db.docs.get("backup:v1").data, old);
  assert.equal(
    [...db.docs.keys()].filter((k) => k.startsWith("customer:")).length,
    1,
  );
  const next = structuredClone(state.data);
  next.bills[0].paid = 200;
  assert.deepEqual(batches(state.data, next), [
    { bills: next.bills, orders: [] },
  ]);
  const edit = { action: "save", version: 9, data: next };
  await transfer(send, edit, state);
  await assert.rejects(transfer(send, edit, state), { publicStatus: 409 });
  assert.deepEqual((await transfer(send)).data, next);
  assert.deepEqual(db.docs.get("backup:v1").data, old);
  assert.deepEqual(await send(null, "?check=storage"), { used: 440000000 });
});
test("interrupted upgrade rolls back without losing the original", async () => {
  const db = database();
  db.docs.set("shop", { _id: "shop", version: 1, data: old });
  db.bulkWrite = () => {
    throw Error("interrupted");
  };
  await assert.rejects(api(db)(), /interrupted/);
  assert.equal(db.docs.size, 1);
  assert.deepEqual(db.docs.get("shop").data, old);
});
test("over 3.8 MB roundtrip with paged imports and a single-row payment update", async () => {
  const db = database(),
    send = api(db);
  const start = await transfer(send);
  const bills = Array.from({ length: 2400 }, (_, i) => ({
    num: "INV-" + (10000 - i),
    paid: 0,
    note: "ப".repeat(900),
  }));
  const data = { bills, orders: [] };
  assert.ok(Buffer.byteLength(JSON.stringify(data)) > 6000000);
  const checked = async (body, q) => {
    if (body) assert.ok(Buffer.byteLength(JSON.stringify(body)) < 4000000);
    const page = await send(body, q);
    assert.ok(Buffer.byteLength(JSON.stringify(page)) < 4000000);
    return page;
  };
  const saved = await transfer(
    checked,
    { action: "save", version: 0, data },
    start,
  );
  assert.equal(saved.committed, 3);
  const loaded = await transfer(checked);
  assert.deepEqual(loaded.data, data);
  const page = await send();
  await transfer(
    checked,
    {
      action: "save",
      version: loaded.version,
      data: {
        orders: [],
        bills: bills.map((b, i) => (i ? b : { ...b, paid: 300 })),
      },
    },
    loaded,
  );
  assert.equal((await transfer(checked)).data.bills[0].paid, 300);
  await assert.rejects(send(null, "?version=3&after=" + page.after), {
    publicStatus: 409,
  });
});
test("no session or backup documents returned by forged cursors or IDs", async () => {
  const db = database(),
    send = api(db);
  await send();
  await assert.rejects(send(null, "?after=session:token"), {
    publicStatus: 400,
  });
  await assert.rejects(
    send({
      action: "patch",
      version: 0,
      data: { orders: [], bills: [{ num: "shop" }] },
    }),
    { publicStatus: 400 },
  );
});

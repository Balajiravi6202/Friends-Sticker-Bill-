import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { register } from "../qrRegister.js";
import { knownName, paymentFields } from "../domain/qrPayments.js";

test("QR register accepts manual entries, validates optional phone and disallows invalid amounts", () => {
  assert.deepEqual(paymentFields({ amount: "200" }), {
    name: "",
    amount: 200,
    phone: "",
  });
  assert.throws(() => paymentFields({ amount: 50, phone: "1234" }));
  for (const amount of [-1, 0, "NaN", 3.456])
    assert.throws(() => paymentFields({ amount }));
});
test("customer lookup uses a unique match only", () => {
  const rows = [{ name: "Raja", phone: "9876543210" }];
  assert.equal(knownName(rows, "+91 9876543210"), "Raja");
  assert.equal(
    knownName([...rows, { name: "Kumar", phone: "9876543210" }], "9876543210"),
    "",
  );
});
test("pending records require a phone and can only be settled once", async () => {
  let row;
  const collection = {
    insertOne(entry) {
      row = entry;
    },
    findOneAndUpdate(filter, update) {
      if (
        filter.version !== row.version ||
        filter._id !== row._id ||
        filter.done !== row.done
      )
        return null;
      row = {
        ...row,
        ...update.$set,
        version: row.version + update.$inc.version,
      };
      return row;
    },
  };
  const id = randomUUID();
  const call = (action, version, phone = "") =>
    register(
      { db: { collection: () => collection } },
      { action, id, amount: 250, name: "Test", phone, version, done: true },
      (status, data) => ({ status, ...data }),
    );
  assert.equal((await call("registerNew")).status, 400);
  assert.equal(
    (await call("registerNew", undefined, "9876543210")).entry.done,
    null,
  );
  assert.equal((await call("registerEdit", 1)).status, 400);
  const edit = await call("registerEdit", 1, "9876543210");
  assert.equal(edit.entry.phone, "9876543210");
  assert.equal(edit.entry.done, null);

  assert.equal((await call("registerEdit", 1, "9876543210")).status, 409);
  assert.equal((await call("registerDone", 1)).status, 409);
  const settled = await call("registerDone", 2);
  assert.ok(settled.entry.done);
  assert.equal(settled.entry.phone, "9876543210");
  assert.equal((await call("registerDone", 3)).status, 409);
});
test("past verified or manually confirmed rows remain readable and cannot be edited", async () => {
  const original = {
    _id: randomUUID(),
    done: "2026-12-29",
    transactionId: "123456789012",
    version: 1,
  };
  const rows = {
    find: () => ({
      sort: () => ({ limit: () => ({ toArray: () => [original] }) }),
    }),
    findOneAndUpdate(filter) {
      assert.equal(filter.done, null);
      return null;
    },
  };
  const call = (action) =>
    register(
      { db: { collection: () => rows } },
      { action, id: original._id, version: 1, amount: 10, phone: "9876543210" },
      (status, data) => ({ status, ...data }),
    );
  assert.deepEqual((await call("registerList")).items, [original]);
  assert.equal((await call("registerEdit")).status, 409);
});
test("confirmed receipt can be created directly without a phone or prior pending row", async () => {
  const rows = [];
  const db = { db: { collection: () => ({ insertOne: (r) => rows.push(r) }) } };
  const reply = (status, data) => ({ status, ...data });
  const payload = {
    action: "registerPaid",
    id: randomUUID(),
    amount: "120.50",
  };
  assert.equal(
    (await register(db, { ...payload, amount: "0" }, reply)).status,
    400,
  );
  const { entry } = await register(db, payload, reply);
  assert.equal(rows.length, 1);
  assert.equal(entry.amount, 120.5);
  assert.equal(entry.phone, "");
  assert.ok(entry.done);
  assert.equal(entry.done, entry.created);
});

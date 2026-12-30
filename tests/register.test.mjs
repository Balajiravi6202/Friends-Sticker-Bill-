import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { register } from "../qrRegister.js";
import { fromMessage, knownName, paymentFields } from "../domain/qrPayments.js";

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
test("pasted payment text suggests name and amount without confirming receipt", () => {
  assert.deepEqual(fromMessage("Received ₹1,250.50 from Raja via UPI"), {
    name: "Raja",
    amount: "1250.50",
  });
  assert.deepEqual(fromMessage("Raja paid you ₹150"), {
    name: "Raja",
    amount: "150",
  });
  assert.equal(fromMessage("Pending ₹150 from Raja"), null);
  assert.equal(fromMessage("Received ₹150 from Raja and ₹120 from Mani"), null);
});
test("only explicit Done closes a pending entry and stale changes cannot overwrite it", async () => {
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
  assert.equal((await call("registerDone", 1)).status, 409);
  assert.ok((await call("registerDone", 2, "9876543210")).entry.done);
  assert.equal((await call("registerEdit", 3, "9876543210")).status, 409);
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

test("QR receipts use normalized references and handle duplicate conflicts on insert and settlement", async () => {
  const used = new Set();
  const rows = {
    createIndex(keys, options) {
      assert.deepEqual(keys, { transactionId: 1 });
      assert.deepEqual(options, { unique: true, sparse: true });
    },
    insertOne({ transactionId }) {
      if (used.has(transactionId))
        throw Object.assign(Error("Duplicate"), {
          code: 11000,
          keyPattern: { transactionId: 1 },
        });
      used.add(transactionId);
    },
    findOneAndUpdate(filter, update) {
      this.insertOne(update.$set);
      return update.$set;
    },
  };
  const call = (transactionId, action = "registerPaid") =>
    register(
      { db: { collection: () => rows } },
      { id: randomUUID(), action, version: 1, transactionId, amount: 99 },
      (status, result) => ({ status, ...result }),
    );
  const first = await call(" 00ab-1234 5678 ");
  assert.equal(first.entry.transactionId, "00AB12345678");
  assert.equal((await call("00AB12345678")).status, 409);
  const duplicate = await call("00ab12345678", "registerDone");
  assert.equal(duplicate.status, 409);
  assert.match(duplicate.error, /already recorded/);
  assert.equal((await call("wrong!")).status, 400);
  assert.equal((await call("009999999999", "registerDone")).status, 200);
});

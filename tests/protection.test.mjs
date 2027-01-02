import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import {
  dataKey,
  protect,
  readProtected,
  migrateBatch,
} from "../dataProtection.js";
import { database } from "./database.mjs";
import { records } from "../records.js";
import { register } from "../qrRegister.js";
import { checkout } from "../checkout.js";

const key = randomBytes(32);
const secret = key.toString("hex");
const sample = {
  bills: [{ num: "INV-0001", name: "மலர்", phone: "9876543210", due: 175.55 }],
  orders: [{ id: "ORD-0001", work: "sample job" }],
  shop: { name: "sample shop" },
  upiReceiver: { id: "private@bank" },
};
const reply = (status, data) => ({ status, data });

test("key verification survives restart and refuses missing, malformed or changed secrets", async () => {
  const db = database();
  assert.deepEqual(await dataKey(db, secret), key);
  assert.deepEqual(await dataKey(db, secret), key);
  assert(!JSON.stringify([...db.docs.values()]).includes(secret));
  for (const invalid of ["", "bad", randomBytes(32).toString("hex")]) {
    await assert.rejects(dataKey(db, invalid), { publicStatus: 503 });
  }
  assert.deepEqual(await dataKey(db, secret), key);
});

test("encrypted fields use fresh IVs and bind the record, collection and field", () => {
  const doc = { _id: "a", phone: "9876543210", name: "A" };
  const a = protect(key, "records", doc);
  assert.notDeepEqual(a.phone, protect(key, "records", doc).phone);
  assert.deepEqual(readProtected(key, "records", a), doc);
  for (const changed of [
    { ...a, _id: "b" },
    { ...a, phone: a.name },
    { ...a, name: { ...a.name, payload: "broken" } },
  ]) {
    assert.throws(() => readProtected(key, "records", changed), {
      publicStatus: 503,
    });
  }
  assert.throws(() => readProtected(key, "qrPayments", a), {
    publicStatus: 503,
  });
});

test("legacy upgrade, backup and incremental invoice edits preserve all other fields", async () => {
  const db = database();
  db.docs.set("shop", { _id: "shop", data: sample, version: 2 });
  const call = (body) =>
    records(
      db,
      {
        method: body ? "POST" : "GET",
        headers: { "x-friends-format": "2" },
        body,
      },
      body?.action,
      key,
    );
  assert.deepEqual((await call()).data, sample);
  assert.deepEqual(
    readProtected(key, "records", db.docs.get("backup:v1")).data,
    sample,
  );
  const patch = {
    action: "patch",
    version: 3,
    data: { bills: [{ ...sample.bills[0], due: 0 }], orders: [] },
  };
  await call(patch);
  await assert.rejects(call(patch), { publicStatus: 409 });
  assert.deepEqual((await call()).data, { ...sample, bills: patch.data.bills });
  assert.doesNotMatch(
    JSON.stringify([...db.docs.values()]),
    /மலர்|9876543210|sample job|sample shop|private@bank/,
  );
});

test("migration resumes without overwriting a newer revision or converting metadata", async () => {
  let current = {
    _id: "entry:bills:INV-0001",
    group: "bills",
    row: sample.bills[0],
  };
  const empty = { find: () => ({ limit: () => [] }) };
  const db = {
    db: { collection: () => empty },
    find: () => ({ limit: () => (current.row.billingGCM ? [] : [current]) }),
    bulkWrite(ops) {
      const { filter, replacement } = ops[0].replaceOne;
      assert.deepEqual(filter.$expr.$eq, ["$$ROOT", { $literal: current }]);
      current = replacement;
      return { matchedCount: 1 };
    },
  };
  const old = structuredClone(current);
  assert.equal((await migrateBatch(db, key)).encryption, "pending");
  assert.deepEqual(readProtected(key, "records", current), old);
  assert.equal((await migrateBatch(db, key)).encryption, "active");
  current = old;
  db.bulkWrite = () => ({ matchedCount: 0 });
  await assert.rejects(migrateBatch(db, key), /interrupted/);
});

test("QR register and checkout persist protected values but return usable receipts", async () => {
  let row;
  const collection = {
    createIndex() {},
    insertOne(doc) {
      row = doc;
    },
    findOne() {
      return row;
    },
    findOneAndUpdate(q, u) {
      return Object.assign(row, u.$set);
    },
  };
  const db = { db: { collection: () => collection } };
  const customer = { name: "Test shop", phone: "9876543210" };
  const id = randomUUID();
  const saved = await register(
    db,
    { action: "registerNew", id, ...customer, amount: 100 },
    reply,
    key,
  );
  assert.equal(saved.data.entry.phone, customer.phone);
  assert.equal(row.amount.billingGCM, 1);
  const edit = await register(
    db,
    { action: "registerEdit", id, ...customer, amount: 90, version: 1 },
    reply,
    key,
  );
  assert.equal(edit.data.entry.amount, 90);
  assert.equal(row.phone.billingGCM, 1);
  const start = await checkout(
    db,
    { action: "qrStart", amount: 123, id: "shop@upi", name: "Test shop" },
    reply,
    key,
  );
  const code = start.data.code;
  const result = await checkout(
    db,
    { action: "qrSubmit", code, ...customer, agree: true },
    reply,
    key,
  );
  assert.equal(result.data.id, "shop@upi");
  assert.doesNotMatch(JSON.stringify(row), /Test shop|9876543210|shop@upi/);
  assert.deepEqual(
    (await checkout(db, { action: "qrStatus", code }, reply, key)).data
      .customer,
    customer,
  );
});

test("the authenticated API applies protection and refuses a key change before a write", async () => {
  const { makeHandler } = await import("../api/cloud.js");
  const db = database();
  const login = {
    action: "login",
    email: "owner@example.com",
    password: randomUUID(),
  };
  Object.assign(process.env, {
    BILLING_EMAIL: login.email,
    BILLING_PASSWORD: login.password,
    MONGODB_URI: "mock",
    BILLING_DATA_KEY: secret,
  });
  const handler = makeHandler(async () => db);
  let cookie = "";
  function call(body) {
    return handler(
      {
        method: body ? "POST" : "GET",
        headers: { "x-friends": "1", "x-friends-format": "2", cookie },
        body,
      },
      {
        setHeader(k, v) {
          if (k === "Set-Cookie") cookie = v.split(";")[0];
        },
        status(code) {
          return { json: (data) => ({ code, data }) };
        },
      },
    );
  }
  assert.equal((await call({ action: "encryptBatch" })).code, 401);
  assert.equal((await call(login)).code, 200);
  const patch = { action: "patch", data: sample, version: 0 };
  assert.equal((await call(patch)).code, 200);
  assert.equal(db.docs.get("entry:bills:INV-0001").row.billingGCM, 1);
  assert.deepEqual((await call()).data.data, sample);
  process.env.BILLING_DATA_KEY = randomBytes(32).toString("hex");
  assert.equal((await call({ ...patch, version: 1 })).code, 503);
  assert.equal(db.docs.get("shop").version, 1);
});

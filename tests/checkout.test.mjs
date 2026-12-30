import test from "node:test";
import assert from "node:assert/strict";
import { checkout } from "../checkout.js";
import { makeHandler } from "../api/cloud.js";

function fixture() {
  const rows = new Map();
  const sessions = {
    createIndex() {},
    insertOne(row) {
      rows.set(row._id, row);
    },
    findOne(query) {
      const row = rows.get(query._id);
      return row && row.expires > query.expires.$gt ? row : null;
    },
    findOneAndUpdate(query, update) {
      const row = this.findOne(query);
      if (!row || row.customer !== query.customer) return null;
      return Object.assign(row, update.$set);
    },
    deleteOne(query) {
      rows.delete(query._id);
    },
  };
  const db = {
    db: {
      collection: (name) => {
        assert.equal(name, "checkout");
        return sessions;
      },
    },
  };
  const call = (action, body = {}) =>
    checkout(db, { ...body, action }, (status, data) => ({ status, data }));
  return { rows, call };
}
const payment = { name: "Test Shop", id: "example@bank", amount: 12550 };
const customer = { name: " Test ", phone: "+91 9876543210", agree: true };
test("QR only accepts one customer, never trusts a submitted amount or paid flag", async () => {
  const { call } = fixture();
  const {
    data: { code },
  } = await call("qrStart", payment);
  assert.deepEqual((await call("qrPreview", { code })).data, {
    name: payment.name,
    amount: 12550,
  });
  const submit = (extra) => call("qrSubmit", { code, ...customer, ...extra });
  assert.equal((await submit({ agree: false })).status, 400);
  assert.equal((await submit({ phone: "123" })).status, 400);
  const result = await submit({ paid: true, amount: 1 });
  assert.equal(result.data.amount, 12550);
  assert.equal(result.data.customer, undefined);
  assert.equal((await submit({ name: "Other" })).status, 410);
  assert.equal((await call("qrPreview", { code })).status, 410);
  assert.deepEqual((await call("qrStatus", { code })).data, {
    customer: { name: "Test", phone: "9876543210" },
  });
});
test("invalid amounts, cancelled and expired QR sessions cannot collect details", async () => {
  const { rows, call } = fixture();
  assert.equal((await call("qrStart", { ...payment, amount: 0 })).status, 400);
  const {
    data: { code },
  } = await call("qrStart", payment);
  rows.get(code).expires = new Date(0);
  assert.equal((await call("qrSubmit", { code, ...customer })).status, 410);
  const next = (await call("qrStart", payment)).data.code;
  await call("qrClose", { code: next });
  assert.equal(
    (await call("qrSubmit", { code: next, ...customer })).status,
    410,
  );
});
test("shop login required for creating, reading and closing a customer QR", async () => {
  Object.assign(process.env, {
    MONGODB_URI: "mock",
    BILLING_PASSWORD: "mock-password-test-only",
    BILLING_EMAIL: "shop@example.com",
  });
  const handler = makeHandler(async () => {
    throw Error("No database access expected");
  });
  for (const action of [
    "qrStart",
    "qrStatus",
    "qrClose",
    "registerList",
    "registerNew",
    "registerPaid",
    "registerEdit",
    "registerDone",
  ]) {
    const status = await handler(
      { method: "POST", headers: { "x-friends": "1" }, body: { action } },
      { setHeader() {}, status: (n) => ({ json: () => n }) },
    );
    assert.equal(status, 401);
  }
});

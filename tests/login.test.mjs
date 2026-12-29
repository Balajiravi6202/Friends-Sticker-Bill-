import { test } from "node:test";
import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import { makeHandler } from "../api/cloud.js";
test("owner email, password, session, version checks and sign out", async () => {
  const docs = new Map();
  const handler = makeHandler(async () => ({
    findOneAndUpdate(q, u) {
      let d = docs.get(q._id) || { _id: q._id, ...u.$setOnInsert };
      if (u.$inc) d.count = (d.count || 0) + 1;
      docs.set(q._id, d);
      return d;
    },
    findOne(q) {
      const d = docs.get(q._id);
      return d && (!q.owner || (q.owner === d.owner && d.expires > new Date()))
        ? d
        : null;
    },
    insertOne(d) {
      docs.set(d._id, d);
    },
    deleteMany() {},
    deleteOne(q) {
      docs.delete(q._id);
    },
    updateOne(q, u) {
      const d = docs.get(q._id);
      if (d?.version !== q.version) return { matchedCount: 0 };
      Object.assign(d, u.$set);
      d.version++;
      return { matchedCount: 1 };
    },
  }));
  async function call(body, cookie = "") {
    const headers = {};
    return handler(
      {
        body,
        headers: { cookie, "x-friends": "1" },
        method: body ? "POST" : "GET",
      },
      {
        setHeader(k, v) {
          headers[k] = v;
        },
        status(n) {
          this.code = n;
          return this;
        },
        json(data) {
          return {
            data,
            status: this.code,
            cookie: headers["Set-Cookie"]?.split(";")[0],
          };
        },
      },
    );
  }
  const password = randomUUID(),
    email = "shop@example.com",
    login = { action: "login", email, password };
  delete process.env.MONGODB_URI;
  delete process.env.BILLING_EMAIL;
  delete process.env.BILLING_PASSWORD;
  assert.equal((await call()).data.mode, "local");
  process.env.MONGODB_URI = "test";
  assert.equal((await call()).status, 503);
  process.env.BILLING_EMAIL = email;
  process.env.BILLING_PASSWORD = "short";
  const setup = await call();
  assert.equal(setup.status, 503);
  assert.match(setup.data.error, /BILLING_PASSWORD.*16/);
  assert.doesNotMatch(setup.data.error, /short|@|BILLING_EMAIL|MONGODB_URI/);
  Object.assign(process.env, {
    BILLING_PASSWORD: password,
    BILLING_EMAIL: email,
  });
  assert.equal((await call()).status, 401);
  assert.equal(
    (await call({ ...login, email: "other@example.com" })).status,
    401,
  );
  assert.equal((await call({ ...login, password: "wrong" })).status, 401);
  assert.equal((await call({ action: "login", password })).status, 401);
  const first = await call({ ...login, email: " SHOP@EXAMPLE.COM " });
  assert.equal(first.status, 200);
  const second = await call(login);
  const body = {
    action: "save",
    version: 0,
    data: { bills: [{ num: "INV-0001" }], orders: [{ id: "ORD-0001" }] },
  };
  assert.equal((await call(body, first.cookie)).status, 200);
  assert.deepEqual((await call(null, second.cookie)).data.data, body.data);
  assert.equal((await call(body, second.cookie)).status, 409);
  await call({ action: "logout" }, first.cookie);
  assert.equal((await call(null, first.cookie)).status, 401);
  assert.equal((await call(null, second.cookie)).status, 200);
  process.env.BILLING_EMAIL = "new@example.com";
  assert.equal((await call(null, second.cookie)).status, 401);
});

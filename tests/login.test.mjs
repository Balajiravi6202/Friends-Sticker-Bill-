import { database } from "./database.mjs";
import { test } from "node:test";
import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import { makeHandler } from "../api/cloud.js";
test("owner email, password, session, version checks and sign out", async () => {
  const db = database();
  const handler = makeHandler(async () => db);
  async function call(body, cookie = "") {
    const headers = {};
    return handler(
      {
        body,
        headers: { cookie, "x-friends-format": "2", "x-friends": "1" },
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
  delete process.env.VERCEL;
  delete process.env.NODE_ENV;
  assert.equal((await call()).data.mode, "local");
  process.env.VERCEL = "1";
  assert.equal((await call()).status, 503);
  delete process.env.VERCEL;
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
  const pin = String(Math.floor(Math.random() * 900000) + 100000);
  const verify = { action: "pinVerify", pin };
  const setupPin = { action: "pinSetup", password, pin };
  const status = { action: "pinStatus" };
  assert.equal((await call(setupPin)).status, 401);
  assert.equal((await call(verify, first.cookie)).status, 409);
  assert.deepEqual((await call(status, first.cookie)).data, { configured: false });
  assert.equal((await call({ ...setupPin, pin: "bad" }, first.cookie)).status, 400);
  assert.equal((await call({ ...setupPin, password: "bad" }, first.cookie)).status, 403);
  assert.deepEqual((await call(setupPin, first.cookie)).data, { verified: true });
  assert.equal((await call(setupPin, first.cookie)).status, 409);
  assert.deepEqual((await call(status, second.cookie)).data, { configured: true });
  assert.equal(db.docs.get("private:owner-pin").pin, undefined);
  assert.equal((await call({ ...verify, pin: "000000" }, first.cookie)).status, 403);
  assert.deepEqual((await call(verify, second.cookie)).data, { verified: true });
  const now = Date.now;
  try {
    const start = now();
    Date.now = () => start;
    for (let i = 0; i < 5; i++)
      assert.equal((await call({ ...verify, pin: "000000" }, second.cookie)).status, 403);
    assert.equal((await call(verify, first.cookie)).status, 429);
    Date.now = () => start + 600000;
    assert.equal((await call(verify, first.cookie)).status, 200);
  } finally {
    Date.now = now;
  }
  const body = {
    action: "patch",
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

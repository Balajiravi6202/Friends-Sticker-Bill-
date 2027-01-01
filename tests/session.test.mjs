import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { makeHandler } from "../api/cloud.js";
import { database } from "./database.mjs";

function fixture() {
  const db = database();
  const handler = makeHandler(async () => db);
  const login = { action: "login", email: "owner@example.com", password: randomUUID() };
  Object.assign(process.env, {
    VERCEL: "1", MONGODB_URI: "test", BILLING_EMAIL: login.email, BILLING_PASSWORD: login.password,
  });
  async function call(body, cookie = "", query = {}, headers = {}) {
    const out = {};
    return handler({
      method: body ? "POST" : "GET", body, query,
      headers: { "x-friends": "1", "x-friends-format": "2", cookie,
        host: "billing.example", origin: "https://billing.example", ...headers },
    }, {
      setHeader(k, v) { out[k] = v; },
      status(code) { out.code = code; return this; },
      json(data) { return { ...out, data, cookie: out["Set-Cookie"]?.split(";")[0] }; },
    });
  }
  return { login, call };
}

test("interactive sessions expire after 30 idle minutes even while polling", async () => {
  const { login, call } = fixture();
  const now = Date.now, start = now();
  const time = minutes => { Date.now = () => start + minutes * 60000; };
  try {
    time(0);
    const a = await call(login), b = await call(login);
    assert.equal(a.code, 200);
    assert.match(a["Set-Cookie"], /Secure; HttpOnly; SameSite=Strict/);
    assert.match(a["Cache-Control"], /no-store/);
    time(25);
    assert.equal((await call(null, a.cookie, { check: "1" })).code, 200);
    assert.equal((await call({ action: "activity" }, b.cookie)).code, 200);
    time(30);
    assert.equal((await call({ action: "activity" }, a.cookie)).code, 401);
    assert.equal((await call(null, a.cookie)).code, 401);
    assert.equal((await call({ action: "pinStatus" }, b.cookie)).code, 200);
    time(55);
    assert.equal((await call({ action: "patch" }, b.cookie)).code, 401);
  } finally { Date.now = now; }
});

test("same-origin requests and fresh session on login", async () => {
  const { login, call } = fixture();
  for (const headers of [{ origin: "https://other.example" }, { origin: "http://billing.example" },
    { "sec-fetch-site": "cross-site" }, { "x-friends": "" }])
    assert.equal((await call(login, "", {}, headers)).code, 403);
  const first = await call(login);
  const next = await call(login, first.cookie);
  assert.equal(next.code, 200);
  assert.equal((await call(null, first.cookie)).code, 401);
  assert.equal((await call(null, next.cookie)).code, 200);
});

test("Vercel restricts framing, scripts and referrer sharing", async () => {
  const cfg = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url)));
  const headers = Object.fromEntries(cfg.headers.find(h => h.source === "/(.*)").headers.map(h => [h.key, h.value]));
  assert.match(headers["Content-Security-Policy"], /script-src 'self';/);
  assert.match(headers["Content-Security-Policy"], /frame-ancestors 'none'/);
  assert.equal(headers["Referrer-Policy"], "no-referrer");
  assert.equal(headers["X-Content-Type-Options"], "nosniff");
});

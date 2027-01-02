import { dataKey, migrateBatch } from "../dataProtection.js";
import { ownerPin } from "../ownerPin.js";
import { register } from "../qrRegister.js";
import { checkout } from "../checkout.js";
import { records } from "../records.js";
import { MongoClient } from "mongodb";
import { randomBytes, timingSafeEqual, createHash } from "node:crypto";
let pool;
async function database(uri) {
  if (!pool)
    pool = new MongoClient(uri, {
      maxPoolSize: 5,
      serverSelectionTimeoutMS: 8000,
    })
      .connect()
      .catch((e) => {
        pool = null;
        throw e;
      });
  const db = (await pool).db("friends_billing");
  return db.collection("records");
}
const digest = (s) => createHash("sha256").update(s).digest();
const key = (s) => digest(s).toString("hex");
const normalize = (v) => (typeof v === "string" ? v.trim().toLowerCase() : "");
const idleMs = 30 * 60 * 1000;
const ttl = 12 * 3600;
const cookie = (value, age) =>
  "__Host-friends=" +
  value +
  "; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=" +
  age;

export function makeHandler(getDB) {
  return async function cloud(req, res) {
    res.setHeader("Cache-Control", "private, no-store");
    const reply = (c, obj) => res.status(c).json(obj);
    const uri = process.env.MONGODB_URI,
      password = process.env.BILLING_PASSWORD,
      email = normalize(process.env.BILLING_EMAIL);
    if (!["GET", "POST"].includes(req.method))
      return reply(405, { error: "Unsupported method." });
    if (
      !uri &&
      !password &&
      !email &&
      !process.env.VERCEL &&
      process.env.NODE_ENV !== "production"
    ) {
      return req.method === "GET"
        ? reply(200, { mode: "local" })
        : reply(503, { error: "Cloud login is not configured." });
    }
    const issues = [];
    if (!uri) issues.push("Connect MongoDB Atlas (MONGODB_URI).");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
      issues.push("Set BILLING_EMAIL to a valid email address.");
    if (!password || password.length < 16)
      issues.push("Set BILLING_PASSWORD to at least 16 characters.");
    if (issues.length)
      return reply(503, {
        error:
          "Vercel Production setup: " + issues.join(" ") + " Then redeploy.",
      });
    if (
      req.headers["x-friends"] !== "1" ||
      (req.headers["sec-fetch-site"] &&
        req.headers["sec-fetch-site"] !== "same-origin") ||
      (process.env.VERCEL &&
        req.headers.origin &&
        !req.headers.origin.startsWith("https://")) ||
      (req.headers.origin &&
        req.headers.origin !== "https://" + req.headers.host &&
        req.headers.origin !== "http://" + req.headers.host)
    )
      return reply(403, { error: "Open the billing site directly." });
    const token = (req.headers.cookie || "").match(
      /(?:^|;\s*)__Host-friends=([a-f0-9]{64})(?:;|$)/,
    )?.[1];
    try {
      const action = req.method === "POST" ? req.body?.action : "";
      if (action === "logout") res.setHeader("Set-Cookie", cookie("", 0));
      if (action === "qrPreview" || action === "qrSubmit") {
        const db = await getDB(uri);
        return await checkout(db, req.body, reply, await dataKey(db));
      }
      if (!token && action !== "login") return reply(401, { mode: "login" });
      const db = await getDB(uri);
      const sid = "session:" + key(token || "");
      if (action === "logout") {
        await db.deleteOne({ _id: sid });
        return reply(200, { mode: "login" });
      }
      if (action === "login") {
        if (
          typeof req.body.email !== "string" ||
          req.body.email.length > 320 ||
          typeof req.body.password !== "string" ||
          req.body.password.length > 4096
        )
          return reply(401, { error: "Incorrect email or password." });
        const bucket =
          "limit:" +
          key(
            String(
              req.headers["x-real-ip"] || req.socket?.remoteAddress || "shared",
            ),
          ) +
          ":" +
          Math.floor(Date.now() / 600000);
        const attempts = await db.findOneAndUpdate(
          { _id: bucket },
          {
            $inc: { count: 1 },
            $set: { expires: new Date(Date.now() + 660000) },
          },
          { upsert: true, returnDocument: "after" },
        );
        if (attempts.count > 12)
          return reply(429, {
            error: "Too many attempts. Try again in 10 minutes.",
          });
        const emailOk = timingSafeEqual(
          digest(normalize(req.body.email)),
          digest(email),
        );
        const passOk = timingSafeEqual(
          digest(
            typeof req.body.password === "string" ? req.body.password : "",
          ),
          digest(password),
        );
        if (!emailOk || !passOk)
          return reply(401, { error: "Incorrect email or password." });
        const value = randomBytes(32).toString("hex");
        await db.deleteMany({ expires: { $lt: new Date() } });
        await db.insertOne({
          _id: "session:" + key(value),
          expires: new Date(Date.now() + ttl * 1000),
          idleUntil: new Date(Date.now() + idleMs),
          owner: key(JSON.stringify([email, password, value])),
        });
        if (token) await db.deleteOne({ _id: sid });
        res.setHeader("Set-Cookie", cookie(value, ttl));
      } else {
        const now = Date.now();
        const session = await db.findOne({
          _id: sid,
          owner: key(JSON.stringify([email, password, token])),
          expires: { $gt: new Date(now) },
        });
        // Old sessions without an idle deadline require a fresh login.
        if (!session || !(session.idleUntil > now))
          return reply(401, { mode: "login" });
        // Background version checks and QR polling must never extend access.
        const opening =
          req.method === "GET" && !req.query?.check && !req.query?.after;
        if (opening || action === "activity" || action === "patch") {
          const update = await db.updateOne(
            { _id: sid, idleUntil: { $gt: new Date(now) } },
            { $max: { idleUntil: new Date(now + idleMs) } },
          );
          if (!update.matchedCount) return reply(401, { mode: "login" });
          if (action === "activity") return reply(200, { active: true });
        }
      }
      if (["pinStatus", "pinSetup", "pinVerify"].includes(action))
        return await ownerPin(db, req.body, password, reply);
      const encryptionKey = await dataKey(db);
      if (action === "encryptBatch")
        return reply(200, await migrateBatch(db, encryptionKey));
      if (
        [
          "registerList",
          "registerNew",
          "registerPaid",
          "registerEdit",
          "registerDone",
        ].includes(action)
      )
        return await register(db, req.body, reply, encryptionKey);
      if (["qrStart", "qrStatus", "qrClose"].includes(action))
        return await checkout(db, req.body, reply, encryptionKey);
      return reply(200, await records(db, req, action, encryptionKey));
    } catch (e) {
      if (e.publicStatus) return reply(e.publicStatus, { error: e.message });
      if (e.code === 8000 && /quota|space limit/i.test(e.message))
        return reply(507, {
          error: "Database storage is full. Check Atlas before saving.",
        });
      return reply(503, {
        error: "Cloud unavailable. Check the database connection and retry.",
      });
    }
  };
}
export default makeHandler(database);

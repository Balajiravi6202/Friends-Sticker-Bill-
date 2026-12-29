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
const ttl = 12 * 3600;
const cookie = (value, age) =>
  "__Host-friends=" +
  value +
  "; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=" +
  age;
const projection = { projection: { version: 1 } };
export function makeHandler(getDB) {
  return async function cloud(req, res) {
    res.setHeader("Cache-Control", "private, no-store");
    const reply = (c, obj) => res.status(c).json(obj);
    const uri = process.env.MONGODB_URI,
      password = process.env.BILLING_PASSWORD;
    if (!uri && !password) return reply(200, { mode: "local" });
    if (!uri || !password || password.length < 16)
      return reply(503, {
        error:
          "Incomplete cloud settings. Check MongoDB and the owner password.",
      });
    if (
      req.headers["x-friends"] !== "1" ||
      (req.headers.origin &&
        new URL(req.headers.origin).host !== req.headers.host)
    )
      return reply(403, { error: "Open the billing site directly." });
    const token = (req.headers.cookie || "").match(
      /(?:^|;\s*)__Host-friends=([a-f0-9]{64})(?:;|$)/,
    )?.[1];
    try {
      const action = req.method === "POST" ? req.body?.action : "";
      if (action === "logout") res.setHeader("Set-Cookie", cookie("", 0));
      if (!token && action !== "login") return reply(401, { mode: "login" });
      const db = await getDB(uri);
      const sid = "session:" + key(token || "");
      if (action === "logout") {
        await db.deleteOne({ _id: sid });
        return reply(200, { mode: "login" });
      }
      if (action === "login") {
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
        if (
          typeof req.body.password !== "string" ||
          !timingSafeEqual(digest(req.body.password), digest(password))
        )
          return reply(401, { error: "Incorrect owner password." });
        const value = randomBytes(32).toString("hex");
        await db.deleteMany({ expires: { $lt: new Date() } });
        await db.insertOne({
          _id: "session:" + key(value),
          expires: new Date(Date.now() + ttl * 1000),
          owner: key(password + value),
        });
        res.setHeader("Set-Cookie", cookie(value, ttl));
      } else if (
        !(await db.findOne({
          _id: sid,
          owner: key(password + token),
          expires: { $gt: new Date() },
        }))
      )
        return reply(401, { mode: "login" });
      const id = { _id: "shop" };
      if (action === "save") {
        const { version, data } = req.body;
        if (
          !Number.isSafeInteger(version) ||
          !data ||
          !Array.isArray(data.bills) ||
          !Array.isArray(data.orders)
        )
          return reply(400, { error: "Invalid data." });
        if (Buffer.byteLength(JSON.stringify(data)) > 3800000)
          return reply(413, {
            error: "Storage limit reached. Export a backup before continuing.",
          });
        const result = await db.updateOne(
          { ...id, version },
          { $set: { data, updated: new Date() }, $inc: { version: 1 } },
        );
        if (result.matchedCount !== 1)
          return reply(409, {
            error:
              "Another device saved changes. Refresh and check the latest records before trying again.",
          });
        return reply(200, { version: version + 1 });
      }
      if (action !== "login" && req.method !== "GET")
        return reply(405, { error: "Unsupported method." });
      if (req.query?.check === "1") {
        const row = await db.findOne(id, projection);
        return reply(200, { version: row?.version || 0 });
      }
      const row = await db.findOneAndUpdate(
        id,
        { $setOnInsert: { version: 0, data: { bills: [], orders: [] } } },
        { upsert: true, returnDocument: "after" },
      );
      return reply(200, {
        mode: "cloud",
        data: row.data,
        version: row.version,
      });
    } catch {
      return reply(503, {
        error: "Cloud unavailable. Check the database connection and retry.",
      });
    }
  };
}
export default makeHandler(database);

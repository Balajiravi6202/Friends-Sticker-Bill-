import { protect, readProtected } from "./dataProtection.js";
import { phone as canonicalPhone } from "./mobile.js";
import { createHash } from "node:crypto";

const shop = { _id: "shop" };
const versionOnly = { projection: { version: 1, schema: 1 } };
const conflict =
  "Another device saved changes. Refresh to load the latest records.";
const fail = (status, message) => {
  throw Object.assign(new Error(message), { publicStatus: status });
};
function documents({ bills, orders }, encryptionKey) {
  if (!Array.isArray(bills) || !Array.isArray(orders))
    fail(400, "Invalid record list.");
  const writes = new Map();
  for (const [group, rows, field, pattern] of [
    ["bills", bills, "num", /^INV-\d{1,12}$/],
    ["orders", orders, "id", /^ORD-\d{1,12}$/],
  ]) {
    for (const row of rows) {
      const id = row?.[field];
      if (typeof id !== "string" || !pattern.test(id))
        fail(400, "Invalid invoice or order number.");
      const _id = "entry:" + group + ":" + id;
      if (writes.has(_id))
        fail(409, "Duplicate invoice or order number. Check your records.");
      const name = String(row.name || "")
        .trim()
        .normalize()
        .replace(/\s+/g, " ");
      const number = String(row.phone || "").replace(/[\s()+-]/g, "");
      const phone = canonicalPhone(number) || number;
      let customer = null;
      if (phone || (name && name.toLowerCase() !== "walk-in customer")) {
        customer =
          "customer:" +
          createHash("sha256")
            .update(JSON.stringify([phone, name.toLowerCase()]))
            .digest("hex");
        writes.set(customer, { _id: customer, name, phone });
      }
      writes.set(_id, { _id, group, row, customer });
    }
  }
  return [...writes.values()].map((doc) => ({
    replaceOne: {
      filter: { _id: doc._id },
      replacement: protect(encryptionKey, "records", doc),
      upsert: true,
    },
  }));
}

async function commit(db, version, data, encryptionKey, upgrade = false) {
  if (!Number.isSafeInteger(version) || version < 0 || !data)
    fail(400, "Invalid changes.");
  const writes = documents(data, encryptionKey);
  const fields = { updated: new Date(), schema: 2 };
  for (const key of ["shop", "upiReceiver"])
    if (Object.hasOwn(data, key)) fields[key] = data[key];
  const secured = protect(encryptionKey, "records", fields, shop._id);
  await db.client.withSession((session) =>
    session.withTransaction(async () => {
      // Claim this revision first. No reader sees a new revision without its rows.
      const result = await db.updateOne(
        { ...shop, version, schema: upgrade ? { $exists: false } : 2 },
        {
          $set: secured,
          $inc: { version: 1 },
          ...(upgrade ? { $unset: { data: "" } } : {}),
        },
        { session },
      );
      if (result.matchedCount !== 1) fail(409, conflict);
      if (upgrade)
        await db.insertOne(
          protect(encryptionKey, "records", {
            _id: "backup:v1",
            data,
            version,
          }),
          { session },
        );
      if (writes.length) await db.bulkWrite(writes, { session, ordered: true });
    }),
  );
  return { version: version + 1 };
}

async function openShop(db, encryptionKey) {
  let meta = await db.findOne(shop);
  if (!meta) {
    meta = await db.findOneAndUpdate(
      shop,
      { $setOnInsert: { schema: 2, version: 0 } },
      { upsert: true, returnDocument: "after" },
    );
  }
  if (meta.schema === undefined) {
    try {
      await commit(db, meta.version, meta.data, encryptionKey, true);
    } catch (e) {
      if (e.publicStatus !== 409) throw e;
    }
    meta = await db.findOne(shop);
  }
  if (meta?.schema !== 2)
    fail(
      503,
      "Upgrade paused. Original data retained. Check for duplicate record numbers.",
    );
  return readProtected(encryptionKey, "records", meta);
}

export async function records(db, req, action, encryptionKey) {
  if (req.headers["x-friends-format"] !== "2")
    fail(426, "Reload the website for the new storage format.");
  if (action === "patch")
    return commit(db, req.body.version, req.body.data, encryptionKey);
  if (action !== "login" && req.method !== "GET")
    fail(405, "Unsupported method.");
  if (req.query?.check === "1") {
    const meta = await db.findOne(shop, versionOnly);
    return { version: meta?.version || 0 };
  }
  if (req.query?.check === "storage") {
    const stats = await db.db.stats();
    if (!Number.isFinite(stats.dataSize) || !Number.isFinite(stats.indexSize))
      fail(503, "Statistics unavailable.");
    return { used: stats.dataSize + stats.indexSize };
  }
  const after = req.query?.after;
  if (
    after &&
    (typeof after !== "string" ||
      !/^entry:(bills:INV|orders:ORD)-\d{1,12}$/.test(after))
  )
    fail(400, "Invalid page.");
  const meta = await openShop(db, encryptionKey);
  if (after && String(meta.version) !== req.query.version) fail(409, conflict);
  const data = { bills: [], orders: [] };
  if (!after)
    for (const key of ["shop", "upiReceiver"])
      if (Object.hasOwn(meta, key)) data[key] = meta[key];
  let bytes = Buffer.byteLength(JSON.stringify(data)),
    last = null,
    more = false;
  const cursor = db
    .find({ _id: { $gt: after || "entry:", $lt: "entry;" } })
    .sort({ _id: 1 })
    .limit(1001);
  for await (const stored of cursor) {
    const doc = readProtected(encryptionKey, "records", stored);
    const size = Buffer.byteLength(JSON.stringify(doc.row)) + 1;
    if (
      bytes + size > 3900000 ||
      data.bills.length + data.orders.length >= 1000
    ) {
      more = true;
      break;
    }
    data[doc.group].push(doc.row);
    bytes += size;
    last = doc._id;
  }
  if (more && !last) fail(413, "One record is too large to display.");
  const end = await db.findOne(shop, versionOnly);
  if (end.version !== meta.version) fail(409, conflict);
  return {
    mode: "cloud",
    format: 2,
    version: meta.version,
    data,
    after: more ? last : null,
  };
}

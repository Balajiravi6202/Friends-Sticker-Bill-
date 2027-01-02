// Server only. Keep this key independent of passwords, PINs and database credentials.
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const marker = { _id: "private:data-key:v1" };
const fields = {
  records: ["row", "data", "name", "phone", "shop", "upiReceiver"],
  qrPayments: ["name", "phone", "amount", "transactionId", "note", "reference"],
  checkout: ["payment", "customer"],
};

function unavailable() {
  throw Object.assign(
    Error(
      "Protected data unavailable. Check the original BILLING_DATA_KEY before retrying.",
    ),
    { publicStatus: 503 },
  );
}

function seal(key, context, value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(context));
  const body = Buffer.concat([
    cipher.update(JSON.stringify(value), "utf8"),
    cipher.final(),
  ]);
  return {
    billingGCM: 1,
    payload: Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64"),
  };
}

function reveal(key, context, value) {
  if (!key || value?.billingGCM !== 1) unavailable();
  try {
    const bytes = Buffer.from(value.payload, "base64");
    if (bytes.length < 29) unavailable();
    const decipher = createDecipheriv(
      "aes-256-gcm",
      key,
      bytes.subarray(0, 12),
      { authTagLength: 16 },
    );
    decipher.setAAD(Buffer.from(context));
    decipher.setAuthTag(bytes.subarray(12, 28));
    return JSON.parse(
      Buffer.concat([
        decipher.update(bytes.subarray(28)),
        decipher.final(),
      ]).toString("utf8"),
    );
  } catch {
    unavailable();
  }
}

export const validSecret = (value) =>
  typeof value === "string" && /^[a-f0-9]{64}$/i.test(value);

// Persist only a verification record. Losing or changing the key must block writes.
export async function dataKey(db, secret = process.env.BILLING_DATA_KEY) {
  const existing = await db.findOne(marker);
  if (!secret && !existing && process.env.VERCEL_ENV !== "production")
    return null;
  if (!validSecret(secret)) unavailable();
  const key = Buffer.from(secret, "hex");
  const saved =
    existing ||
    (await db.findOneAndUpdate(
      marker,
      { $setOnInsert: { check: seal(key, marker._id, "friends-billing") } },
      { upsert: true, returnDocument: "after" },
    ));
  if (reveal(key, marker._id, saved.check) !== "friends-billing") unavailable();
  return key;
}

export function protect(key, scope, doc, id = doc._id) {
  if (!key) return doc;
  const stored = { ...doc };
  for (const field of fields[scope]) {
    if (doc[field] == null) continue;
    stored[field] = seal(key, JSON.stringify([scope, id, field]), doc[field]);
  }
  return stored;
}

export function readProtected(key, scope, doc) {
  if (!doc) return doc;
  const clear = { ...doc };
  for (const field of fields[scope]) {
    if (!Object.hasOwn(doc[field] ?? {}, "billingGCM")) continue;
    clear[field] = reveal(
      key,
      JSON.stringify([scope, doc._id, field]),
      doc[field],
    );
  }
  return clear;
}

// Scan only business documents. Preserve sessions, counters, timestamps and IDs.
export async function migrateBatch(db, key) {
  if (!key) return { encryption: "unconfigured" };
  for (const scope of Object.keys(fields)) {
    const collection = scope === "records" ? db : db.db.collection(scope);
    const filter = {
      ...(scope === "records"
        ? { _id: /^(entry:|customer:|backup:v1$|shop$)/ }
        : {}),
      $or: fields[scope].map((field) => ({
        [field]: { $ne: null },
        [field + ".billingGCM"]: { $exists: false },
      })),
    };
    const ops = [];
    let bytes = 0;
    for await (const original of collection.find(filter).limit(100)) {
      // Do not migrate a mixed-format document until its sealed fields authenticate.
      const clear = readProtected(key, scope, original);
      const replacement = protect(key, scope, clear);
      // Compare the full original atomically so a concurrent save always wins.
      ops.push({
        replaceOne: {
          filter: {
            _id: original._id,
            $expr: { $eq: ["$$ROOT", { $literal: original }] },
          },
          replacement,
        },
      });
      bytes += Buffer.byteLength(JSON.stringify(replacement));
      if (bytes >= 2000000) break;
    }
    if (ops.length) {
      const result = await collection.bulkWrite(ops);
      if (!result.matchedCount)
        throw Error("Migration interrupted. Retry after concurrent changes.");
      return { encryption: "pending" };
    }
  }
  return { encryption: "active" };
}

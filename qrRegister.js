import {
  paymentFields,
  transactionId,
  duplicateWarning,
} from "./domain/qrPayments.js";
export async function register(db, body, reply) {
  const rows = db.db.collection("qrPayments");
  const { action, id } = body;
  if (action === "registerList") {
    const after = body.after;
    if (
      after !== undefined &&
      (typeof after !== "string" || !/^[a-f0-9-]{36}$/.test(after))
    )
      return reply(400, { error: "Invalid page." });
    const items = await rows
      .find(after ? { _id: { $gt: after } } : {})
      .sort({ _id: 1 })
      .limit(500)
      .toArray();
    return reply(200, { items });
  }
  if (typeof id !== "string" || !/^[a-f0-9-]{36}$/.test(id))
    return reply(400, { error: "Invalid payment ID." });
  let fields;
  try {
    fields = paymentFields(body);
    if (action === "registerPaid" || action === "registerDone") {
      const ref = transactionId(body.transactionId);
      if (ref) fields.transactionId = ref;
    }
  } catch (e) {
    return reply(400, { error: e.message });
  }
  const now = new Date().toISOString();
  if ((action === "registerNew" || action === "registerEdit") && !fields.phone)
    return reply(400, {
      error: "A mobile number is required for pending payments.",
    });
  // The sparse index excludes pending and older rows without a reference.
  if (fields.transactionId)
    await rows.createIndex(
      { transactionId: 1 },
      { unique: true, sparse: true },
    );
  try {
    if (action === "registerNew" || action === "registerPaid") {
      const entry = {
        _id: id,
        ...fields,
        created: now,
        done: action === "registerPaid" ? now : null,
        version: 1,
      };
      await rows.insertOne(entry);
      return reply(200, { entry });
    }
    if (!Number.isSafeInteger(body.version))
      return reply(400, { error: "Missing payment version." });
    const entry = await rows.findOneAndUpdate(
      { _id: id, version: body.version, done: null },
      {
        $set: { ...fields, done: action === "registerDone" ? now : null },
        $inc: { version: 1 },
      },
      { returnDocument: "after" },
    );
    return entry
      ? reply(200, { entry })
      : reply(409, { error: "This entry changed. Refresh before continuing." });
  } catch (e) {
    if (e.code !== 11000) throw e;
    return reply(409, {
      error:
        e.keyPattern?._id || !fields.transactionId
          ? "Entry already exists. Refresh the list."
          : duplicateWarning,
    });
  }
}

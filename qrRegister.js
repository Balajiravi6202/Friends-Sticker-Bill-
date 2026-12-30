import { paymentFields } from "./domain/qrPayments.js";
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
  // No browser action can confirm an incoming bank credit.
  if (!["registerNew", "registerEdit"].includes(action))
    return reply(403, { error: "Manual payment confirmation is disabled." });
  if (typeof id !== "string" || !/^[a-f0-9-]{36}$/.test(id))
    return reply(400, { error: "Invalid payment ID." });
  let fields;
  try {
    fields = paymentFields(body);
  } catch (e) {
    return reply(400, { error: e.message });
  }
  const now = new Date().toISOString();
  if (!fields.phone)
    return reply(400, {
      error: "A mobile number is required for pending payments.",
    });
  try {
    if (action === "registerNew") {
      const entry = {
        _id: id,
        ...fields,
        created: now,
        done: null,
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
        $set: fields,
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
      error: "Entry already exists. Refresh the list.",
    });
  }
}

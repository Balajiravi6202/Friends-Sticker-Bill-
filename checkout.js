import { protect, readProtected } from "./dataProtection.js";
import { randomBytes } from "node:crypto";
import { mobile, mobileHint } from "./mobile.js";

const expired = { error: "This QR has closed. Ask the shop for a new QR." };
export async function checkout(db, body, reply, key) {
  const { action, code } = body;
  const sessions = db.db.collection("checkout");
  if (action === "qrStart") {
    const { amount, id, name, mc } = body;
    if (
      !Number.isSafeInteger(amount) ||
      amount <= 0 ||
      amount > 99999999999 ||
      typeof id !== "string" ||
      !/^[\w.-]{2,128}@[\w.-]{2,64}$/.test(id) ||
      typeof name !== "string" ||
      !name.trim() ||
      name.length > 70 ||
      /[\x00-\x1f\u202a-\u202e]/.test(name)
    )
      return reply(400, { error: "Check the balance and UPI settings." });
    await sessions.createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
    const token = randomBytes(24).toString("hex");
    const expires = new Date(Date.now() + 600000);
    const payment = { amount, id, name, ref: randomBytes(12).toString("hex") };
    if (typeof mc === "string" && /^\d{4}$/.test(mc)) payment.mc = mc;
    await sessions.insertOne(
      protect(key, "checkout", {
        _id: token,
        expires,
        payment,
        customer: null,
      }),
    );
    return reply(200, { code: token, expires });
  }
  if (typeof code !== "string" || !/^[a-f0-9]{48}$/.test(code))
    return reply(410, expired);
  const active = { _id: code, expires: { $gt: new Date() } };
  if (action === "qrClose") {
    await sessions.deleteOne({ _id: code });
    return reply(200, { closed: true });
  }
  // Only this one-time write and the shop preview are public.
  if (action === "qrSubmit") {
    const phone = mobile(body.phone);
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!phone) return reply(400, { error: mobileHint });
    if (
      !name ||
      name.length > 80 ||
      /[\x00-\x1f\u202a-\u202e]/.test(name) ||
      body.agree !== true
    )
      return reply(400, {
        error: "Enter your name and agree to share your billing details.",
      });
    const saved = await sessions.findOneAndUpdate(
      { ...active, customer: null },
      {
        $set: {
          customer: protect(key, "checkout", {
            _id: code,
            customer: { name, phone },
          }).customer,
        },
      },
      { returnDocument: "after" },
    );
    return saved
      ? reply(200, readProtected(key, "checkout", saved).payment)
      : reply(410, expired);
  }
  const row = readProtected(key, "checkout", await sessions.findOne(active));
  if (!row) return reply(410, expired);
  if (action === "qrStatus") return reply(200, { customer: row.customer });
  if (action === "qrPreview" && !row.customer)
    return reply(200, { name: row.payment.name, amount: row.payment.amount });
  return reply(410, expired);
}

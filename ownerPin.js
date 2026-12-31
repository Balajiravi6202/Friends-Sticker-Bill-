import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(scrypt);
const id = "private:owner-pin";
const digest = (value) => createHash("sha256").update(value).digest();

export async function ownerPin(db, body, password, reply) {
  const saved = await db.findOne({ _id: id });
  if (body.action === "pinStatus")
    return reply(200, { configured: Boolean(saved) });
  const setup = body.action === "pinSetup";
  if (setup && saved) return reply(409, { error: "Owner PIN already set." });
  if (!setup && !saved) return reply(409, { error: "Set up your Owner PIN first." });
  if (typeof body.pin !== "string" || !/^[0-9]{6}$/.test(body.pin))
    return reply(400, { error: "Enter a 6-digit PIN." });

  const bucket = "pin-attempts:" + Math.floor(Date.now() / 600000);
  const attempts = await db.findOneAndUpdate(
    { _id: bucket },
    { $inc: { count: 1 }, $set: { expires: new Date(Date.now() + 660000) } },
    { upsert: true, returnDocument: "after" },
  );
  if (attempts.count > 5)
    return reply(429, { error: "Too many attempts. Retry in 10 minutes." });
  if (setup) {
    if (typeof body.password !== "string" ||
        !timingSafeEqual(digest(password), digest(body.password)))
      return reply(403, { error: "Incorrect billing password." });
    const salt = randomBytes(16).toString("hex");
    const hash = (await derive(body.pin, salt, 32)).toString("hex");
    try {
      await db.insertOne({ _id: id, salt, hash });
    } catch (error) {
      if (error.code !== 11000) throw error;
      return reply(409, { error: "Owner PIN already set." });
    }
  } else {
    const actual = await derive(body.pin, saved.salt, 32);
    if (!timingSafeEqual(actual, Buffer.from(saved.hash, "hex")))
      return reply(403, { error: "Incorrect Owner PIN." });
  }
  await db.deleteOne({ _id: bucket });
  return reply(200, { verified: true });
}

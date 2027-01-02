import test from "node:test";
import assert from "node:assert/strict";
import { syncEncryption } from "../domain/encryptionSync.js";

async function exercise(results) {
  const messages = [],
    delays = [];
  let next;
  const stop = syncEncryption({
    run: async () => {
      const step = results.shift();
      if (step instanceof Error) throw step;
      return { encryption: step };
    },
    report: (state) => messages.push(state),
    isSignedIn: () => true,
    schedule: (fn, delay) => {
      next = fn;
      delays.push(delay);
    },
  });
  await Promise.resolve();
  while (next) {
    const run = next;
    next = null;
    await run();
  }
  stop();
  return { messages, delays };
}

test("encryption resumes after disconnect and clears backoff on progress", async () => {
  const failure = new TypeError("offline");
  assert.deepEqual(
    await exercise([failure, failure, "pending", failure, "active"]),
    {
      messages: ["retrying", "retrying", "pending", "retrying", "active"],
      delays: [2000, 4000, 400, 2000],
    },
  );
});

test("stops on storage errors or repeated disconnects", async () => {
  const quota = Object.assign(new Error("quota"), { status: 507 });
  assert.deepEqual(await exercise([quota]), {
    messages: ["paused"],
    delays: [],
  });
  const result = await exercise(Array(5).fill(new TypeError("offline")));
  assert.deepEqual(result.delays, [2000, 4000, 8000, 16000]);
  assert.equal(result.messages.at(-1), "paused");
});

test("sign out cancels in-flight migration updates", async () => {
  let complete;
  const messages = [];
  const stop = syncEncryption({
    run: () =>
      new Promise((resolve) => {
        complete = resolve;
      }),
    report: (state) => messages.push(state),
    isSignedIn: () => true,
  });
  stop();
  complete({ encryption: "pending" });
  await Promise.resolve();
  assert.deepEqual(messages, []);
});

import test from "node:test";
import assert from "node:assert/strict";
import { mobile } from "../mobile.js";

test("Indian mobile numbers save as ten digits", () => {
  for (const first of "6789") {
    const local = first + "123456789";
    for (const v of [local, "+91" + local, "+91 " + first + "1234-56789"])
      assert.equal(mobile(v), local);
  }
});

test("rejects missing, short, long, malformed and non-mobile numbers", () => {
  for (const v of [
    undefined, null, "", "1234567890", "5123456789", "987654321",
    "98765432101", "abcd9876543210", "+1 9876543210", "9+876543210",
    "+91987654321", "++919876543210", "09123456789", "919123456789",
  ]) assert.equal(mobile(v), "");
});

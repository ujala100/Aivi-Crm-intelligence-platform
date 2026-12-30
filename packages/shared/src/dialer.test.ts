import test from "node:test";
import assert from "node:assert/strict";
import { clickToCall } from "./dialer.js";

const tel = (href: string) => ({ method: "tel", href });

test("clickToCall cleans a valid number", async () => {
  assert.deepEqual(await clickToCall("+91 91234-56789"), tel("tel:+919123456789"));
});

test("clickToCall picks the first valid number and drops embedded +", async () => {
  assert.deepEqual(await clickToCall("6397192602, 01342-286093"), tel("tel:6397192602"));
  assert.deepEqual(await clickToCall("123 / 9876543210"), tel("tel:9876543210"));
  assert.deepEqual(await clickToCall("+91+9876543210"), tel("tel:+919876543210"));
});

test("clickToCall rejects too short or too long numbers", async () => {
  await assert.rejects(clickToCall("12345"));
  await assert.rejects(clickToCall("1234567890123456"));
});

test("clickToCall uses the adapter", async () => {
  const dialed: string[] = [];
  const result = await clickToCall("91234 56789", { dial: async (p) => { dialed.push(p); } });
  assert.deepEqual(result, { method: "adapter" });
  assert.deepEqual(dialed, ["9123456789"]);
});

test("clickToCall handles two space-separated numbers", async () => {
  assert.deepEqual(await clickToCall("9123456789 9876543210"), tel("tel:9123456789"));
  assert.deepEqual(await clickToCall("+91 91234 56789 98765 43210"), tel("tel:+919123456789"));
});

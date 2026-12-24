import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import {
  buildWebhookIdempotencyKey,
  normalizeDomain,
  normalizePhone
} from "./normalize.js";
import { classifySignInStatus, getDateIst } from "./istDate.js";
import { decryptSecret, encryptSecret } from "../services/cryptoSecrets.js";
import { verifyWebhookSignature } from "../middleware/hmacVerifier.js";

test("normalizePhone extracts 10-digit canonical number", () => {
  assert.equal(normalizePhone("+91 98765-43210"), "9876543210");
  assert.equal(normalizePhone("09876543210"), "9876543210");
  assert.equal(normalizePhone("12345"), null);
  assert.equal(normalizePhone(undefined), null);
});

test("normalizeDomain strips protocol, www, path, and lowercases", () => {
  assert.equal(normalizeDomain("HTTPS://WWW.Example.IO/pricing?a=1"), "example.io");
  assert.equal(normalizeDomain("hackmywebsite.io"), "hackmywebsite.io");
  assert.equal(normalizeDomain("not-a-domain"), null);
});

test("buildWebhookIdempotencyKey keeps lifecycle events distinct", () => {
  const k1 = buildWebhookIdempotencyKey("Exotel", "call_123", "call.ringing");
  const k2 = buildWebhookIdempotencyKey("exotel", "call_123", "call.completed");
  assert.notEqual(k1, k2);
  assert.equal(k2, "exotel:call_123:call.completed");
});

test("IST attendance late cutoff classifies 10:30:00 as present and 10:30:01 as late", () => {
  const onTime = new Date("2026-12-24T10:30:00+05:30");
  const oneSecLate = new Date("2026-12-24T10:30:01+05:30");
  assert.equal(getDateIst(onTime), "2026-12-24");
  assert.equal(classifySignInStatus(onTime), "present");
  assert.equal(classifySignInStatus(oneSecLate), "late");
});

test("AES-256-GCM encryptSecret/decryptSecret round-trips cleanly", () => {
  const key = crypto.randomBytes(32).toString("base64");
  const env = encryptSecret("whsec_super_secret_123", key);
  assert.notEqual(env.ct, "whsec_super_secret_123");
  assert.equal(decryptSecret(env, key), "whsec_super_secret_123");
});

test("verifyWebhookSignature validates HMAC and rejects tampered body or stale timestamp", () => {
  const secret = "test_hmac_secret";
  const rawBody = Buffer.from('{"event":"call.completed"}');
  const nowMs = 1_766_570_000_000;
  const ts = String(Math.floor(nowMs / 1000));
  const sig = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");

  const ok = verifyWebhookSignature({
    rawBody,
    signatureHeader: `sha256=${sig}`,
    timestampHeader: ts,
    secret,
    replayWindowSec: 300,
    nowMs
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.replayCheckPassed, true);

  const stale = verifyWebhookSignature({
    rawBody,
    signatureHeader: sig,
    timestampHeader: String(Number(ts) - 301),
    secret,
    replayWindowSec: 300,
    nowMs
  });
  assert.equal(stale.valid, false);
  assert.equal(stale.replayCheckPassed, false);

  const badSig = verifyWebhookSignature({
    rawBody: Buffer.from('{"event":"tampered"}'),
    signatureHeader: sig,
    timestampHeader: ts,
    secret,
    replayWindowSec: 300,
    nowMs
  });
  assert.equal(badSig.valid, false);
  assert.equal(badSig.replayCheckPassed, true);
});

import crypto from "node:crypto";

export interface HmacCheckResult {
  valid: boolean;
  replayCheckPassed: boolean;
  reason?: string;
}

/**
 * Pure HMAC-SHA256 + timestamp replay-window verifier (constant-time).
 * Used by Ujala's /api/crm/webhooks/dialer route middleware.
 */
export function verifyWebhookSignature(input: {
  rawBody: Buffer;
  signatureHeader: string | undefined;
  timestampHeader: string | undefined;
  secret: string;
  replayWindowSec: number;
  nowMs?: number;
}): HmacCheckResult {
  const nowSec = Math.floor((input.nowMs ?? Date.now()) / 1000);
  const ts = Number(input.timestampHeader);
  if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > input.replayWindowSec) {
    return { valid: false, replayCheckPassed: false, reason: "Timestamp missing or outside replay window." };
  }

  const providedHex = (input.signatureHeader ?? "").replace(/^sha256=/i, "").trim();
  if (!/^[0-9a-f]{64}$/i.test(providedHex)) {
    return { valid: false, replayCheckPassed: true, reason: "Malformed or missing X-AIVI-Signature." };
  }

  const expectedHex = crypto
    .createHmac("sha256", input.secret)
    .update(input.rawBody)
    .digest("hex");

  const providedBuf = Buffer.from(providedHex, "hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");
  const valid =
    providedBuf.length === expectedBuf.length &&
    crypto.timingSafeEqual(providedBuf, expectedBuf);

  return valid
    ? { valid: true, replayCheckPassed: true }
    : { valid: false, replayCheckPassed: true, reason: "Invalid HMAC signature." };
}

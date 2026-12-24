import crypto from "node:crypto";

export interface EncryptedEnvelope {
  v: 1;
  iv: string;
  tag: string;
  ct: string;
}

function parseMasterKey(base64Key: string): Buffer {
  const key = Buffer.from(base64Key, "base64");
  if (key.length !== 32) {
    throw new Error("CONFIG_ENCRYPTION_KEY must decode to exactly 32 bytes (AES-256-GCM).");
  }
  return key;
}

export function encryptSecret(plaintext: string, base64Key: string): EncryptedEnvelope {
  const key = parseMasterKey(base64Key);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    v: 1,
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
    ct: ciphertext.toString("base64")
  };
}

export function decryptSecret(envelope: EncryptedEnvelope, base64Key: string): string {
  const key = parseMasterKey(base64Key);
  const iv = Buffer.from(envelope.iv, "base64");
  const tag = Buffer.from(envelope.tag, "base64");
  const ct = Buffer.from(envelope.ct, "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString("utf8");
}

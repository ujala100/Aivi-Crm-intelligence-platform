/**
 * Normalize phone numbers to their trailing 10 digits (for India/general matching)
 * or full digit string if >10 digits and non-Indian prefix.
 * Returns null if fewer than 10 digits exist.
 */
export function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 10) return null;
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits.slice(-10);
}

/**
 * Normalize URL or hostname to lowercase root domain (strips protocol, www., path, port).
 */
export function normalizeDomain(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;
  try {
    const withProto = /^https?:\/\//.test(trimmed) ? trimmed : `https://${trimmed}`;
    const host = new URL(withProto).hostname.replace(/^www\./, "");
    return host.includes(".") ? host : null;
  } catch {
    return null;
  }
}

/**
 * Composite webhook idempotency key so lifecycle events (ringing/answered/completed)
 * for the same external_call_id never collide while exact retries deduplicate cleanly.
 */
export function buildWebhookIdempotencyKey(
  provider: string,
  externalCallId: string,
  eventType: string
): string {
  return `${provider.trim().toLowerCase()}:${externalCallId.trim()}:${eventType.trim().toLowerCase()}`;
}

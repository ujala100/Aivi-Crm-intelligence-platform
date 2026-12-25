function extractSinglePhone(candidate: string): string | null {
  const digits = candidate.replace(/\D/g, "");
  if (digits.length === 10) return digits;
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  if (digits.length > 12 && digits.startsWith("91")) return digits.slice(2, 12);
  return null;
}

/**
 * Normalize phone numbers to a canonical 10-digit number.
 * Multi-phone cells (e.g. "6397192602, 01342-286093 / 286094") return the FIRST
 * valid 10-digit number rather than accidentally grabbing a trailing extension.
 * Returns null if no valid 10+ digit number is present.
 */
export function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const parts = raw
    .split(/[,;/|\n]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  for (const part of parts) {
    const normalized = extractSinglePhone(part);
    if (normalized) return normalized;
  }

  // Fallback for unusual formatting containing spaces/dashes only (e.g. "+91 808 866 0000")
  const allDigits = raw.replace(/\D/g, "");
  if (allDigits.length === 10) return allDigits;
  if (allDigits.length === 12 && allDigits.startsWith("91")) return allDigits.slice(2);
  if (allDigits.length === 11 && allDigits.startsWith("0")) return allDigits.slice(1);
  return null;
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

export interface DialerAdapter {
  dial(phone: string): Promise<void>;
}

const digitsOf = (value: string) => value.replace(/\D/g, "");

/** Returns the first number with 10-15 digits, keeping only a leading +. */
export function firstPhone(input: string): string | null {
  for (const part of input.split(/[,;\/|\n]/)) {
    let candidate = part.trim();
    // Too long for one number: take space-separated pieces until 10 digits.
    if (digitsOf(candidate).length > 15) {
      let joined = "";
      for (const piece of candidate.split(/\s+/)) {
        joined += piece;
        if (digitsOf(joined).length >= 10) break;
      }
      candidate = joined;
    }
    const digits = digitsOf(candidate);
    if (digits.length >= 10 && digits.length <= 15) {
      return candidate.startsWith("+") ? `+${digits}` : digits;
    }
  }
  return null;
}

/** Uses the dialer adapter when configured, otherwise returns a tel: link (DN-05). */
export async function clickToCall(
  phone: string,
  adapter?: DialerAdapter
): Promise<{ method: "adapter" } | { method: "tel"; href: string }> {
  const number = firstPhone(phone);
  if (!number) throw new Error("Invalid phone number.");
  if (adapter) {
    await adapter.dial(number);
    return { method: "adapter" };
  }
  return { method: "tel", href: `tel:${number}` };
}

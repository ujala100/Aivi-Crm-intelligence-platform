export interface DialerAdapter {
  dial(phone: string): Promise<void>;
}

/** Returns the first candidate with 10-15 digits, keeping only a leading +. */
function firstPhone(input: string): string | null {
  for (const part of input.split(/[,;\/|\n]/)) {
    const digits = part.replace(/\D/g, "");
    if (digits.length >= 10 && digits.length <= 15) {
      return part.trim().startsWith("+") ? `+${digits}` : digits;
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

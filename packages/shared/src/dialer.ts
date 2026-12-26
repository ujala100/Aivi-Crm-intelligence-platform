export interface DialerAdapter {
  dial(phone: string): Promise<void>;
}

/** Uses the dialer adapter when configured, otherwise returns a tel: link (DN-05). */
export async function clickToCall(
  phone: string,
  adapter?: DialerAdapter
): Promise<{ method: "adapter" } | { method: "tel"; href: string }> {
  const number = phone.replace(/[^\d+]/g, "");
  if (number.replace(/\D/g, "").length < 10) {
    throw new Error("Invalid phone number.");
  }
  if (adapter) {
    await adapter.dial(number);
    return { method: "adapter" };
  }
  return { method: "tel", href: `tel:${number}` };
}

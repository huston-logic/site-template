import type { PaymentProvider } from "./types.ts";

/**
 * What the provider says of a payment page, in the four words the certificate ledger settles by. A page that finished unpaid, or that
 * cannot be read, is never "complete" or "expired", so nothing is marked spent or given back on a guess. Booking and the owner's
 * tools share it.
 */
export function sessionState(provider: PaymentProvider): (id: string) => Promise<"open" | "complete" | "expired" | "unknown"> {
  return async (id) => {
    const read = await provider.readSession(id);
    if (!read.ok || read.value === null) return "unknown";
    if (read.value.status === "expired") return "expired";
    if (read.value.status === "complete") return read.value.paymentStatus === "paid" ? "complete" : "open";
    return read.value.status === "open" ? "open" : "unknown";
  };
}

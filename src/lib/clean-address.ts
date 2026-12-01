// Takes what a payment page adds to its return or cancel address out of the address bar, before any tag reads it.
import { searchWithoutSessionId } from "@/gift-cards/confirm";

export function cleanAddress(): void {
  const { pathname, search, hash } = window.location;
  const rest = searchWithoutSessionId(search);
  if (rest !== search) window.history.replaceState(window.history.state, "", `${pathname}${rest}${hash}`);
}

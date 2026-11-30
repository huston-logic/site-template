import type { GiftCodeProps, GiftPrice, GiftSplit } from "./gift-code-types";

// Where the booking flow puts its gift certificate step. This file renders nothing and imports no client code, so a
// production build without certificate redemption ships none of it (design G1). next.config.ts points this import at
// ./gift-code-slot-on.tsx when redemption is on, and on every build that is not production (previews, CI and the
// showcase keep it). The split function lives here too, so the rule's module is also left out when it is off.
export function GiftCodeSlot(props: GiftCodeProps): null {
  void props;
  return null;
}

export function giftSplit(price: GiftPrice, balanceMinor: number, currency: string): GiftSplit | null {
  void price;
  void balanceMinor;
  void currency;
  return null;
}

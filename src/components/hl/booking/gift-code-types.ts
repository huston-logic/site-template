// What the booking flow and its gift certificate slot share. Types only, so the flow imports no gift certificate code.

/** A certificate the visitor applied. The code lives in React state only: never storage, never the address, never an event. */
export type AppliedGift = { code: string; ending: string; balanceMinor: number };

/** What the certificate pays of this booking (src/gift-cards/redeem.ts). */
export type GiftSplit = { appliedMinor: number; cardMinor: number; laterMinor: number };

export type GiftProblem = "blank" | "format" | "pending" | "not_found" | "expired" | "refunded" | "empty" | "rate_limited" | "unavailable";

export type GiftCodeProps = {
  applied: AppliedGift | null;
  split: GiftSplit | null;
  /** Money in the booking's currency, from minor units. */
  money: (minor: number) => string;
  problem: GiftProblem | null;
  /** A plain message under the field (a changed balance, a removal). */
  notice: string | null;
  /** Counts up each time the parent wants the field focused (a refusal at checkout). */
  focusCount: number;
  onApply: (gift: AppliedGift) => void;
  onRemove: () => void;
  onProblem: (problem: GiftProblem | null) => void;
};

export type GiftPrice = { totalMinor: number; dueNowMinor: number; dueLaterMinor: number };

"use client";

import dynamic from "next/dynamic";
import type { GiftCardFormProps } from "./form-slot-props";

// Loaded through next/dynamic so only a page that shows the gift card block downloads the form (see
// src/components/hl/on-demand.tsx).
const GiftCardForm = dynamic(() => import("@/components/hl/GiftCardForm").then((m) => m.GiftCardForm));

// Used in place of ./form-slot.tsx when the build can sell gift cards (see next.config.ts).
export function GiftCardFormSlot(props: GiftCardFormProps) {
  return <GiftCardForm {...props} />;
}

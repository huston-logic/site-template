"use client";

import dynamic from "next/dynamic";
import type { BookingFlowProps } from "./flow-slot-props";

// Loaded through next/dynamic so only a page that shows the booking block downloads the flow (see
// src/components/hl/on-demand.tsx).
const BookingFlow = dynamic(() => import("@/components/hl/BookingFlow").then((m) => m.BookingFlow));

// Used in place of ./flow-slot.tsx when the build can take bookings (see next.config.ts).
export function BookingFlowSlot(props: BookingFlowProps) {
  return <BookingFlow {...props} />;
}

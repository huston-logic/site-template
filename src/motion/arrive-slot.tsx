import type { ReactNode } from "react";

// The slot the block renderer wraps its observers in. This one passes its children through untouched (it adds nothing to
// the page, not even an empty child); `next.config.ts` swaps in `arrive-slot-on.tsx` only for a build with `motion.arrive`
// on, so a build without it has no ArriveObserver code.
export function WithArrive({ children }: { children: ReactNode }) {
  return children;
}

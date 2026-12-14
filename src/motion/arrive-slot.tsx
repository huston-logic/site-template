// The slot the block renderer fills with the arrive-on-scroll script. This one is empty; `next.config.ts` swaps in
// `arrive-slot-on.tsx` only for a build with `motion.arrive` on, so a build without it has no ArriveObserver code.
export function ArriveObserver() {
  return null;
}

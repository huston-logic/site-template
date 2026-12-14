import type { ReactNode } from "react";
import { ArriveObserver } from "./ArriveObserver";

// The arrive-on-scroll script, beside the renderer's own observer, for a build with `motion.arrive` on (see arrive-slot.tsx).
export function WithArrive({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <ArriveObserver />
    </>
  );
}

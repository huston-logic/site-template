import type { ReactNode } from "react";
import type { heroStep } from "@/motion/attrs";
import type { FieldMark } from "@/edit-mode/markers";

/** The small line above a heading (§7.3): Outfit 500, green, sentence case. Only where the copy has an eyebrow. */
export function Eyebrow({ children, className = "", mark, motion }: { children: ReactNode; className?: string; mark?: FieldMark; motion?: ReturnType<typeof heroStep> }) {
  return <p className={`font-ui text-eyebrow font-medium text-green ${className}`} {...mark} {...motion}>{children}</p>;
}

import type { ReactNode } from "react";
import type { FieldMark } from "./markers";

/** Wraps text in a span that carries `mark`, only when the mark is not empty, so a build without markers renders `children` alone. */
export function Marked({ mark, children }: { mark: FieldMark; children: ReactNode }) {
  return Object.keys(mark).length > 0 ? <span {...mark}>{children}</span> : <>{children}</>;
}

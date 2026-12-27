import type { ReactNode } from "react";
import { rowLook } from "@/blocks/action-look";
import type { ActionStyle } from "@/blocks/schema";
import { field } from "@/edit-mode/markers";
import { ActionLink } from "./ActionLink";

/** A section's `buttons` field: what `buttons: "row"` gives it (src/blocks/schema.ts). */
export type RowButtons = readonly { action: { label: string; href: string; style?: ActionStyle } }[] | undefined;

type ButtonRowProps = {
  buttons: NonNullable<RowButtons>;
  /** The section's own button, which the row then follows on the same line. */
  lead?: ReactNode;
  className?: string;
};

/**
 * A section's buttons on one line, wrapping on a phone. The first button of a section is the filled one and any after it a
 * text link, unless the page says otherwise. Sections call `buttonsUnder` or `buttonsBeside`, which draw nothing for no
 * buttons, so a page with none is unchanged.
 */
export function ButtonRow({ buttons, lead, className }: ButtonRowProps) {
  const own = lead ? 1 : 0;
  return (
    <div className={`flex flex-wrap items-center gap-x-6 gap-y-3 ${className ?? ""}`}>
      {lead}
      {buttons.map((entry, index) => (
        <ActionLink key={index} action={entry.action} fallback={rowLook(own + index)} mark={field(`/buttons/${index}/action/label`)} />
      ))}
    </div>
  );
}

/**
 * The row below a section's last words: `last` itself when there are no buttons, so the section's markup stays exactly as it
 * was, else `last` and then the row. The space above the row is set here, the same in every section.
 */
export function buttonsUnder(last: ReactNode, buttons: RowButtons): ReactNode {
  if (!buttons || buttons.length === 0) return last;
  return (
    <>
      {last}
      <ButtonRow buttons={buttons} className="mt-10" />
    </>
  );
}

/** The row beside a section's own button, inside the box that already holds it: `lead` itself when there are no more. */
export function buttonsBeside(lead: ReactNode, buttons: RowButtons, className?: string): ReactNode {
  if (!buttons || buttons.length === 0) return lead;
  return <ButtonRow buttons={buttons} lead={lead} className={className} />;
}

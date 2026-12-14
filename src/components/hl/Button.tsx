import type { FieldMark, LookMark } from "@/edit-mode/markers";
import { pressClass } from "@/motion/attrs";
import { ArrowLabel } from "./Arrow";
import { HlLink } from "./HlLink";

type ButtonProps = {
  href: string;
  /** The label as written in the copy, with its trailing arrow character when it has one. */
  children: string;
  fullWidthOnMobile?: boolean;
  className?: string;
  /** Edit mode mark for the label: it lands on the label text, never on the arrow. */
  mark?: FieldMark;
  /** Edit mode mark for the look (ActionLink passes it). */
  look?: LookMark;
};

/** Primary button (§7.10): ink fill, silver label, 54px tall. Hover and focus draw a silver underline; no color change. */
export function Button({ href, children, fullWidthOnMobile = false, className = "", mark, look }: ButtonProps) {
  const width = fullWidthOnMobile ? "w-full justify-center md:w-auto md:justify-start" : "";
  return (
    <HlLink
      href={href}
      look={look}
      className={`inline-flex min-h-13.5 items-center rounded-btn bg-ink pl-5.5 pr-6 font-ui text-btn font-semibold text-silver [--hl-u-color:var(--hl-silver)] ${width} ${className}${pressClass}`}
    >
      <ArrowLabel mark={mark}>{children}</ArrowLabel>
    </HlLink>
  );
}

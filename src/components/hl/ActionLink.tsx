import { actionLook } from "@/blocks/action-look";
import { resolveHref } from "@/blocks/links";
import type { ActionStyle } from "@/blocks/schema";
import { lookMark, type FieldMark } from "@/edit-mode/markers";
import { Button } from "./Button";
import { TextLink } from "./TextLink";

type ActionLinkProps = {
  action: { label: string; href: string; style?: ActionStyle };
  /** The look the block gives its action when the page says nothing. */
  fallback: ActionStyle;
  mark?: FieldMark;
};

/** A block's action as the filled Button or the Text link: the page's `style`, else the block's own choice. */
export function ActionLink({ action, fallback, mark }: ActionLinkProps) {
  const look = actionLook(action, fallback);
  const Look = look === "link" ? TextLink : Button;
  return (
    <Look href={resolveHref(action.href)} mark={mark} look={lookMark(look, action.style !== undefined)}>
      {action.label}
    </Look>
  );
}

// The table of limits (design 5 of docs/superpowers/specs/2026-12-29-ask-conversation-design.md): for each, the closest thing the editor does or
// tells the owner to do, and the buttons offered beside it. The reasons are in limits.ts, which the editor's script carries too; this table is the
// Worker's and the tests' own, because a site without big builds never ships the words of one. Import-free apart from its sibling's names.
import type { LimitName } from "./limits.ts";

/** What a button beside a limit does. The ask's answer uses the same words (`LeftButton` in ask/contract.ts). */
export type LimitGo = "publish" | "new-page" | "duplicate" | "build" | "person";
export type LimitButton = { readonly label: string; readonly go: LimitGo };

const BUILD: LimitButton = { label: "Build it for me", go: "build" };
const DUPLICATE: LimitButton = { label: "Duplicate this part", go: "duplicate" };
const PERSON: LimitButton = { label: "Send to a person", go: "person" };
const NEW_PAGE: LimitButton = { label: "New page", go: "new-page" };
const PUBLISH: LimitButton = { label: "Publish", go: "publish" };

/**
 * Every limit an owner can meet. `closest`: what the editor does by itself, or what the reason tells the owner to do. `buttons`: what is offered,
 * the first that is true on the site first. A refusal at a limit names its row, so the answer to an ask can carry the button too.
 */
export const LIMITS: Readonly<Record<LimitName, { readonly closest: string; readonly buttons: readonly LimitButton[] }>> = {
  /** A section above the top one. */
  top: { closest: "moved as far up as it goes", buttons: [] },
  /** A section below the closing one. */
  closing: { closest: "moved as far down as it goes", buttons: [] },
  /** A list with no design that holds more. */
  full: { closest: "a design that holds more, where the section has one", buttons: [BUILD, DUPLICATE, PERSON] },
  /** Fewer items than a list needs, with no design that needs fewer. */
  few: { closest: "a design that needs fewer, where the section has one; else change the item or hide the whole part", buttons: [] },
  /** A design that has no room for what the section holds. */
  design: { closest: "take one out or add one first", buttons: [] },
  /** As many of one kind of section as a page takes. */
  most: { closest: "the section that says the same kind of thing", buttons: [NEW_PAGE] },
  /** As many sections as a page takes. */
  page: { closest: "take one out, or start a new page", buttons: [NEW_PAGE] },
  /** A third button. */
  buttons: { closest: "put it in the place of one of the two", buttons: [] },
  /** As many changes, pages, items or new photos as one publish carries. */
  publish: { closest: "publish what is there, then go on", buttons: [PUBLISH] },
  /** A section its page can't do without. */
  stays: { closest: "change its words or its look, or hide what can be hidden", buttons: [] },
  /** More steps than one answer holds. */
  steps: { closest: "make the first ones, and say the rest back as the next step", buttons: [] },
};

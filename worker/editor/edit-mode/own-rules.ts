// The site's own rules an owner meets most, answered in the owner's words before the build runs (Edit mode build 12, fix round of PR 2).
// Each decision is the validator's own function (src/blocks/validate.ts, src/settings/business.ts); only the sentence is written here.
// Pure: no I/O. Anything these do not catch is still judged by the build.
import type { EditableField } from "../../../src/edit-mode/fields.ts";
import { ALT_MAX } from "../../../src/edit-mode/fields.ts";
import { altProblem, duplicateSeoProblems, linkProblem, vagueLinkProblem, type SeoEntry } from "../../../src/blocks/validate.ts";
import { isEmail, isPhone } from "../../../src/settings/business.ts";
import { isObject } from "../json.ts";

export const RULE_WORDS = {
  button: "A button should say what it does, like 'Book a visit'.",
  photo: "Say what the photo shows in a few words, like 'A baker shaping loaves'.",
  phone: "That doesn't look like a phone number. Use numbers, like 555 0142.",
  email: "That doesn't look like an email address.",
  noPage: "That page isn't on your site. Pick one of your pages.",
  menuName: (name: string) => `A menu name like \u201c${name}\u201d doesn't say where it goes. Use the page's own name.`,
  sameSearch: "Another page already uses this. Give this page its own.",
  notHttps: "Type a web address that starts with https://",
} as const;

/** What the rules need to know of the site, with the draft applied. */
export interface RuleSite {
  /** Whether a path is a live page of this site, or a page the draft makes. */
  hasPage: (path: string) => boolean;
  /** The search title and description of every other live page and post. */
  seo: () => readonly SeoEntry[];
  /** The name the owner gave an upload, by its `upload:<id>` src. */
  uploadName: (src: string) => string | undefined;
}

const HAS_PLACEHOLDER = /\[\[[^\]]+\]\]/;

/** A button's link: one of the site's pages, or a web address. A mailto:, tel: or file link with a mistake in it is left to the build. */
function linkRefusal(href: string, site: RuleSite): string | null {
  const shape = linkProblem(href, { repo: { imageExists: () => true, fileExists: () => true }, pages: null });
  if (href.startsWith("/") && !href.startsWith("//") && !href.startsWith("/files/")) {
    const path = /^[^?#]*/.exec(href)?.[0] ?? href;
    return shape !== null || !site.hasPage(path) ? RULE_WORDS.noPage : null;
  }
  return shape === null || /^(?:mailto:|tel:|\/files\/)/i.test(href) ? null : RULE_WORDS.notHttps;
}

/** Why the owner's value cannot be kept, or null. `target` is the page or document, `pointer` the edit's own. */
export function ruleRefusal(edit: { target: string; pointer: string; field: EditableField; value: unknown }, site: RuleSite): string | null {
  const { target, pointer, field, value } = edit;
  if (field.kind === "image") {
    if (!isObject(value) || typeof value.alt !== "string") return null;
    if (value.alt.length > ALT_MAX) return `This photo's description is ${value.alt.length} letters. It fits ${ALT_MAX}.`;
    const name = typeof value.src === "string" ? site.uploadName(value.src) : undefined;
    return altProblem(value.alt) !== null || name?.trim().toLowerCase() === value.alt.trim().toLowerCase() ? RULE_WORDS.photo : null;
  }
  if (typeof value !== "string" || value.trim() === "") return null;
  if (target === "settings:business") {
    if (HAS_PLACEHOLDER.test(value)) return null;
    if (pointer === "/phone") return isPhone(value) ? null : RULE_WORDS.phone;
    if (pointer === "/email") return isEmail(value) ? null : RULE_WORDS.email;
    return null;
  }
  const page = target.startsWith("/");
  if ((page || target.startsWith("item:posts/")) && (pointer === "/title" || pointer === "/description")) {
    const mine: SeoEntry = { file: "this", title: pointer === "/title" ? value : undefined, description: pointer === "/description" ? value : undefined };
    return duplicateSeoProblems(site.seo(), [mine]).length > 0 ? RULE_WORDS.sameSearch : null;
  }
  if (page && pointer === "/menu/label") return vagueLinkProblem(value, "") === null ? null : RULE_WORDS.menuName(value.trim());
  if (page && pointer.endsWith("/href")) return linkRefusal(value, site);
  // Only a button's own label is judged by the validator; a booking button's words are a plain text field there.
  if (page && pointer.endsWith("/label") && field.word === "Button") return vagueLinkProblem(value, "") === null ? null : RULE_WORDS.button;
  return null;
}

// The site's own rules an owner meets most, answered in the owner's words before the build runs (Edit mode build 12, fix round of PR 2).
// Each decision is the validator's own function (src/blocks/validate.ts, src/settings/business.ts); only the sentence is written here.
// Pure: no I/O. Anything these do not catch is still judged by the build.
import type { EditableField } from "../../../src/edit-mode/fields.ts";
import { ALT_MAX } from "../../../src/edit-mode/fields.ts";
import { altProblem, duplicateSeoProblems, linkProblem, vagueLinkProblem, type SeoEntry } from "../../../src/blocks/validate.ts";
import { linksInWords } from "../../../src/lib/marks.ts";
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
  noBooking: "Your site has no booking link yet.",
  noDemo: "The demo isn't turned on for this site.",
  noSpot: "That spot isn't on that page any more.",
  noFile: "That file isn't on your site.",
  noUpload: "That file isn't in your files any more.",
  photoNotFile: "That's a photo. A button can open a PDF.",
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
  /** What a link may go to besides pages (build 13): left out, nothing but pages and addresses is judged. */
  links?: LinkSite;
}

export interface LinkSite {
  /** A PDF the site serves, by its address (`/files/x.pdf`). */
  hasFile: (href: string) => boolean;
  /** What an `upload:<id>` is, undefined when the owner's files have no such one. */
  uploadKind: (href: string) => "pdf" | "photo" | undefined;
  /** Whether a page, with the draft, has a section at that address. */
  hasSpot: (path: string, anchor: string) => boolean;
  booking: boolean;
  demo: boolean;
}

/** Every kind of place a button or a link in words can go: a row each on the Where it goes screen (layers/buttons.ts, whereView). */
export const PLACE_KINDS = ["page", "spot", "demo", "phone", "email", "file", "website", "booking"] as const;
export type PlaceKind = (typeof PLACE_KINDS)[number];
export function placeKindOf(href: string): PlaceKind {
  if (href === "@booking") return "booking";
  if (/^tel:/i.test(href)) return "phone";
  if (/^mailto:/i.test(href)) return "email";
  if (/^(?:upload:|\/files\/)/.test(href)) return "file";
  if (!href.startsWith("/")) return "website";
  return href.includes("?try-it") ? "demo" : href.includes("#") ? "spot" : "page";
}

const HAS_PLACEHOLDER = /\[\[[^\]]+\]\]/;

/** Where a button or a link may go: one of the site's pages or a spot on one, the demo, a number, an address, a file, another website or the booking link. */
export function linkRefusal(href: string, site: RuleSite): string | null {
  const links = site.links;
  if (href === "@booking") return links && !links.booking ? RULE_WORDS.noBooking : null;
  if (/^upload:[a-z0-9]{8}$/.test(href)) {
    const kind = links?.uploadKind(href);
    return links === undefined || kind === "pdf" ? null : kind === "photo" ? RULE_WORDS.photoNotFile : RULE_WORDS.noUpload;
  }
  const shape = linkProblem(href, { repo: { imageExists: () => true, fileExists: () => true }, pages: null });
  if (/^tel:/i.test(href)) return shape === null && href.replace(/[^0-9]/g, "").length >= 7 ? null : RULE_WORDS.phone;
  if (/^mailto:/i.test(href)) return shape === null && isEmail(href.slice("mailto:".length)) ? null : RULE_WORDS.email;
  if (href.startsWith("/files/")) return shape === null && (links?.hasFile(href) ?? true) ? null : RULE_WORDS.noFile;
  if (href.startsWith("/") && !href.startsWith("//")) {
    const path = /^[^?#]*/.exec(href)?.[0] ?? href;
    if (shape !== null || !site.hasPage(path)) return RULE_WORDS.noPage;
    if (href.includes("?try-it") && links && !links.demo) return RULE_WORDS.noDemo;
    const hash = href.indexOf("#");
    return hash !== -1 && links && !links.hasSpot(path, href.slice(hash + 1)) ? RULE_WORDS.noSpot : null;
  }
  return shape === null ? null : RULE_WORDS.notHttps;
}

/** Whether a photo's description says too little: nothing, a bare "photo", or only the file's own name. */
export const saysTooLittle = (alt: string, fileName: string | undefined): boolean => altProblem(alt) !== null || fileName?.trim().toLowerCase() === alt.trim().toLowerCase();

/** Why the owner's value cannot be kept, or null. `target` is the page or document, `pointer` the edit's own, `current` the value there now. */
export function ruleRefusal(edit: { target: string; pointer: string; field: EditableField; value: unknown; current?: unknown }, site: RuleSite): string | null {
  const { target, pointer, field, value } = edit;
  if (field.kind === "image") {
    if (!isObject(value) || typeof value.alt !== "string") return null;
    if (value.alt.length > ALT_MAX) return `This photo's description is ${value.alt.length} letters. It fits ${ALT_MAX}.`;
    const name = typeof value.src === "string" ? site.uploadName(value.src) : undefined;
    return saysTooLittle(value.alt, name) ? RULE_WORDS.photo : null;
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
  // A link in the words is judged as a button's place is. One that was there already is left to the content check.
  if (page && field.kind === "text" && field.format?.includes("link")) {
    const before = typeof edit.current === "string" ? linksInWords(edit.current) : [];
    for (const href of linksInWords(value)) {
      const no = before.includes(href) ? null : linkRefusal(href, site);
      if (no !== null) return no;
    }
    return null;
  }
  // Only a button's own label is judged by the validator; a booking button's words are a plain text field there.
  if (page && pointer.endsWith("/label") && field.word === "Button") return vagueLinkProblem(value, "") === null ? null : RULE_WORDS.button;
  return null;
}

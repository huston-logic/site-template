// Block schema: what a block is, what fields it takes and how a page file is shaped. Import-free (plain Node and Next
// both load it), so no aliases, enums or parameter properties. Content types are inferred from the field schema, so a
// component's props and the content check can never disagree.
import { HAS_SECOND_VOICE } from "../brand/second-voice.ts";
import type { CollectionKind } from "../collections/schema.ts";
import type { ServedNeed } from "../edit-mode/jobs.ts";
import type { Mark } from "../lib/marks.ts";
import { CONTACT_PATH, THANKS_PATH } from "./contact-path.generated.ts";

export const MENU_PLACES = ["header", "footer", "legal"] as const;
export type MenuPlace = (typeof MENU_PLACES)[number];

/**
 * The contact page's address and its thank-you page (always `<contact page>/thanks`). Both come from `contact.pagePath` in
 * site.config.ts through a generated file (npm run sync:config), so no client code carries the whole site config.
 */
export { CONTACT_PATH, THANKS_PATH };

/** Paths a page may not take: routes the site already owns. */
export const RESERVED_PATHS: readonly string[] = ["/blocks", "/api", THANKS_PATH, "/gift-cards/thanks", "/booking/thanks", "/og.png", "/icon.svg", "/sitemap.xml", "/robots.txt", "/404", "/index", "/_not-found", "/_next", "/mcp", "/owner", "/oauth"];
/** Pages that must exist and be live: the booking fallback and the form live on the contact page. */
export const REQUIRED_LIVE: readonly string[] = ["/", CONTACT_PATH];
/** The site's booking link (the scheduler, else the contact page's #book). */
export const BOOKING_LINK = "@booking";

/** Alt text that says nothing. Same entries as `genericAltText` in scripts/change-scope-rules.mjs (a test keeps them equal). */
export const GENERIC_ALT_WORDS = [
  "image",
  "img",
  "photo",
  "picture",
  "graphic",
  "icon",
  "logo",
  "alt",
  "alt text",
  "todo",
  "tbd",
  "untitled",
  "placeholder",
];

/** Link text that does not say where the link goes (compared lowercase, without trailing punctuation, arrows and »). */
export const VAGUE_LINK_TEXT = [
  "click here",
  "click",
  "here",
  "read more",
  "learn more",
  "more",
  "find out more",
  "see more",
  "view more",
  "more info",
  "more information",
  "link",
  "this link",
  "this",
  "go",
];

/** The shapes an image slot can have (width:height). Each image field names one; the picture is cropped to it. */
export const IMAGE_SHAPES = ["3:2", "4:3", "4:5", "1:1", "16:9"] as const;
export type ImageShape = (typeof IMAGE_SHAPES)[number];
/** Where a cropped picture keeps its focus. */
export const IMAGE_FOCUS = ["center", "top", "bottom", "left", "right"] as const;
export type ImageFocus = (typeof IMAGE_FOCUS)[number];
/** A PDF a link may point to: /files/<lowercase words and digits joined by hyphens>.pdf */
export const FILE_LINK_RE = /^\/files\/[a-z0-9]+(?:-[a-z0-9]+)*\.pdf$/;

/**
 * `label` is for the AI, the chat tools and the docs. `word` is what the owner reads in Edit mode: one of `OWNER_WORDS`
 * (src/edit-mode/owner-words.ts), given only where that file's rule would pick a wrong one.
 */
type FieldBase = { label: string; help?: string; word?: string };
/** A field is required unless it says `required: false`. */
type Optionality = { required?: boolean };

/** What a text field's words may carry: nothing, a heading's marks, one line's, or a long text's. */
export type TextPreset = "heading" | "line" | "paragraph" | "none";

const PRESET_MARKS: Record<TextPreset, readonly Mark[]> = {
  heading: ["bold", "accent"],
  line: ["bold", "italic"],
  paragraph: ["bold", "italic", "link", "list", "newline"],
  none: [],
};
/** Field names that are headings, and the one that holds a button's words. */
const HEADING_NAMES = ["title", "heading", "headline"];
const BUTTON_NAME = "buttonLabel";

/** A text field's preset: its own, else none for a button's words and text that is not on the page, heading by its name, else line. */
export function textPreset(name: string, field: { format?: TextPreset; editInPlace?: false }): TextPreset {
  if (field.format !== undefined) return field.format;
  if (field.editInPlace === false || name === BUTTON_NAME) return "none";
  return HEADING_NAMES.includes(name) ? "heading" : "line";
}

/** The marks a preset allows on this site, in the order the editor's row shows them. */
export function presetMarks(preset: TextPreset): readonly Mark[] {
  return HAS_SECOND_VOICE ? PRESET_MARKS[preset] : PRESET_MARKS[preset].filter((mark) => mark !== "accent");
}

export type TextField = FieldBase &
  Optionality & {
    kind: "text";
    max: number;
    min?: number;
    /**
     * `false` for text that is not words on the page (a link address, an aria-label, an id, an image path or a description
     * stored as text): Edit mode never offers it to tap, so no element carries its mark. Chat edits still change it.
     */
    editInPlace?: false;
    /** What the words may carry (build 13, Format). Without one, `textPreset` decides. `paragraph` needs a component that draws with `RichText`. */
    format?: TextPreset;
  };
export type LinkField = FieldBase & Optionality & { kind: "link" };
/** The looks a button may take: the filled Button and the green Text link. A site adds one here and in `actionLook` (src/blocks/action-look.ts). */
export const ACTION_STYLES = ["button", "link"] as const;
export type ActionStyle = (typeof ACTION_STYLES)[number];
export type ActionField = FieldBase & Optionality & { kind: "action"; labelMax: number };
export type ImageField = FieldBase &
  Optionality & {
    kind: "image";
    shape: ImageShape;
    /**
     * This picture can be the largest thing on a phone's first screen: an owner's upload published into it also gets a copy 800 wide
     * beside it (`<id>-small.webp`), which `photoFile` (src/lib/photo-files.ts) returns as `small`. Only a section's own fields take it.
     */
    phoneCopy?: true;
  };
export type VideoField = FieldBase & Optionality & { kind: "video" };
export type BooleanField = FieldBase & Optionality & { kind: "boolean" };
export type ChoiceField = FieldBase & Optionality & { kind: "choice"; options: readonly string[] };
export type ListField = FieldBase & Optionality & {
  kind: "list";
  of: Field;
  min: number;
  max: number;
  /** What the owner reads for one item in Edit mode, one of `OWNER_WORDS`; given only where the rule would pick a wrong one. */
  itemWord?: string;
  /** Optional fields of the list's items that every item gives or none does (for example a photo on every idea). */
  together?: readonly string[];
};
export type ObjectField = FieldBase & Optionality & { kind: "object"; fields: Fields };
/** A calendar date written YYYY-MM-DD. */
export type DateField = FieldBase & Optionality & { kind: "date" };
/** A calendar date and a time of day written YYYY-MM-DDTHH:MM, in the site's time zone. With `dayAlone` the time may be left out (YYYY-MM-DD). */
export type DateTimeField = FieldBase & Optionality & { kind: "datetime"; dayAlone?: true };
/** A whole number from `min` to `max`. */
export type NumberField = FieldBase & Optionality & { kind: "number"; min: number; max: number };
/** The id of a live form (src/content/forms/<id>.json) other than the contact form. */
export type FormRefField = FieldBase & Optionality & { kind: "form" };
/** A Spotify or Apple Podcasts episode address (the audio allowlist in embeds.ts). */
export type AudioField = FieldBase & Optionality & { kind: "audio" };
/** A post body: a list of parts (see BodyPart). */
export type BodyField = FieldBase & Optionality & { kind: "body"; maxParts: 200; maxChars: 40000 };
/** A catalog price: `{ low, high }` in whole currency units, or the string "ask". */
export type PriceField = FieldBase & Optionality & { kind: "price" };
/** A catalog item's filter values: filter id to a list of value ids, judged against the catalog settings. */
export type FilterValuesField = FieldBase & Optionality & { kind: "filter-values" };
/** A catalog item's option groups: a list of group ids from the pricing table. */
export type OptionGroupsField = FieldBase & Optionality & { kind: "option-groups" };
/** The slug of a visible catalog item. */
export type CatalogItemField = FieldBase & Optionality & { kind: "catalog-item" };

export type Field =
  | TextField
  | LinkField
  | ActionField
  | ImageField
  | VideoField
  | BooleanField
  | ChoiceField
  | ListField
  | ObjectField
  | DateField
  | DateTimeField
  | NumberField
  | AudioField
  | BodyField
  | PriceField
  | FilterValuesField
  | OptionGroupsField
  | CatalogItemField
  | FormRefField;
export type Fields = { readonly [name: string]: Field };

/** Text with links in it: a string, or a list of strings and link objects. Its strings take no link written as a mark. */
export type Inline = string | (string | { text: string; href: string })[];

export const BODY_HEADING_LEVELS = [2, 3] as const;
export const BODY_LIST_STYLES = ["bullet", "number"] as const;
export const BODY_LIST_ITEMS_MAX = 30;

/** One part of a post body. */
export type BodyPart =
  | { type: "heading"; level: 2 | 3; text: string }
  | { type: "paragraph"; text: Inline }
  | { type: "list"; style: "bullet" | "number"; items: Inline[] }
  | { type: "quote"; text: string; source?: string }
  | { type: "photo"; image: { src: string; alt: string; focus?: ImageFocus }; caption?: string };

type Simplify<T> = { [K in keyof T]: T[K] } & {};
type RequiredKeys<F> = { [K in keyof F]: F[K] extends { required: false } ? never : K }[keyof F];
type OptionalKeys<F> = { [K in keyof F]: F[K] extends { required: false } ? K : never }[keyof F];

type ValueOf<T> = T extends { kind: "text" | "link" | "video" | "date" | "datetime" | "audio" | "form" | "catalog-item" }
  ? string
  : T extends { kind: "price" }
    ? { low: number; high: number } | "ask"
    : T extends { kind: "filter-values" }
      ? Record<string, string[]>
      : T extends { kind: "option-groups" }
        ? string[]
        : T extends { kind: "number" }
    ? number
    : T extends { kind: "body" }
      ? BodyPart[]
  : T extends { kind: "action" }
    ? { label: string; href: string; style?: ActionStyle }
    : T extends { kind: "image" }
      ? { src: string; alt: string; focus?: ImageFocus }
      : T extends { kind: "boolean" }
        ? boolean
        : T extends { kind: "choice"; options: infer O extends readonly string[] }
          ? O[number]
          : T extends { kind: "list"; of: infer I }
            ? ValueOf<I>[]
            : T extends { kind: "object"; fields: infer G extends Fields }
              ? ContentOf<G>
              : never;

/** The content a block holds, inferred from its fields: required fields are plain, optional ones are `?`. */
export type ContentOf<F extends Fields> = Simplify<{ [K in RequiredKeys<F>]: ValueOf<F[K]> } & { [K in OptionalKeys<F>]?: ValueOf<F[K]> }>;

export type Placement = {
  position: "first" | "last" | "any";
  maxPerPage: number;
  rhythm: "hero" | "section" | "compact";
  joinsHero?: boolean;
  /** The one page path this block may be used on (for example the post index on /blog). */
  onlyOn?: string;
};

export type Motion = ({ entrance: "default" } | { entrance: "none"; reason: string }) & {
  /** The page's one focal animation: names an @keyframes hl-signature-<keyframes> in hl.css. */
  signature?: { keyframes: string; reason: string };
};

/** The most sections a page takes. */
export const MAX_BLOCKS = 20;

/**
 * How many entries a design shows, where it takes fewer than the section's own list allows (a layout made for two photos). A list left out
 * takes what its field says. When a list is full and another design holds more, the editor changes the design (docs/EDITING.md).
 */
export type Holds = Readonly<Record<string, { readonly min?: number; readonly max?: number }>>;
/** `looks`: the design as a person sees it, after "with" or "has" ("the photo on the right"). An owner reads it, and never the name. `onPhone`: what a phone
 *  shows where `looks` is true only of a wide screen, after "On a phone" ("it stays above the words"). */
export type Variant = { name: string; looks?: string; onPhone?: string; description: string; holds?: Holds };
/** What the editor calls a design to its owner. A section that does not say goes by its name, in words. */
export const looksOf = (variant: Pick<Variant, "name" | "looks">): string => variant.looks ?? `the \u201c${variant.name.replaceAll("-", " ")}\u201d design`;

/**
 * Whether a section takes its own row of buttons under its words (`ButtonRow`), or why it takes none. Every library section
 * says one of the two; `"row"` gives it the field `buttons` (`defineBlock`).
 */
export type ButtonsChoice = "row" | { readonly none: string };
/** At most this many buttons in a row; one where the section has a button of its own, so no section shows more than two. */
export const ROW_BUTTONS_MAX = 2;
export const ROW_LABEL_MAX = 40;

/** The `buttons` field a row section gets: an optional list, each entry one button. */
export type ButtonsField = {
  readonly kind: "list";
  readonly label: "Buttons";
  /** The owner reads "Button 1", never the section's word for its own items ("Question 1"). */
  readonly itemWord: "Button";
  readonly min: 0;
  readonly max: number;
  readonly required: false;
  readonly of: {
    readonly kind: "object";
    readonly label: "Button";
    readonly fields: { readonly action: { readonly kind: "action"; readonly label: "Button"; readonly labelMax: number } };
  };
};

function buttonsField(fields: Fields): ButtonsField {
  const ownButton = Object.values(fields).some((field) => field.kind === "action");
  return {
    kind: "list",
    label: "Buttons",
    itemWord: "Button",
    min: 0,
    max: ownButton ? ROW_BUTTONS_MAX - 1 : ROW_BUTTONS_MAX,
    required: false,
    of: { kind: "object", label: "Button", fields: { action: { kind: "action", label: "Button", labelMax: ROW_LABEL_MAX } } },
  };
}

/**
 * How many buttons a section's row takes with this content: two, less the section's own button while it is there. A section whose
 * own button may be left out, and is, has room for two in its row, so it never holds fewer than it did. `isOut` says a button the
 * content still has is taken out by a change that is not published.
 */
export function rowRoom(fields: Fields, content: unknown, isOut: (name: string) => boolean = () => false): number {
  const has = typeof content === "object" && content !== null ? (content as Readonly<Record<string, unknown>>) : {};
  const own = Object.keys(fields).some((name) => fields[name]?.kind === "action" && has[name] !== undefined && !isOut(name));
  return own ? ROW_BUTTONS_MAX - 1 : ROW_BUTTONS_MAX;
}

/** Entries that show: a hidden one takes a place in the list, and is not counted towards the fewest it needs. */
const countIn = (value: unknown): { all: number; shown: number } =>
  Array.isArray(value) ? { all: value.length, shown: value.filter((entry) => !(typeof entry === "object" && entry !== null && (entry as { hidden?: unknown }).hidden === true)).length } : { all: 0, shown: 0 };

type Designed = { readonly fields: Fields; readonly variants: readonly Variant[] };
/** The design a section has: the first is the one it has with none named. */
const variantOf = (definition: Designed, variant: unknown): Variant | undefined => definition.variants.find((entry) => entry.name === variant) ?? definition.variants[0];

/** The fewest and the most entries of a list in one design; null for a field that is no list. */
export function heldBy(definition: Designed, variant: unknown, list: string): { min: number; max: number } | null {
  const field = Object.prototype.hasOwnProperty.call(definition.fields, list) ? definition.fields[list] : undefined;
  if (field?.kind !== "list") return null;
  const holds = variantOf(definition, variant)?.holds;
  const own = holds !== undefined && Object.prototype.hasOwnProperty.call(holds, list) ? holds[list] : undefined;
  return { min: own?.min ?? field.min, max: own?.max ?? field.max };
}

/** The lists of a content that a design has no room for, or too few entries of, with how many it takes and how many there are. */
export function unheld(definition: Designed, variant: unknown, content: unknown): { list: string; min: number; max: number; all: number; shown: number }[] {
  const has = typeof content === "object" && content !== null ? (content as Readonly<Record<string, unknown>>) : {};
  return Object.keys(variantOf(definition, variant)?.holds ?? {}).flatMap((list) => {
    const held = heldBy(definition, variant, list);
    if (held === null || !Array.isArray(has[list])) return [];
    const { all, shown } = countIn(has[list]);
    return all > held.max || shown < held.min ? [{ list, ...held, all, shown }] : [];
  });
}

export type HeldDesign = { name: string; min: number; max: number };

/** A section's other designs that have room for the rest of its content, with how many of this list each takes. Empty when no design says. */
export function designsBeside(definition: Designed, variant: unknown, content: unknown, list: string): HeldDesign[] {
  if (!definition.variants.some((entry) => entry.holds?.[list] !== undefined)) return [];
  const now = variantOf(definition, variant)?.name;
  return definition.variants
    .filter((entry) => entry.name !== now && unheld(definition, entry.name, content).every((wrong) => wrong.list === list))
    .map((entry) => ({ name: entry.name, ...(heldBy(definition, entry.name, list) ?? { min: 0, max: 0 }) }));
}

/** The section's example as one design shows it: a list is cut to what the design holds. */
export function exampleFor<T>(definition: Designed & { readonly example: T }, variant: unknown): T {
  const over = unheld(definition, variant, definition.example).filter((entry) => entry.all > entry.max);
  if (over.length === 0) return definition.example;
  return { ...definition.example, ...Object.fromEntries(over.map(({ list, max }) => [list, (definition.example as Record<string, unknown[]>)[list].slice(0, max)])) };
}

type WithRow<F extends Fields, B> = B extends "row" ? F & { readonly buttons: ButtonsField } : F;

export type BlockDefinition<F extends Fields = Fields> = {
  type: string;
  title: string;
  description: string;
  source: "library" | "site";
  fields: F;
  variants: readonly Variant[];
  placement: Placement;
  motion: Motion;
  fixedAnchor?: string;
  /** A row of up to two buttons under the section's words, or why it has none (see `ButtonsChoice`). */
  buttons?: ButtonsChoice;
  /**
   * Set (a plain reason in owner words, such as "It needs a form made first.") on a block the owner cannot add from the
   * section picker in Edit mode because it needs a setting or another thing made first. Unset means it is offered.
   */
  notInPicker?: string;
  /** Why the block needs client JavaScript; required when its folder holds a "use client" file. */
  interactive?: string;
  /** The collection a list block reads its items from; the renderer resolves them. */
  collection?: CollectionKind;
  /** A list block that shows its own empty text, so it stays on the page (and in the picker) with no items. */
  showsWhenEmpty?: true;
  /** A block with a heading, title or headline that names no `<section>` of its own (no `labelId` in its component), so its words never count as a region's name. */
  noRegion?: true;
  /**
   * For a site's own section: which of the owner's jobs it answers (`Need` in src/edit-mode/jobs.ts), such as `["faq"]` for a list of
   * questions, so Quick changes and New offer that job and bring the owner here. `"hours"` says it draws the business's opening hours, its
   * days off and its hours note. The library's sections are listed in src/edit-mode/capabilities.ts.
   */
  serves?: readonly ServedNeed[];
  /** The name of the date field that holds the section's last day: the day after it, the build leaves the section out of the page (ends.ts), and the timer brings the page up to date (src/timed/moments.ts). */
  endsOn?: string;
  example: ContentOf<F>;
};

/** A definition of any block, as the registry and the check see it. */
export type AnyBlockDefinition = Omit<BlockDefinition, "example"> & { example: unknown };

/** What `defineBlock` takes: the definition as written, with the row's buttons already allowed in the example. */
type BlockInput<F extends Fields, B extends ButtonsChoice | undefined> = Omit<BlockDefinition<F>, "buttons" | "example"> & {
  buttons?: B;
  example: ContentOf<WithRow<F, B>>;
};

/**
 * Declares a block. The `const` parameters keep the field schema exact so `ContentOf` can read it. A section that says
 * `buttons: "row"` gets the `buttons` field here; one that already has a field of that name keeps it (the registry check
 * then refuses it).
 */
export function defineBlock<const F extends Fields, const B extends ButtonsChoice | undefined = undefined>(definition: BlockInput<F, B>): BlockDefinition<WithRow<F, B>> {
  const fields = definition.buttons === "row" && !("buttons" in definition.fields) ? { ...definition.fields, buttons: buttonsField(definition.fields) } : definition.fields;
  return { ...definition, fields } as unknown as BlockDefinition<WithRow<F, B>>;
}

export type BlockInstance = {
  type: string;
  variant?: string;
  anchor?: string;
  /** `true` keeps the section in the file but out of the built page (Edit mode build 10, L3). */
  hidden?: true;
  content: Record<string, unknown>;
};

export type PageMenu = { label: string; order: number; places: readonly MenuPlace[] };

export type PageData = {
  path: string;
  title: string;
  description: string;
  status: "live" | "archived";
  menu?: PageMenu;
  blocks: BlockInstance[];
};

/**
 * A page address: `/`, one segment (`/about`) or two (`/services/residential`). A segment is lowercase letters and digits
 * with single hyphens. Never deeper: a catalog piece or a post lives one level under its own page, so it is never three deep.
 */
export const PAGE_PATH_RE = /^(?:\/|\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)?)$/;

/** A page file in the repo: `src/content/pages/<name>.json`, where a two-level page is `<a>--<b>.json`. Capture group 1 is the name. The one copy the change scope and the editor share. */
export const PAGE_FILE_RE = /^src\/content\/pages\/([a-z0-9]+(?:-[a-z0-9]+)*(?:--[a-z0-9]+(?:-[a-z0-9]+)*)?)\.json$/;

/**
 * First segments whose addresses belong to code or to served files, so no two-level page may start with one (`/blog` and
 * the catalog page are checked in validate). `files`, `images` and `brand` are folders of `public/` with their own headers
 * in `public/_headers` (`/files/*` always downloads), which a page under them would get.
 */
export const RESERVED_FIRST_SEGMENTS: readonly string[] = ["blocks", "api", "_next", "mcp", "owner", "oauth", "booking", "gift-cards", "files", "images", "brand"];

/**
 * The path a page file holds: `home.json` is `/`, `about.json` is `/about`, `services--residential.json` is
 * `/services/residential` (a `/` in the path is `--` in the name; a segment never holds `--`, so this is exact both ways).
 * A name that is not a page file gives a path that fails PAGE_PATH_RE.
 */
export function pathForFile(file: string): string {
  const name = file.replace(/^.*\//, "").replace(/\.json$/, "");
  return name === "home" ? "/" : `/${name.split("--").join("/")}`;
}

/** The file name for a path: `/` is `home.json`, `/about` is `about.json`, `/services/residential` is `services--residential.json`. */
export function fileForPath(path: string): string {
  return path === "/" ? "home.json" : `${path.slice(1).split("/").join("--")}.json`;
}

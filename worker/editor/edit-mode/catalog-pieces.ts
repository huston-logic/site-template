// Catalog pieces in Edit mode (docs/superpowers/specs/2026-12-20-catalog-editing-design.md, P1, P2, Q7): the plain checks of the
// fields that are not words (photos, filter values, availability, price) and the file a new piece starts as. Pure: no I/O. The
// build's own validator judges everything again; these checks say what is wrong in the owner's words before it does.
import { IMAGE_FOCUS } from "../../../src/blocks/schema.ts";
import { MAX_ITEM_FILTER_VALUES, MAX_ITEM_OPTIONS, MAX_PHOTOS, NAME_MAX, DESCRIPTION_MAX, ORDER_MAX, PRICE_MAX, type CatalogSettings, type PricingTable } from "../../../src/catalog/schema.ts";
import { shownPrice } from "../../../src/catalog/shown-price.ts";
import { validateCatalogSettings, validatePricing } from "../../../src/catalog/validate.ts";
import { ALT_MAX } from "../../../src/edit-mode/fields.ts";
import { slugFrom } from "../../../src/edit-mode/item-forms.ts";
import { isObject } from "../json.ts";

export type Checked<T> = { ok: true; value: T } | { ok: false; problem: string };
type Photo = { src: string; alt: string; focus?: string };

const UPLOAD_SRC_RE = /^upload:[a-z0-9]{8}$/;

/** The catalog's filters and item word as the site holds them, or null when the file is missing or fails its own check. */
export function catalogSettingsOf(value: unknown): CatalogSettings | null {
  return validateCatalogSettings(value).length === 0 ? (value as CatalogSettings) : null;
}

/** The pricing table, or null when the file is missing or fails its own check. */
export function pricingOf(value: unknown): PricingTable | null {
  return validatePricing(value).length === 0 ? (value as PricingTable) : null;
}

/** A piece's photos (1 to 6): each keeps a photo the site has or uses one from the owner's uploads (`upload:<id>`), with a description. */
export function checkPhotos(value: unknown, known: ReadonlySet<string>, current: unknown): Checked<Photo[]> {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_PHOTOS) return { ok: false, problem: `A piece needs 1 to ${MAX_PHOTOS} photos.` };
  const was = Array.isArray(current) ? current.filter(isObject) : [];
  const out: Photo[] = [];
  const seen = new Set<string>();
  for (const entry of value) {
    if (!isObject(entry) || Object.keys(entry).some((key) => key !== "src" && key !== "alt" && key !== "focus")) return { ok: false, problem: "Each photo needs the photo and a few words saying what it shows." };
    const { src, alt, focus } = entry;
    if (typeof src !== "string" || !(UPLOAD_SRC_RE.test(src) || known.has(src))) return { ok: false, problem: "A photo has to be one already on your site or one you uploaded." };
    if (seen.has(src)) return { ok: false, problem: "The same photo is in the list twice." };
    seen.add(src);
    const words = typeof alt === "string" ? alt.trim() : "";
    if (words === "") return { ok: false, problem: "Each photo needs a few words saying what it shows." };
    if (words.length > ALT_MAX) return { ok: false, problem: `A photo's description can be at most ${ALT_MAX} characters.` };
    if (focus !== undefined && !IMAGE_FOCUS.includes(focus as (typeof IMAGE_FOCUS)[number])) return { ok: false, problem: `Choose which part of the photo to keep from: ${IMAGE_FOCUS.join(", ")}.` };
    // A centered focus on a photo that had none reads as no focus, so a save with no real change drops out.
    const before = was.find((photo) => photo.src === src);
    const keepFocus = typeof focus === "string" && (focus !== "center" || (before !== undefined && before.focus !== undefined));
    out.push({ src, alt: words, ...(keepFocus ? { focus } : {}) });
  }
  return { ok: true, value: out };
}

/** A piece's filter values: filter id to 1 to 6 value ids the catalog offers. A filter with no values is left out; none at all is allowed. */
export function checkFilters(value: unknown, settings: CatalogSettings | null): Checked<Record<string, string[]>> {
  if (!isObject(value)) return { ok: false, problem: "Filters take a list of values for each filter." };
  if (settings === null) return { ok: false, problem: "This site has no filters to choose from." };
  const out: Record<string, string[]> = {};
  for (const [id, chosen] of Object.entries(value)) {
    const filter = settings.filters.find((entry) => entry.id === id);
    if (!filter) return { ok: false, problem: `This site has no filter called "${id}".` };
    if (!Array.isArray(chosen) || chosen.some((one) => typeof one !== "string")) return { ok: false, problem: `${filter.name} takes a list of its values.` };
    const unique = [...new Set(chosen as string[])];
    const unknown = unique.find((one) => !filter.values.some((entry) => entry.id === one));
    if (unknown !== undefined) return { ok: false, problem: `"${unknown}" isn't one of the ${filter.name} values.` };
    if (unique.length > MAX_ITEM_FILTER_VALUES) return { ok: false, problem: `A piece can have at most ${MAX_ITEM_FILTER_VALUES} ${filter.name} values.` };
    if (unique.length > 0) out[id] = unique;
  }
  return { ok: true, value: out };
}

/** Availability: `false` marks the piece not available, `null` makes it available again. */
export function checkAvailable(value: unknown): Checked<false | null> {
  return value === false || value === null ? { ok: true, value } : { ok: false, problem: "A piece is either available or marked not available right now." };
}

const PRICE_WORDS = 'A price takes a low and a high amount in whole numbers (the low not above the high), or "Price on request".';

/** A base price: a range of whole amounts, or "ask" for "Price on request". */
export function checkPrice(value: unknown): Checked<{ low: number; high: number } | "ask"> {
  if (value === "ask") return { ok: true, value };
  if (!isObject(value) || Object.keys(value).length !== 2) return { ok: false, problem: PRICE_WORDS };
  const { low, high } = value;
  const whole = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= PRICE_MAX;
  return whole(low) && whole(high) && low <= high ? { ok: true, value: { low, high } } : { ok: false, problem: PRICE_WORDS };
}

/** The option groups of a pricing table, in its order (whatever the table holds, so a draft's own change to the groups counts). */
export function groupIdsOf(pricing: unknown): string[] {
  const groups = isObject(pricing) && Array.isArray(pricing.groups) ? pricing.groups : [];
  return groups.flatMap((group) => (isObject(group) && typeof group.id === "string" ? [group.id] : []));
}

/** A piece's option groups: 0 to 4 ids of groups in the pricing table, no repeats, kept in the table's order. The site's own check is the last word on what the amounts need. */
export function checkOptions(value: unknown, groupIds: readonly string[]): Checked<string[]> {
  if (!Array.isArray(value) || value.some((entry) => typeof entry !== "string")) return { ok: false, problem: "Options take a list of option groups from your prices." };
  const ids = value as string[];
  if (ids.length > MAX_ITEM_OPTIONS) return { ok: false, problem: `A piece can have at most ${MAX_ITEM_OPTIONS} option groups.` };
  if (new Set(ids).size !== ids.length) return { ok: false, problem: "The same option group is in the list twice." };
  const unknown = ids.find((id) => !groupIds.includes(id));
  if (unknown !== undefined) return { ok: false, problem: `${unknown.replace(/-/g, " ")} isn't an option group in your prices.` };
  return { ok: true, value: groupIds.filter((id) => ids.includes(id)) };
}

export interface NewPieceInput {
  name: unknown;
  description: unknown;
  photo: unknown;
  price: unknown;
  filters?: unknown;
  /** Option group ids; left out, the new piece starts with the groups most live pieces use. */
  options?: unknown;
}

export interface NewPieceContext {
  settings: CatalogSettings | null;
  /** Image paths the site holds (`/images/...`). */
  images: ReadonlySet<string>;
  /** The slugs the catalog and the draft already use. */
  taken: ReadonlySet<string>;
  /** The highest `order` among those pieces. */
  top: number;
  /** The pricing table's option groups, in order, and the ones a new piece starts with. */
  groups?: readonly string[];
  defaultOptions?: readonly string[];
}

/** The piece a filled form makes, as `add_item` takes it (a draft). The collection's own limits are the form's. */
export function newPieceFor(input: NewPieceInput, ctx: NewPieceContext): { ok: true; slug: string; item: Record<string, unknown> } | { ok: false; problems: string[] } {
  const problems: string[] = [];
  const name = typeof input.name === "string" ? input.name.replace(/[\r\n\u2028\u2029]+/g, " ").trim() : "";
  if (name === "" || name.length > NAME_MAX) problems.push(`Give the piece a name of 1 to ${NAME_MAX} characters.`);
  const description = typeof input.description === "string" ? input.description.trim() : "";
  if (description === "" || description.length > DESCRIPTION_MAX) problems.push(`Describe the piece in 1 to ${DESCRIPTION_MAX} characters.`);
  const photos = checkPhotos([input.photo], ctx.images, undefined);
  if (!photos.ok) problems.push(photos.problem);
  const price = checkPrice(input.price);
  if (!price.ok) problems.push(price.problem);
  const filters = input.filters === undefined ? ({ ok: true, value: {} } as const) : checkFilters(input.filters, ctx.settings);
  if (!filters.ok) problems.push(filters.problem);
  const options = input.options === undefined ? ({ ok: true, value: [...(ctx.defaultOptions ?? [])] } as const) : checkOptions(input.options, ctx.groups ?? []);
  if (!options.ok) problems.push(options.problem);
  if (problems.length > 0 || !photos.ok || !price.ok || !filters.ok || !options.ok) return { ok: false, problems };
  const slug = slugFrom(name, "catalog", ctx.taken);
  const item = {
    status: "draft",
    name,
    photos: photos.value,
    description,
    ...(Object.keys(filters.value).length > 0 ? { filters: filters.value } : {}),
    price: price.value,
    ...(options.value.length > 0 ? { options: options.value } : {}),
    order: Math.min(ctx.top + 1, ORDER_MAX),
  };
  return { ok: true, slug, item };
}

/** The words a visitor sees as the piece's price (a card's), or "" when the piece or the table is not readable. */
export function visitorPrice(item: unknown, pricing: PricingTable | null, slug: string): string {
  if (pricing === null || !isObject(item)) return "";
  const price = checkPrice(item.price);
  if (!price.ok) return "";
  const options = Array.isArray(item.options) ? item.options.filter((entry): entry is string => typeof entry === "string") : [];
  return shownPrice({ price: price.value, options, perPerson: item.perPerson === true }, pricing, slug);
}

/**
 * Whether the site's own price check accepts an amount with cents (the cents probe, spec Q5): a copy of the table with one amount of 0.5 must pass
 * as well as the table itself. Whole units (1) for the template, whole cents (0.01) for a site whose check allows them.
 */
export function amountStep(pricing: unknown, validate: (data: unknown) => string[] = validatePricing): 1 | 0.01 {
  if (!isObject(pricing)) return 1;
  const probe = { ...pricing, amounts: { ...(isObject(pricing.amounts) ? pricing.amounts : {}), probe: { probe: { probe: 0.5 } } } };
  return validate(probe).length <= validate(pricing).length ? 0.01 : 1;
}

/** The parts of the pricing table the Prices screen changes, each whole: a light shape check in the owner's words (the site's own check is the real gate). */
export function checkPricingPart(pointer: string, value: unknown): Checked<unknown> {
  const mapOfMaps = (): boolean => isObject(value) && Object.values(value).every(isObject);
  switch (pointer) {
    case "/groups":
      return Array.isArray(value) && value.every(isObject) ? { ok: true, value } : { ok: false, problem: "The options must be a list of option groups." };
    case "/exact":
    case "/amounts":
      return mapOfMaps() ? { ok: true, value } : { ok: false, problem: `The ${pointer === "/exact" ? "exact prices" : "amounts"} must be listed piece by piece.` };
    case "/perPerson":
      return value === null || isObject(value) ? { ok: true, value } : { ok: false, problem: "The per-person fee takes a label, an amount and the fewest and most people, or nothing." };
    case "/rounding":
    case "/spread":
      return typeof value === "number" ? { ok: true, value } : { ok: false, problem: `The ${pointer === "/rounding" ? "rounding" : "spread"} must be a number.` };
    case "/note":
      return typeof value === "string" ? { ok: true, value: value.trim() } : { ok: false, problem: "The estimate note must be words." };
    default:
      return { ok: false, problem: "That part of the prices can't be changed here. Ask your AI app instead." };
  }
}

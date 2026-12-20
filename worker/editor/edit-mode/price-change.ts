// A bulk price ask (docs/superpowers/specs/2026-12-20-catalog-editing-design.md, B1 to B3, Q1, Q5): "raise 14K gold by 5%" or "raise every base price by 5%". Pure: it checks the
// AI's `price_change` against the pricing table and the catalog's filters, scales with the same rules as the chat tool `scale_price` (src/catalog/scale.ts), and gives the edits a
// price save takes plus the owner's words for them. Nothing here reads or writes a file.
import { scaleBase, scaleChoice } from "../../../src/catalog/scale.ts";
import type { BasePrice } from "../../../src/catalog/scale.ts";
import type { CatalogSettings, PricingTable } from "../../../src/catalog/schema.ts";
import { validatePricing } from "../../../src/catalog/validate.ts";
import { PRICING_KEY } from "../../../src/edit-mode/doc-keys.ts";
import { isObject } from "../json.ts";
import { deepEqual } from "../operations.ts";
import { amountStep, checkPrice } from "./catalog-pieces.ts";

export const PRICE_PERCENT_MIN = -50;
export const PRICE_PERCENT_MAX = 100;
/** A base price change that would touch more pieces than this goes to Huston Logic: one publish holds at most this many files (K1, Q1). */
export const BASE_PIECES_MAX = 10;

export type PriceChange = { target: "choice"; group: string; choice: string; percent: number } | { target: "base"; percent: number; filter?: string; value?: string };

export interface ChangeEdit {
  page: string;
  pointer: string;
  value: unknown;
}

/** The pieces a base change may touch: what the draft holds now (hidden ones left out by the caller). */
export interface PricePiece {
  slug: string;
  name: string;
  price: unknown;
  filters: unknown;
}

export interface PriceChangePlan {
  edits: ChangeEdit[];
  /** The owner's words for what changes, one line. */
  line: string;
  /** The history step's label. */
  label: string;
  /** The pieces whose own base price changes (empty for a choice change). */
  touched: { slug: string; name: string }[];
}

const text = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);
const absent = (value: unknown): boolean => value === undefined || value === null;

/** The AI's `price_change` as a shape: exactly one of the two targets, ids as strings, a percent from -50 to 100 with at most 2 decimals that is not 0. Null for anything else. */
export function parsePriceChange(input: unknown): PriceChange | null {
  if (!isObject(input)) return null;
  const { target, percent, group, choice, filter, value } = input;
  if (Object.keys(input).some((key) => !["target", "percent", "group", "choice", "filter", "value"].includes(key))) return null;
  if (typeof percent !== "number" || !Number.isFinite(percent) || percent === 0 || percent < PRICE_PERCENT_MIN || percent > PRICE_PERCENT_MAX || Math.round(percent * 100) / 100 !== percent) return null;
  if (target === "choice") {
    const g = text(group);
    const c = text(choice);
    return g === null || c === null || !absent(filter) || !absent(value) ? null : { target, group: g, choice: c, percent };
  }
  if (target === "base") {
    if (!absent(group) || !absent(choice)) return null;
    const f = absent(filter) ? null : text(filter);
    const v = absent(value) ? null : text(value);
    if ((absent(filter) ? false : f === null) || (absent(value) ? false : v === null) || (f === null) !== (v === null)) return null;
    return { target, percent, ...(f !== null && v !== null ? { filter: f, value: v } : {}) };
  }
  return null;
}

const percentWords = (percent: number): string => `${percent > 0 ? "up" : "down"} ${Math.abs(percent)}%`;

export interface PlanContext {
  /** The pricing table with the draft applied, as the file holds it (keys the site adds itself are kept). */
  pricing: unknown;
  settings: CatalogSettings | null;
  pieces: readonly PricePiece[];
  /** The site's own pricing check, for the cents probe (the template's by default). */
  validate?: (data: unknown) => string[];
}

type Planned = { ok: true; plan: PriceChangePlan } | { ok: false; problem: string };

/** The edits and words for a price change, or why it can't be made (an unknown id, a change that moves nothing, a limit). Never throws. */
export function planPriceChange(change: PriceChange, ctx: PlanContext): Planned {
  const validate = ctx.validate ?? validatePricing;
  if (!isObject(ctx.pricing) || validate(ctx.pricing).length > 0 || ctx.settings === null) return { ok: false, problem: "This site has no usable prices to change." };
  const table = ctx.pricing as unknown as PricingTable;
  if (change.target === "choice") {
    const step = amountStep(ctx.pricing, validate);
    const group = table.groups.find((entry) => entry.id === change.group);
    const choice = group?.choices.find((entry) => entry.id === change.choice);
    if (!group || !choice) return { ok: false, problem: `There is no choice ${change.choice} in ${change.group}.` };
    const scaled = scaleChoice(table, change.group, change.choice, change.percent, step);
    if (!scaled.ok) return { ok: false, problem: scaled.problem };
    const was = ctx.pricing as Record<string, unknown>;
    const now = scaled.table as unknown as Record<string, unknown>;
    const edits: ChangeEdit[] = [];
    for (const key of ["groups", "exact", "amounts"]) if (key in now && !deepEqual(was[key], now[key])) edits.push({ page: PRICING_KEY, pointer: `/${key}`, value: now[key] });
    const effect = "add" in choice ? "added amounts and exact prices" : "multiplier, added amounts and exact prices";
    return { ok: true, plan: { edits, line: `${choice.label}: ${percentWords(change.percent)}, on its ${effect}`, label: `${choice.label} prices ${percentWords(change.percent)}`, touched: [] } };
  }
  const word = ctx.settings.itemWord;
  let limit: { name: string; value: string } | null = null;
  if (change.filter !== undefined && change.value !== undefined) {
    const filter = ctx.settings.filters.find((entry) => entry.id === change.filter);
    const value = filter?.values.find((entry) => entry.id === change.value);
    if (!filter || !value) return { ok: false, problem: `There is no filter value ${change.filter}: ${change.value}.` };
    limit = { name: filter.name, value: value.label };
  }
  const matching = ctx.pieces.filter((piece) => {
    if (change.filter === undefined || change.value === undefined) return true;
    const held = isObject(piece.filters) ? piece.filters[change.filter] : undefined;
    return Array.isArray(held) && held.includes(change.value);
  });
  const items = matching.flatMap((piece) => {
    const price = checkPrice(piece.price);
    return price.ok ? [{ slug: piece.slug, price: price.value as BasePrice }] : [];
  });
  const scaled = scaleBase(items, change.percent);
  const names = new Map(ctx.pieces.map((piece) => [piece.slug, piece.name]));
  const edits: ChangeEdit[] = [];
  const touched: { slug: string; name: string }[] = [];
  scaled.forEach((entry, at) => {
    if (deepEqual(entry.price, items[at]?.price)) return;
    edits.push({ page: `item:catalog/${entry.slug}`, pointer: "/price", value: entry.price });
    touched.push({ slug: entry.slug, name: names.get(entry.slug) ?? entry.slug });
  });
  if (edits.length === 0) return { ok: false, problem: `${change.percent} percent changes no base price.` };
  const where = limit ? ` (${limit.name}: ${limit.value})` : "";
  return { ok: true, plan: { edits, line: `Every ${word.singular}'s base price${where}: ${percentWords(change.percent)}`, label: `${word.singular} base prices${where} ${percentWords(change.percent)}`, touched } };
}

/** What the AI is given of the catalog: the ids it may use in `price_change`, with their words. Compact; never prices. */
export interface AskCatalog {
  itemWord: { singular: string; plural: string };
  groups: { id: string; name: string; choices: { id: string; label: string }[] }[];
  filters: { id: string; name: string; values: { id: string; label: string }[] }[];
}

/** "designs' own prices" and "piece's own prices"-style possessive of a plural word. */
export const possessive = (word: string): string => (word.endsWith("s") ? `${word}'` : `${word}'s`);

/** The lines the say-back adds under the AI's own (B2). `touched` is how many pieces change price. */
export function sayBackLines(line: string, total: number, itemWord: { singular: string; plural: string }, warnAt: number): string[] {
  return [
    line,
    total === 0 ? `No ${itemWord.singular}'s price changes.` : `This changes the price of ${total} ${total === 1 ? itemWord.singular : itemWord.plural}.`,
    ...(total >= warnAt ? ["That's a lot of prices. Look at the preview before you publish."] : []),
  ];
}

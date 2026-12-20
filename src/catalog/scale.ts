// Raising or lowering prices by a percent: the one set of rules the chat tool `scale_price` and the Edit-mode bulk change share. Import-free apart from
// siblings, so the Worker, the try-it build and the tests load it. Nothing here reads a file; it takes a table and gives back a new one.
import { ADD_MAX, ADD_MIN, MULTIPLY_DECIMALS, MULTIPLY_MAX, MULTIPLY_MIN, PRICE_MAX } from "./schema.ts";
import type { PricingTable } from "./schema.ts";

/** How fine an amount may be: whole units, or whole cents on a site whose own check accepts them. */
export type AmountStep = 1 | 0.01;

export type ScaledTable = { ok: true; table: PricingTable } | { ok: false; problem: string };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** `value` times the factor, rounded to the step (floating point noise removed). */
function stepped(value: number, factor: number, step: AmountStep): number {
  return step === 1 ? Math.round(value * factor) : Math.round(value * factor * 100) / 100;
}

/**
 * The table with one choice raised or lowered by `percent`: its `add` to a whole unit (or its `multiply` to 4 decimals), every exact price for it to
 * a whole unit and every added amount for it to `step`. Refuses, in words, what would leave a limit or change nothing. The input is never changed;
 * keys the table carries that this module does not know are kept.
 */
export function scaleChoice(pricing: PricingTable, group: string, choice: string, percent: number, step: AmountStep = 1): ScaledTable {
  const table = structuredClone(pricing) as unknown as Record<string, unknown>;
  const groups = Array.isArray(table.groups) ? table.groups.filter(isRecord) : [];
  const known = (list: unknown[]): string => list.filter(isRecord).map((entry) => String(entry.id)).join(", ") || "none";
  const found = groups.find((candidate) => candidate.id === group);
  if (!found) return { ok: false, problem: `there is no option group ${JSON.stringify(group)} in the pricing table; the groups are: ${known(groups)}.` };
  const choices = Array.isArray(found.choices) ? found.choices.filter(isRecord) : [];
  const picked = choices.find((candidate) => candidate.id === choice);
  if (!picked) return { ok: false, problem: `there is no choice ${JSON.stringify(choice)} in the group ${String(found.id)}; its choices are: ${known(choices)}.` };
  const factor = 1 + percent / 100;
  const id = String(picked.id);
  let changed = false;
  if (typeof picked.add === "number") {
    const next = Math.round(picked.add * factor);
    if (next < ADD_MIN || next > ADD_MAX) return { ok: false, problem: `${percent} percent would make the add for ${id} ${next}, and an add must be a whole number from ${ADD_MIN} to ${ADD_MAX}.` };
    changed = next !== picked.add;
    picked.add = next;
  } else if (typeof picked.multiply === "number") {
    const next = Math.round(picked.multiply * factor * 10 ** MULTIPLY_DECIMALS) / 10 ** MULTIPLY_DECIMALS;
    if (next < MULTIPLY_MIN || next > MULTIPLY_MAX) return { ok: false, problem: `${percent} percent would make the multiplier for ${id} ${next}, and a multiplier must be from ${MULTIPLY_MIN} to ${MULTIPLY_MAX}.` };
    changed = next !== picked.multiply;
    picked.multiply = next;
  } else return { ok: false, problem: `the choice ${id} has no price effect to scale.` };
  for (const [key, what] of [["exact", "exact price"], ["amounts", "added amount"]] as const) {
    const prices = table[key];
    if (!isRecord(prices)) continue;
    for (const [slug, groupsOf] of Object.entries(prices)) {
      const amounts = isRecord(groupsOf) ? groupsOf[String(found.id)] : undefined;
      if (!isRecord(amounts) || typeof amounts[id] !== "number") continue;
      const next = stepped(amounts[id], factor, key === "exact" ? 1 : step);
      if (next < 0 || next > PRICE_MAX) return { ok: false, problem: `${percent} percent would make the ${what} for ${slug} with ${id} ${next}, and ${key === "exact" ? "an exact price" : "an added amount"} must be from 0 to ${PRICE_MAX}.` };
      changed = changed || next !== amounts[id];
      amounts[id] = next;
    }
  }
  if (!changed) return { ok: false, problem: `${percent} percent changes nothing for ${id}: its price effect, exact prices and added amounts come out the same.` };
  return { ok: true, table: table as unknown as PricingTable };
}

export type BasePrice = { low: number; high: number } | "ask";

/** Each piece's base price raised or lowered by `percent` (whole units unless `step` says cents), kept from 0 to the limit and with the low not above the high; "ask" is left as it is. Same order in, same order out. */
export function scaleBase<T extends { slug: string; price: BasePrice }>(items: readonly T[], percent: number, step: AmountStep = 1): { slug: string; price: BasePrice }[] {
  const factor = 1 + percent / 100;
  const one = (value: number): number => Math.min(PRICE_MAX, Math.max(0, stepped(value, factor, step)));
  return items.map(({ slug, price }) => {
    if (price === "ask") return { slug, price };
    const low = one(price.low);
    return { slug, price: { low, high: Math.max(low, one(price.high)) } };
  });
}

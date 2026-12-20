// The price a visitor is shown for a piece, in the words a card uses. One module so the card, the Edit-mode sheet and the Worker
// agree. A client site whose cards show another figure (a workshop fee plus materials and tax) changes only this file's body.
import { catalogWords } from "../content/catalog.ts";
import { defaultRange, formatRange } from "./price.ts";
import type { PriceItem, PricingTable } from "./schema.ts";

const rangeWords = { about: catalogWords.about, to: catalogWords.to, onRequest: catalogWords.onRequest } as const;

/** The card's price: the first choices and the smallest party, as "About $2,100", "$1,200 to $1,800" or "Price on request"; `isEstimate` is false only for "Price on request". */
export function shownPriceOf(item: PriceItem, pricing: PricingTable, slug: string): { text: string; isEstimate: boolean } {
  const range = defaultRange(item, pricing, slug);
  return { text: formatRange(range, pricing.currency, rangeWords), isEstimate: range.kind === "range" };
}

/** The words of the price a visitor sees on a card. */
export const shownPrice = (item: PriceItem, pricing: PricingTable, slug: string): string => shownPriceOf(item, pricing, slug).text;

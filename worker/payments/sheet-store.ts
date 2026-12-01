import { postToAppsScript } from "../apps-script.ts";
import { log, type ContactEnv, type Mode } from "../env.ts";
import { safeCell } from "../sheets.ts";
import type { Outcome } from "./types.ts";

/**
 * The PayPal site's records in the client's Google Sheet, through the same Apps Script web app as every other row
 * (docs/apps-script/contact-sheet.gs; PayPal design P2, P5, P9): the "PayPal orders" tab, and the gift cards with their uses. Each
 * call is one script run under the script lock, and every one is safe to send again. Logs hold fixed names only.
 */

export interface SheetTabs {
  orders: string;
  giftCards: string;
  uses: string;
}

/** The tabs of one mode. */
export function sheetTabsFor(config: { sheetTabs: { giftCards: string; giftCardsPreview: string }; paypalTabs: { orders: string; ordersPreview: string; uses: string; usesPreview: string } }, mode: Mode): SheetTabs {
  const { sheetTabs, paypalTabs } = config;
  return mode === "production" ? { orders: paypalTabs.orders, giftCards: sheetTabs.giftCards, uses: paypalTabs.uses } : { orders: paypalTabs.ordersPreview, giftCards: sheetTabs.giftCardsPreview, uses: paypalTabs.usesPreview };
}

/** `open`: the buyer is on PayPal's page. `capturing`: the money is being, or has been, taken. `done`: every step ran. `closed`: never to be charged. */
export type OrderState = "open" | "capturing" | "done" | "closed";

export interface OrderRow {
  reference: string;
  order: string;
  /** Unix seconds. */
  started: number;
  state: OrderState;
  details: string;
  steps: Record<string, string>;
}

/** One use, or give-back, of a gift card. Amounts are minor units. */
export interface CardUse {
  entry: string;
  when: string;
  usedMinor: number;
  backMinor: number;
  details: Record<string, string>;
}

export interface CardRow {
  sold: string;
  faceMinor: number;
  payment: string;
  notes: string;
  until: string;
  /** Used before the site kept the balance, from the owner's own Used or Balance cell. */
  earlierMinor: number;
  uses: CardUse[];
}

export interface SheetStore {
  openOrder(row: { reference: string; order: string; startedIso: string; details: string }): Promise<boolean>;
  /** `null` inside a success means no such row. */
  readOrder(reference: string): Promise<Outcome<OrderRow | null>>;
  /** Moves the state only when it is one of `from`. `was` is the state before; `moved` is false when it was none of them (nothing changed). */
  moveOrder(reference: string, from: OrderState[], to: OrderState): Promise<Outcome<{ moved: boolean; was: OrderState }>>;
  markOrder(order: string, marks: Record<string, string>): Promise<boolean>;
  /** References still `capturing` that started at or after the time. */
  unfinished(sinceIso: string): Promise<Outcome<string[]>>;
  readCard(code: string): Promise<Outcome<CardRow | null>>;
  /** Adds one use or give-back, or returns the one already there under `entry`. Failure codes: `insufficient`, `conflict`, `not_found`. */
  postUse(code: string, use: { entry: string; usedMinor: number; backMinor: number; what: string; details: Record<string, string> }): Promise<Outcome<{ balanceMinor: number }>>;
  noteUse(code: string, entry: string, what: string, details: Record<string, string>): Promise<boolean>;
}

const STATES: readonly string[] = ["open", "capturing", "done", "closed"];
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === "string" ? value : "");
const bad = (code: string): { ok: false; status: number; code: string } => ({ ok: false, status: 200, code });
const money = (minor: number): string => (minor === 0 ? "" : `${Math.trunc(minor / 100)}.${String(minor % 100).padStart(2, "0")}`);
const whole = (value: unknown): number | null => (typeof value === "number" && Number.isSafeInteger(value) ? value : null);

function textMap(json: string): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    const data: unknown = JSON.parse(json);
    if (isRecord(data)) for (const [key, value] of Object.entries(data)) if (typeof value === "string") out[key] = value;
  } catch {
    // A cell somebody edited by hand: no details.
  }
  return out;
}

export function createSheetStore(env: ContactEnv, tabs: SheetTabs, now: () => number = Date.now): SheetStore {
  const send = async (tab: string, body: Record<string, unknown>): Promise<Outcome<Record<string, unknown>>> => {
    const result = await postToAppsScript(env.SHEET_WEBHOOK_URL, env.SHEET_WEBHOOK_SECRET, { tab, ...body });
    if (!result.ok) log("sheet_store_failed", { status: result.status, ...(result.code ? { code: result.code } : {}) });
    return result;
  };

  return {
    async openOrder(row) {
      return (await send(tabs.orders, { order: { do: "open", ref: row.reference, id: row.order, started: row.startedIso, details: row.details } })).ok;
    },

    async readOrder(reference) {
      const result = await send(tabs.orders, { order: { do: "read", ref: reference } });
      if (!result.ok) return result;
      const row = result.value["row"];
      if (row === null) return { ok: true, value: null };
      if (!isRecord(row) || !STATES.includes(text(row["state"])) || text(row["id"]) === "") return bad("bad_row");
      const started = Date.parse(text(row["started"]));
      if (!Number.isFinite(started)) return bad("bad_row");
      return { ok: true, value: { reference, order: text(row["id"]), started: Math.floor(started / 1000), state: text(row["state"]) as OrderState, details: text(row["details"]), steps: textMap(text(row["steps"])) } };
    },

    async moveOrder(reference, from, to) {
      const result = await send(tabs.orders, { order: { do: "move", ref: reference, from, to } });
      if (!result.ok) return result;
      const was = text(result.value["was"]);
      if (!STATES.includes(was)) return bad("bad_row");
      return { ok: true, value: { moved: result.value["moved"] === true, was: was as OrderState } };
    },

    async markOrder(order, marks) {
      return (await send(tabs.orders, { order: { do: "mark", id: order, marks } })).ok;
    },

    async unfinished(sinceIso) {
      const result = await send(tabs.orders, { order: { do: "unfinished", since: sinceIso } });
      if (!result.ok) return result;
      const refs = result.value["refs"];
      return Array.isArray(refs) ? { ok: true, value: refs.filter((ref): ref is string => typeof ref === "string") } : bad("bad_list");
    },

    async readCard(code) {
      const result = await send(tabs.giftCards, { gift: { do: "read", uses: tabs.uses, code } });
      if (!result.ok) return result;
      const card = result.value["card"];
      if (card === null) return { ok: true, value: null };
      if (!isRecord(card)) return bad("bad_card");
      const face = whole(card["face"]);
      const earlier = whole(card["earlier"]);
      if (face === null || face < 0 || earlier === null || !Array.isArray(card["uses"])) return bad("bad_card");
      const uses: CardUse[] = [];
      for (const raw of card["uses"]) {
        const used = isRecord(raw) ? whole(raw["used"]) : null;
        const back = isRecord(raw) ? whole(raw["back"]) : null;
        if (!isRecord(raw) || used === null || back === null || text(raw["entry"]) === "") return bad("bad_card");
        uses.push({ entry: text(raw["entry"]), when: text(raw["when"]), usedMinor: used, backMinor: back, details: textMap(text(raw["details"])) });
      }
      return { ok: true, value: { sold: text(card["sold"]), faceMinor: face, payment: text(card["payment"]), notes: text(card["notes"]), until: text(card["until"]), earlierMinor: earlier, uses } };
    },

    async postUse(code, use) {
      const result = await send(tabs.giftCards, {
        gift: { do: "post", uses: tabs.uses, code, entry: use.entry, when: new Date(now()).toISOString(), used: money(use.usedMinor), back: money(use.backMinor), what: safeCell(use.what), details: JSON.stringify(use.details) },
      });
      if (!result.ok) return result;
      const balance = whole(result.value["balance"]);
      return balance === null ? bad("bad_card") : { ok: true, value: { balanceMinor: balance } };
    },

    async noteUse(code, entry, what, details) {
      return (await send(tabs.giftCards, { gift: { do: "note", uses: tabs.uses, code, entry, what: safeCell(what), details } })).ok;
    },
  };
}

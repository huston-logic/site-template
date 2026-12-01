import { normalizeGiftCode } from "../../src/gift-cards/code.ts";
import type { PaymentCurrency } from "../../src/payments/config.ts";
import { log } from "../env.ts";
import { findAccountForOwner, readBalance, settleTakes, useByHand as spendByHand, type Account, type Balance, type LedgerContext, type SettleHooks } from "../gift-cards/redemption.ts";
import { formatMoney, parseMoney } from "../payments/money.ts";
import type { ValueLedger } from "../payments/types.ts";
import type { ToolResult } from "./types.ts";

/**
 * The owner's two chat tools for gift certificates (gift certificate redemption design, G14): read one, and use some of one by
 * hand. Everything that takes or reads value goes through `worker/gift-cards/redemption.ts`. A tool answer is plain sentences; every
 * refusal says nothing was changed, except "Stripe did not answer clearly" after a use was sent, which says to look the code up
 * first, because the use may or may not stand. Only the last four characters of a code are ever written into an answer, and nothing
 * is logged but fixed event names. Notes the owner types are written to the ledger and never read back into an answer, so text in
 * one cannot steer the AI.
 */

export interface CertificateDeskDeps {
  ledger: ValueLedger;
  /** The Worker name and mode of this site, as the sale wrote them. */
  site: string;
  mode: string;
  currency: PaymentCurrency;
  timeZone: string;
  now: () => number;
  /** Who keeps the balance and who took the payment, as the answers name them. Default: Stripe for both. */
  keeper?: string;
  seller?: string;
  /** What Stripe says of a payment page: used to settle takes that nobody gave back. */
  settleSession(id: string): Promise<"open" | "complete" | "expired" | "unknown">;
  /** Rewrites the Gift cards tab's Used and Balance cells for the code. Best effort: a failure is logged and ignored. */
  copy?: (use: { code: string; usedMinor: number; balanceMinor: number }) => Promise<void>;
}

export interface CertificateDesk {
  look(code: string): Promise<ToolResult>;
  spend(input: { code: string; amount: string; balanceSeen: string; note: string; confirmation: string; /** Which owner, as an id that is not their email (it goes on the ledger entry). */ by?: string }): Promise<ToolResult>;
}

const NOTE_MAX = 100;
const WORDS_MAX = 500;
const NOT_CHANGED = "Nothing was changed.";
const NOT_A_CODE = `That does not look like a gift certificate code. A code is 12 letters and numbers, like K7M2-QX9R-4WTD. ${NOT_CHANGED}`;
const NOT_FOUND = `There is no gift certificate with that code on this site. Check the code and try again. ${NOT_CHANGED}`;
const unreadable = (keeper: string): string => `${keeper} did not answer clearly, so I could not read that certificate. ${NOT_CHANGED} Try again in a minute.`;
const unclear = (keeper: string): string => `${keeper} did not answer clearly; look the code up before trying again. The use may or may not have been recorded.`;

const fail = (text: string, data: Record<string, unknown> = {}): ToolResult => ({ text, data, isError: true });
const ending = (code: string): string => code.slice(-4);

/** One clean line: control characters and runs of spaces become one space. */
const cleanNote = (text: unknown): string => (typeof text === "string" ? text.replace(/[\s\u0000-\u001f\u007f-\u009f]+/g, " ").trim() : "");

/** "2027-11-30" as "November 30, 2027" (a plain calendar day, so no zone shifts it). */
function dayText(day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" }).format(Date.UTC(year ?? 1970, (month ?? 1) - 1, date ?? 1));
}

export function createCertificateDesk(deps: CertificateDeskDeps): CertificateDesk {
  const ctx: LedgerContext = { ledger: deps.ledger, site: deps.site, mode: deps.mode, currency: deps.currency, timeZone: deps.timeZone, now: deps.now };
  const { keeper = "Stripe", seller = "Stripe" } = deps;
  const UNREADABLE = unreadable(keeper);
  const UNCLEAR = unclear(keeper);
  const money = (minor: number): string => formatMoney(minor, deps.currency);
  const hooks: SettleHooks = { session: (id) => deps.settleSession(id), eventsExist: async () => null };

  const problemText = (account: Account, problem: "expired" | "refunded" | null): string => {
    if (problem === "expired") return `It expired on ${dayText(account.expires ?? "1970-01-01")}, so visitors cannot use it at booking.`;
    if (problem === "refunded") return `Its purchase was refunded or disputed in ${seller}, so visitors cannot use it at booking.`;
    return "";
  };

  /** The Sheet's Used and Balance cells for a code, rewritten from what the ledger says now. Never throws. */
  async function copyFigures(code: string, balance: Balance): Promise<void> {
    if (!deps.copy) return;
    try {
      // Value held by an unfinished booking is still on the certificate as far as the Sheet goes, as in the booking's own copy.
      const balanceMinor = balance.availableMinor + balance.heldMinor;
      await deps.copy({ code, usedMinor: Math.max(0, balance.faceMinor - balanceMinor), balanceMinor });
    } catch {
      log("certificate_copy_failed");
    }
  }

  /** The account and its fresh balance after settling, or the plain refusal. */
  async function open(text: string): Promise<{ ok: true; code: string; account: Account; problem: "expired" | "refunded" | null; balance: Balance } | { ok: false; result: ToolResult }> {
    const code = normalizeGiftCode(text);
    if (!code) return { ok: false, result: fail(NOT_A_CODE) };
    const found = await findAccountForOwner(ctx, code);
    if (!found.ok) return { ok: false, result: fail(found.problem === "not_found" ? NOT_FOUND : UNREADABLE) };
    await settleTakes(ctx, found.account.accountId, hooks);
    const balance = await readBalance(ctx, found.account.accountId);
    if (!balance.ok) return { ok: false, result: fail(UNREADABLE) };
    return { ok: true, code, account: found.account, problem: found.problem, balance: balance.value };
  }

  return {
    async look(input) {
      const opened = await open(input);
      if (!opened.ok) return opened.result;
      const { code, account, problem, balance } = opened;
      const lines = [
        `Gift certificate ending ${ending(code)}.`,
        `Sold for ${money(account.faceMinor)}.`,
        `Left to use: ${money(balance.availableMinor)}.`,
        ...(balance.heldMinor > 0 ? [`Held by bookings in progress: ${money(balance.heldMinor)}. It comes back if a booking is not completed.`] : []),
        `Used so far: ${money(balance.spentMinor)}.`,
        account.expires ? `Works until ${dayText(account.expires)}.` : "It has no last day.",
        ...(problem ? [problemText(account, problem), "You can still record a use by hand."] : []),
      ];
      return {
        text: lines.join("\n"),
        data: { ending: ending(code), soldMinor: account.faceMinor, leftMinor: balance.availableMinor, heldMinor: balance.heldMinor, usedMinor: balance.spentMinor, expires: account.expires, problem },
      };
    },

    async spend(input) {
      // Everything the owner typed is checked before Stripe is asked anything.
      const code = normalizeGiftCode(typeof input.code === "string" ? input.code : "");
      if (!code) return fail(NOT_A_CODE);
      const amountText = typeof input.amount === "string" ? input.amount.trim() : "";
      const all = amountText === "all";
      const amountMinor = all ? null : parseMoney(amountText, deps.currency);
      if (!all && (amountMinor === null || amountMinor <= 0)) return fail(`I could not read that amount. Give "all" or an amount such as 249.00. ${NOT_CHANGED}`);
      const seenMinor = parseMoney(typeof input.balanceSeen === "string" ? input.balanceSeen : "", deps.currency);
      if (seenMinor === null) return fail(`I need the balance the owner was shown, such as 498.00. ${NOT_CHANGED}`);
      const note = cleanNote(input.note);
      if (note === "" || note.length > NOTE_MAX) return fail(`The note must be one line of 1 to ${NOTE_MAX} characters saying what the use was for. ${NOT_CHANGED}`);
      const words = typeof input.confirmation === "string" ? input.confirmation.trim() : "";
      if (words.length < 1 || words.length > WORDS_MAX) return fail(`I need the owner's own words saying yes, 1 to ${WORDS_MAX} characters. ${NOT_CHANGED}`);

      const opened = await open(code);
      if (!opened.ok) return opened.result;
      const { account, problem, balance } = opened;
      const left = balance.availableMinor;
      if (left !== seenMinor) return fail(`The balance on that certificate is ${money(left)}, not ${money(seenMinor)} as the owner was shown, so I did not use anything. Look it up again and check with the owner. ${NOT_CHANGED}`, { leftMinor: left });
      const valueMinor = amountMinor ?? left;
      if (valueMinor <= 0) return fail(`Nothing is left on that certificate to use. ${NOT_CHANGED}`, { leftMinor: left });
      if (valueMinor > left) return fail(`Only ${money(left)} is left on that certificate, so I cannot use ${money(valueMinor)}. ${NOT_CHANGED}`, { leftMinor: left });

      const used = await spendByHand(ctx, account, { valueMinor, balanceSeenMinor: seenMinor, note, ...(input.by ? { by: input.by } : {}) });
      if (!used.ok) {
        if (used.reason === "unavailable") return fail(UNCLEAR);
        if (used.reason === "changed") return fail(`The balance changed while I was working, so I did not use anything. Look the code up again. ${NOT_CHANGED}`);
        return fail(`That is more than is left on the certificate now, so I did not use anything. Look the code up again. ${NOT_CHANGED}`);
      }
      await copyFigures(code, { ...balance, availableMinor: used.leftMinor });
      const rest = used.leftMinor > 0 ? `${money(used.leftMinor)} is left on it.` : "Nothing is left on it.";
      const extra = problem ? ` ${problemText(account, problem)} This use was recorded by hand.` : "";
      return {
        text: `Used ${money(valueMinor)} from the gift certificate ending ${ending(code)}. ${rest}${extra}`,
        data: { ending: ending(code), usedNowMinor: valueMinor, leftMinor: used.leftMinor },
      };
    },
  };
}

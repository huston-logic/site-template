// `npm run backfill:certificates -- --mode production|preview (--sheet <gift cards tab as CSV> | --assume-unused) [--write]`
//
// Opens the Stripe ledger account of every gift certificate that was sold BEFORE redemption was switched on (gift certificate
// redemption design, G15). A dry run is the default: it lists what it would open and writes nothing. `--write` opens them.
//
//   read -rs STRIPE_SECRET_KEY && export STRIPE_SECRET_KEY      (paste the key; nothing shows or is kept in the history)
//   npm run backfill:certificates -- --mode production --sheet gift-cards.csv
//
// - The key is read from the environment variable STRIPE_SECRET_KEY only, never from an argument, and is never printed. It must be
//   a live key for `--mode production` and a test key for `--mode preview`. It needs the Customers and Products write permissions
//   the redemption feature adds.
// - It needs `giftCardRedemption: true` in site.config.ts (and payments), or no code would ever be accepted.
// - It lists every payment of this Stripe account (all pages) and keeps the paid gift card sales of THIS site (the Worker name in
//   `domain.workerName`), THIS mode and the site's currency. A sale whose payment was refunded (any amount) or disputed is skipped:
//   the owner settles those by hand.
// - The owner may have honoured some certificates by hand before this, so the starting balance of each comes from a source the
//   owner chooses: `--sheet` (the Gift cards tab saved as CSV: a Balance cell wins; Used without Balance is skipped and listed; a
//   code missing from the sheet is skipped and listed, never assumed unused) or `--assume-unused` (every sale opens at its full
//   amount). A dry run with neither lists the sales and says it needs one. `--write` refuses to run without one.
// - It is safe to run again: a certificate that is already open is left as it is and reported "already open".
// - Output holds the last four characters of each code only.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { normalizeGiftCode } from "../src/gift-cards/code.ts";
import { validUntilIso } from "../worker/gift-cards/emails.ts";
import { findAccountForOwner, openAccount } from "../worker/gift-cards/redemption.ts";
import { parseSale } from "../worker/gift-cards/sale.ts";
import { formatMoney, parseMoney } from "../worker/payments/money.ts";
import { keyMode } from "../worker/payments/provider.ts";
import { call, markPayment } from "../worker/payments/stripe.ts";
import { createStripeLedger } from "../worker/payments/stripe-ledger.ts";
import { parseCsvTable } from "./catalog-csv.mjs";

const USAGE = "Usage: npm run backfill:certificates -- --mode production|preview (--sheet <csv> | --assume-unused) [--write]";
const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const ending = (code) => code.slice(-4);

/** The arguments, or { error }. Nothing here ever reads the key. */
export function parseArgs(argv) {
  const args = { mode: null, sheet: null, assumeUnused: false, write: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--write") args.write = true;
    else if (arg === "--assume-unused") args.assumeUnused = true;
    else if (arg === "--mode" || arg === "--sheet") {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith("-")) return { error: `${arg} needs a value. ${USAGE}` };
      args[arg === "--mode" ? "mode" : "sheet"] = value;
      i += 1;
    } else return { error: `Unknown argument ${arg.startsWith("-") ? arg : "(a value without a flag)"}. ${USAGE}` };
  }
  if (args.mode !== "production" && args.mode !== "preview") return { error: `--mode is required and must be production or preview. ${USAGE}` };
  if (args.sheet !== null && args.assumeUnused) return { error: `Give --sheet or --assume-unused, not both. ${USAGE}` };
  if (args.write && args.sheet === null && !args.assumeUnused) {
    return { error: `--write needs to know what was already used: give --sheet <the Gift cards tab as CSV> (its Balance cells decide) or --assume-unused (every sale opens at its full amount). ${USAGE}` };
  }
  return args;
}

/**
 * The balance column of the Gift cards tab as a Map of normalized code to { balanceText, usedText }, plus what could not be used:
 * `repeated` codes (every one of them is skipped) and `ignored` row numbers (the code cell is not a code). The headers "Code",
 * "Used" and "Balance" are matched ignoring case and spaces; Code and Balance must exist.
 */
export function readSheet(text) {
  const table = parseCsvTable(text);
  const find = (name) => table.headers.findIndex((header) => header.trim().toLowerCase() === name);
  const [code, used, balance] = ["code", "used", "balance"].map((name) => table.headers[find(name)]);
  if (find("code") < 0) throw new Error('the sheet needs a "Code" column');
  if (find("balance") < 0) throw new Error('the sheet needs a "Balance" column (a code with no balance cell is never assumed unused)');
  const rows = new Map();
  const repeated = new Set();
  const ignored = [];
  for (const row of table.rows) {
    const normal = normalizeGiftCode(row.values[code] ?? "");
    if (!normal) {
      ignored.push(row.line);
      continue;
    }
    if (rows.has(normal)) repeated.add(normal);
    rows.set(normal, { balanceText: row.values[balance] ?? "", usedText: used === undefined ? "" : (row.values[used] ?? "") });
  }
  return { rows, repeated, ignored };
}

/** What a sale opens with, or why not. `sheet` is the readSheet result or null for --assume-unused. */
export function startingBalance(sale, sheet, currency) {
  if (sheet === null) return { openingMinor: sale.amountMinor };
  if (sheet.repeated.has(sale.code)) return { skip: "the code appears more than once in the sheet" };
  const row = sheet.rows.get(sale.code);
  if (!row) return { skip: "the code is not in the sheet" };
  if (row.balanceText === "") return row.usedText === "" ? { openingMinor: sale.amountMinor } : { skip: "the sheet has a Used amount but no Balance; fill in Balance" };
  const balance = parseMoney(row.balanceText, currency);
  if (balance === null) return { skip: "the sheet's Balance is not an amount" };
  if (balance > sale.amountMinor) return { skip: "the sheet's Balance is more than the certificate's amount" };
  if (balance === 0) return { skip: "nothing left (the sheet's Balance is zero)", closed: true };
  return { openingMinor: balance };
}

/** Every payment of the account, all pages. Throws on a failed call, so a partial list is never acted on. */
async function listPayments(key) {
  const all = [];
  let after = null;
  for (;;) {
    const query = new URLSearchParams({ limit: "100", "expand[]": "data.latest_charge", ...(after ? { starting_after: after } : {}) });
    const page = await call(key, "GET", `/payment_intents?${query.toString()}`, null);
    if (!page.ok) throw new Error(`Stripe did not give the list of payments (status ${page.status}${page.code ? `, ${page.code}` : ""})`);
    const data = page.value["data"];
    if (!Array.isArray(data)) throw new Error("Stripe's list of payments was not in the form expected");
    all.push(...data.filter(isRecord));
    const last = data.at(-1);
    if (page.value["has_more"] !== true || !isRecord(last) || typeof last["id"] !== "string") return all;
    after = last["id"];
  }
}

const money = (minor, currency) => formatMoney(minor, currency);

/**
 * Runs the backfill. Returns the exit code: 0 done, 1 refused or at least one sale failed, 2 the arguments are wrong.
 * `fetch` is installed as the global one while it runs (the Stripe client uses it); `readFile` reads the sheet.
 */
export async function run({ argv, env, fetch: fetcher, readFile, log, siteConfig, giftCards }) {
  const args = parseArgs(argv);
  if (args.error) {
    log(args.error);
    return 2;
  }
  const payments = siteConfig.payments;
  if (siteConfig.giftCardRedemption !== true || !payments) {
    log("Backfill refused: gift certificate redemption is not on. Set giftCardRedemption: true (with payments and booking) in site.config.ts first; until then no certificate is accepted, so there is nothing to open.");
    return 1;
  }
  const key = env.STRIPE_SECRET_KEY;
  if (typeof key !== "string" || key === "") {
    log("Backfill refused: set STRIPE_SECRET_KEY in the environment (it is never taken as an argument).");
    return 1;
  }
  const wanted = args.mode === "production" ? "live" : "test";
  const actual = keyMode(key);
  if (actual !== wanted) {
    log(`Backfill refused: --mode ${args.mode} needs a ${wanted} key, and STRIPE_SECRET_KEY is ${actual === null ? "not a Stripe restricted or secret key" : `a ${actual} key`}.`);
    return 1;
  }

  let sheet = null;
  if (args.sheet !== null) {
    try {
      sheet = readSheet(readFile(args.sheet));
    } catch (error) {
      log(`Backfill could not read the sheet: ${error instanceof Error ? error.message : "unreadable"}.`);
      return 1;
    }
  }

  const { currency } = payments;
  const site = siteConfig.domain.workerName;
  const timeZone = siteConfig.business?.timeZone ?? "UTC";
  const ctx = { ledger: createStripeLedger(key), site, mode: args.mode, currency, timeZone, now: () => Date.now() };
  const expiryDeps = { settings: { validForMonths: giftCards.validForMonths ?? null }, config: { editor: { timeZone } } };

  const previousFetch = globalThis.fetch;
  if (fetcher && fetcher !== previousFetch) globalThis.fetch = fetcher;
  try {
    let intents;
    try {
      intents = await listPayments(key);
    } catch (error) {
      log(`Backfill stopped: ${error instanceof Error ? error.message : "could not list payments"}. Nothing was changed.`);
      return 1;
    }

    const sales = [];
    let otherCount = 0;
    for (const intent of intents) {
      const metadata = isRecord(intent["metadata"]) ? Object.fromEntries(Object.entries(intent["metadata"]).filter(([, value]) => typeof value === "string")) : {};
      if (metadata["kind"] !== "gift_card") continue;
      const sale = parseSale(metadata);
      if (!sale || sale.site !== site || sale.siteMode !== args.mode || sale.currency !== currency || intent["status"] !== "succeeded" || typeof intent["id"] !== "string") {
        otherCount += 1;
        continue;
      }
      sales.push({ sale, intent, id: intent["id"], metadata });
    }
    sales.sort((a, b) => Number(a.intent["created"]) - Number(b.intent["created"]));

    const codeCount = new Map();
    for (const { sale } of sales) codeCount.set(sale.code, (codeCount.get(sale.code) ?? 0) + 1);

    const counts = { opened: 0, would: 0, already: 0, skipped: 0, failed: 0, openedMinor: 0 };
    log(`Gift certificate backfill (${args.write ? "write" : "dry run"}), ${args.mode}, ${site}`);
    for (const { sale, intent, id, metadata } of sales) {
      const label = `  ...${ending(sale.code)}`;
      const line = (text) => log(`${label}  ${text}`);
      const skip = (reason) => {
        counts.skipped += 1;
        line(`skipped: ${reason}`);
      };
      if (codeCount.get(sale.code) > 1) {
        skip("the same code is on more than one payment; settle both by hand");
        continue;
      }
      if (metadata["hl_account"] === "none") {
        skip("closed by an earlier run (its Balance was zero then)");
        continue;
      }
      if (intent["amount_received"] !== sale.amountMinor || intent["currency"] !== sale.currency) {
        skip("the payment did not take the certificate's amount; settle it by hand");
        continue;
      }
      const charge = intent["latest_charge"];
      if (!isRecord(charge) || typeof charge["amount_refunded"] !== "number") {
        counts.failed += 1;
        line("failed: the payment's charge could not be read");
        continue;
      }
      if (charge["amount_refunded"] > 0 || charge["disputed"] === true) {
        skip("the purchase was refunded or disputed; settle it by hand");
        continue;
      }
      if (args.sheet === null && !args.assumeUnused) {
        counts.skipped += 1;
        line("needs a balance source (--sheet or --assume-unused)");
        continue;
      }
      try {
        const found = await findAccountForOwner(ctx, sale.code);
        if (!found.ok && found.problem === "unavailable") throw new Error("lookup");
        if (found.ok) {
          counts.already += 1;
          line("already open");
          if (args.write && metadata["hl_account"] !== found.account.accountId && !(await markPayment(key, id, { hl_account: found.account.accountId }))) {
            counts.failed += 1;
            line("failed: the payment's mark could not be written (safe to run again)");
          }
          continue;
        }
        const start = startingBalance(sale, sheet, currency);
        if (start.skip) {
          skip(start.skip);
          // Nothing left: closed for good, so a later run with --assume-unused can never open it at full value.
          if (start.closed && args.write && !(await markPayment(key, id, { hl_account: "none" }))) {
            counts.failed += 1;
            line("failed: the payment could not be closed (safe to run again)");
          }
          continue;
        }
        if (!args.write) {
          counts.would += 1;
          counts.openedMinor += start.openingMinor;
          line(`would open with ${money(start.openingMinor, currency)}`);
          continue;
        }
        const issuedMs = Number(intent["created"]) * 1000;
        const paidMs = (typeof charge["created"] === "number" ? charge["created"] : Number(intent["created"])) * 1000;
        const opened = await openAccount(ctx, {
          code: sale.code,
          faceMinor: sale.amountMinor,
          openingMinor: start.openingMinor,
          currency,
          paymentId: id,
          soldIso: new Date(paidMs).toISOString(),
          expires: validUntilIso(expiryDeps, issuedMs),
          ...(metadata["hl_account"] ? { existingAccountId: metadata["hl_account"] } : {}),
        });
        if (!opened.ok) throw new Error("open");
        if (opened.opened) {
          counts.opened += 1;
          counts.openedMinor += start.openingMinor;
          line(`opened with ${money(start.openingMinor, currency)}`);
        } else {
          counts.already += 1;
          line("already open");
        }
        if (metadata["hl_account"] !== opened.accountId && !(await markPayment(key, id, { hl_account: opened.accountId }))) {
          counts.failed += 1;
          line("failed: opened, but the payment's mark could not be written (safe to run again)");
        }
      } catch {
        counts.failed += 1;
        line("failed: Stripe did not answer clearly (safe to run again)");
      }
    }

    if (sheet) {
      const unmatched = [...sheet.rows.keys()].filter((code) => !sales.some((entry) => entry.sale.code === code)).length;
      if (unmatched > 0) log(`Sheet codes with no gift card sale on this site and mode (ignored): ${unmatched}`);
      if (sheet.ignored.length > 0) log(`Sheet rows whose Code is not a code (ignored), by line: ${sheet.ignored.join(", ")}`);
    }
    log("");
    log(`Gift card sales of this site and mode: ${sales.length} (other gift card payments, unpaid or in another mode, not listed: ${otherCount})`);
    if (args.write) log(`Opened: ${counts.opened} (${money(counts.openedMinor, currency)}). Already open: ${counts.already}. Skipped: ${counts.skipped}. Failed: ${counts.failed}.`);
    else log(`Would open: ${counts.would} (${money(counts.openedMinor, currency)}). Already open: ${counts.already}. Skipped: ${counts.skipped}. Failed: ${counts.failed}.`);
    if (!args.write) {
      log(args.sheet === null && !args.assumeUnused ? "Nothing was changed. Give --sheet <the Gift cards tab as CSV> or --assume-unused to see what would open, then add --write." : "Nothing was changed. Run again with --write to open them.");
    } else if (counts.failed > 0) log("Some sales failed. Run the same command again: it is safe, and it only does what is left.");
    return counts.failed > 0 ? 1 : 0;
  } finally {
    globalThis.fetch = previousFetch;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { siteConfig } = await import("../site.config.ts");
  const giftCards = JSON.parse(readFileSync(new URL("../src/content/gift-cards.json", import.meta.url), "utf8"));
  process.exitCode = await run({ argv: process.argv.slice(2), env: process.env, fetch: globalThis.fetch, readFile: (path) => readFileSync(path, "utf8"), log: console.log, siteConfig, giftCards });
}

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { saleMetadata } from "../worker/gift-cards/sale.ts";
import { FakeStripeLedger } from "../worker/payments/fake-stripe-ledger.ts";
import { parseArgs, readSheet, run, startingBalance } from "./backfill-gift-certificates.mjs";

const LIVE = "rk_live_fakefakefake";
const TEST = "rk_test_fakefakefake";
const CREATED = Math.floor(Date.UTC(2026, 5, 15, 17, 0, 0) / 1000);
const codes = ["ABCD-EFGH-JKMN", "QRST-VWXY-Z234", "5678-9ABC-DEFG", "HJKM-NPQR-STVW", "XYZ2-3456-789A", "BCDE-FGHJ-KMNP"];

const siteConfig = { domain: { workerName: "example-site" }, business: { timeZone: "America/Chicago" }, payments: { provider: "stripe", currency: "usd" }, giftCardRedemption: true };
const giftCards = { validForMonths: null };

/** A paid gift card PaymentIntent as Stripe lists it. */
function intent(index, extra = {}) {
  const { amount = 25000, site = "example-site", mode = "production", currency = "usd", status = "succeeded", refunded = 0, disputed = false, metadata = {}, id = `pi_${index}` } = extra;
  const sale = { code: extra.code ?? codes[index], amountMinor: amount, currency, buyerName: "Pat Buyer", buyerEmail: "pat@example.test", recipientName: "", recipientEmail: "", message: "", siteMode: mode, site };
  return { id, status, amount_received: extra.received ?? amount, currency: extra.paidCurrency ?? currency, created: CREATED + index, metadata: { ...saleMetadata(sale, null, "2026-06-15T17:00:00.000Z"), ...metadata }, latest_charge: { amount_refunded: refunded, disputed, created: CREATED + index } };
}

/** A Stripe on `fetch`: the payment list, payment marks, and the fake ledger for everything else. */
function world(intents, { pageSize = 100 } = {}) {
  const fake = new FakeStripeLedger();
  fake.clock = CREATED;
  const requests = [];
  const byId = new Map(intents.map((one) => [one.id, one]));
  const sync = (one) => fake.setPayment(one.id, { refundedMinor: one.latest_charge.amount_refunded, disputed: one.latest_charge.disputed, metadata: one.metadata });
  for (const one of intents) sync(one);
  const fetcher = async (input, init = {}) => {
    const url = new URL(String(input));
    const method = init.method ?? "GET";
    const path = url.pathname.replace(/^\/v1/, "");
    requests.push({ method, path, headers: init.headers ?? {} });
    const form = new URLSearchParams(init.body ? String(init.body) : "");
    const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    if (method === "GET" && path === "/payment_intents") {
      assert.equal(url.searchParams.get("limit"), "100");
      assert.equal(url.searchParams.get("expand[]"), "data.latest_charge");
      const after = url.searchParams.get("starting_after");
      const all = [...byId.values()];
      const start = after ? all.findIndex((one) => one.id === after) + 1 : 0;
      return json(200, { object: "list", data: all.slice(start, start + pageSize), has_more: start + pageSize < all.length });
    }
    const mark = /^\/payment_intents\/([^/]+)$/.exec(path);
    if (method === "POST" && mark) {
      const one = byId.get(decodeURIComponent(mark[1]));
      if (!one) return json(404, { error: { code: "resource_missing" } });
      for (const [key, value] of form) if (key.startsWith("metadata[")) one.metadata[key.slice("metadata[".length, -1)] = value;
      sync(one);
      return json(200, { id: one.id });
    }
    const handled = fake.handle(method, path, url.searchParams, form, Object.fromEntries(Object.entries(init.headers ?? {}).map(([key, value]) => [key.toLowerCase(), String(value)])));
    return handled ?? json(404, { error: { code: "resource_missing" } });
  };
  return { fake, fetcher, requests, byId };
}

async function go(args, { intents = [intent(0)], env = { STRIPE_SECRET_KEY: LIVE }, config = siteConfig, sheet, cards = giftCards, w = world(intents) } = {}) {
  const lines = [];
  const code = await run({
    argv: args,
    env,
    fetch: w.fetcher,
    readFile: (path) => {
      if (sheet === undefined) throw new Error(`unexpected read of ${path}`);
      return sheet;
    },
    log: (line) => void lines.push(String(line)),
    siteConfig: config,
    giftCards: cards,
  });
  return { ...w, code, lines, text: lines.join("\n") };
}

const posts = (requests) => requests.filter((request) => request.method === "POST");
const mine = (requests) => requests.filter((request) => request.method === "POST" && !request.path.startsWith("/payment_intents"));

describe("the arguments", () => {
  test("mode is required, and --write needs a balance source", () => {
    assert.match(parseArgs([]).error, /--mode is required/);
    assert.match(parseArgs(["--mode", "live"]).error, /production or preview/);
    assert.match(parseArgs(["--mode", "production", "--write"]).error, /--write needs to know what was already used/);
    assert.match(parseArgs(["--mode", "production", "--sheet", "a.csv", "--assume-unused"]).error, /not both/);
    assert.match(parseArgs(["--mode", "production", "--bogus"]).error, /Unknown argument --bogus/);
    assert.match(parseArgs(["--mode"]).error, /needs a value/);
    assert.deepEqual(parseArgs(["--mode", "preview", "--sheet", "a.csv", "--write"]), { mode: "preview", sheet: "a.csv", assumeUnused: false, write: true });
  });
  test("the key is never taken from an argument", () => {
    assert.match(parseArgs(["--mode", "production", "--key", LIVE]).error, /Unknown argument --key/);
    assert.doesNotMatch(parseArgs(["--mode", "production", "--key", LIVE]).error, new RegExp(LIVE));
  });
});

describe("the sheet", () => {
  test("reads quoted cells, header case, and finds repeated codes and rows that are not codes", () => {
    const sheet = readSheet(`Sold,CODE,amount,used,Balance\n"June 15","abcd efgh-jkmn","$250.00","","$1,250.00"\n,,,,\n"x","not a code",,,\n"y","qrst-vwxy-z234",,"10",\n"z","QRST-VWXY-Z234",,,"5"\n`);
    assert.equal(sheet.rows.get("ABCD-EFGH-JKMN").balanceText, "$1,250.00");
    assert.deepEqual([...sheet.repeated], ["QRST-VWXY-Z234"]);
    assert.deepEqual(sheet.ignored, [3, 4], "an all-empty row and a row whose Code is not a code");
  });
  test("a sheet without a Code or a Balance column is refused", () => {
    assert.throws(() => readSheet("Name,Balance\nx,1\n"), /"Code" column/);
    assert.throws(() => readSheet("Code,Used\nABCD-EFGH-JKMN,1\n"), /"Balance" column/);
  });
  test("what a sale opens with: Balance wins, Used alone is skipped, anything odd is skipped", () => {
    const sale = { code: "ABCD-EFGH-JKMN", amountMinor: 25000 };
    const sheetOf = (row) => ({ rows: new Map([[sale.code, row]]), repeated: new Set(), ignored: [] });
    const start = (row) => startingBalance(sale, sheetOf(row), "usd");
    assert.deepEqual(start({ balanceText: "100", usedText: "50" }), { openingMinor: 10000 });
    assert.deepEqual(start({ balanceText: "", usedText: "" }), { openingMinor: 25000 });
    assert.match(start({ balanceText: "", usedText: "50" }).skip, /Used amount but no Balance/);
    assert.match(start({ balanceText: "-5", usedText: "" }).skip, /not an amount/);
    assert.match(start({ balanceText: "lots", usedText: "" }).skip, /not an amount/);
    assert.match(start({ balanceText: "250.01", usedText: "" }).skip, /more than the certificate/);
    assert.match(start({ balanceText: "0.00", usedText: "" }).skip, /nothing left/);
    assert.match(startingBalance(sale, { rows: new Map(), repeated: new Set(), ignored: [] }, "usd").skip, /not in the sheet/);
    assert.match(startingBalance(sale, { rows: new Map(), repeated: new Set([sale.code]), ignored: [] }, "usd").skip, /more than once/);
    assert.deepEqual(startingBalance(sale, null, "usd"), { openingMinor: 25000 });
  });
});

describe("refusals before anything is asked of Stripe", () => {
  test("--write without a balance source is refused and makes no request", async () => {
    const result = await go(["--mode", "production", "--write"]);
    assert.equal(result.code, 2);
    assert.match(result.text, /--write needs to know what was already used/);
    assert.deepEqual(result.requests, []);
  });
  test("a live key with --mode preview, a test key for production, no key and a bad key are refused", async () => {
    const live = await go(["--mode", "preview", "--assume-unused"]);
    assert.equal(live.code, 1);
    assert.match(live.text, /needs a test key, and STRIPE_SECRET_KEY is a live key/);
    assert.deepEqual(live.requests, []);
    const test = await go(["--mode", "production", "--assume-unused"], { env: { STRIPE_SECRET_KEY: TEST } });
    assert.match(test.text, /needs a live key, and STRIPE_SECRET_KEY is a test key/);
    const none = await go(["--mode", "production", "--assume-unused"], { env: {} });
    assert.equal(none.code, 1);
    assert.match(none.text, /set STRIPE_SECRET_KEY in the environment/);
    const bad = await go(["--mode", "production", "--assume-unused"], { env: { STRIPE_SECRET_KEY: "hello" } });
    assert.match(bad.text, /not a Stripe restricted or secret key/);
    for (const result of [live, test, none, bad]) assert.deepEqual(result.requests, []);
    assert.doesNotMatch(live.text + test.text + bad.text, /rk_|hello/);
  });
  test("redemption off or no payments: says why and exits 1", async () => {
    for (const config of [{ ...siteConfig, giftCardRedemption: false }, { ...siteConfig, giftCardRedemption: undefined }, { ...siteConfig, payments: null }]) {
      const result = await go(["--mode", "production", "--assume-unused"], { config });
      assert.equal(result.code, 1);
      assert.match(result.text, /redemption is not on/);
      assert.deepEqual(result.requests, []);
    }
  });
  test("a sheet that cannot be read is refused", async () => {
    const missing = await go(["--mode", "production", "--sheet", "nope.csv"], { sheet: "Name\nx\n" });
    assert.equal(missing.code, 1);
    assert.match(missing.text, /could not read the sheet: the sheet needs a "Code" column/);
    assert.deepEqual(missing.requests, []);
  });
});

describe("a dry run", () => {
  test("lists what it would open, shows only the last four characters, and sends no POST", async () => {
    const intents = [intent(0), intent(1, { amount: 5000 })];
    const result = await go(["--mode", "production", "--assume-unused"], { intents });
    assert.equal(result.code, 0);
    assert.deepEqual(posts(result.requests), []);
    assert.match(result.text, /\.\.\.JKMN {2}would open with \$250\.00/);
    assert.match(result.text, /\.\.\.Z234 {2}would open with \$50\.00/);
    assert.match(result.text, /Would open: 2 \(\$300\.00\)/);
    assert.match(result.text, /Nothing was changed\. Run again with --write/);
    for (const code of codes) assert.doesNotMatch(result.text, new RegExp(code));
    assert.doesNotMatch(result.text, /rk_live/);
    assert.equal(result.fake.accounts.size, 0);
  });
  test("with no balance source it lists the sales and says what it needs", async () => {
    const result = await go(["--mode", "production"]);
    assert.equal(result.code, 0);
    assert.match(result.text, /needs a balance source/);
    assert.match(result.text, /Give --sheet .* or --assume-unused/);
    assert.deepEqual(posts(result.requests), []);
  });
  test("it uses the sheet's balances", async () => {
    const result = await go(["--mode", "production", "--sheet", "tab.csv"], { sheet: `Code,Used,Balance\n${codes[0]},50,"$125.00"\n` });
    assert.match(result.text, /would open with \$125\.00/);
  });
});

describe("--write", () => {
  test("opens each certificate with its balance, marks the payment, and a second run opens nothing", async () => {
    const intents = [intent(0), intent(1, { amount: 5000 })];
    const first = await go(["--mode", "production", "--assume-unused", "--write"], { intents });
    assert.equal(first.code, 0);
    assert.match(first.text, /\.\.\.JKMN {2}opened with \$250\.00/);
    assert.match(first.text, /Opened: 2 \(\$300\.00\)/);
    assert.equal(first.fake.accounts.size, 2);
    const product = first.fake.products.get("hl-gift-abcdefghjkmn");
    assert.equal(product.metadata.face, "25000");
    assert.equal(product.metadata.site, "example-site");
    assert.equal(product.metadata.mode, "production");
    assert.equal(product.metadata.payment, "pi_0");
    assert.equal(product.metadata.sold, "2026-06-15T17:00:00.000Z");
    assert.equal(product.metadata.expires, undefined, "no last day when the site's certificates do not expire");
    assert.equal(first.fake.balanceOf(product.metadata.customer), 25000);
    assert.equal(first.byId.get("pi_0").metadata.hl_account, product.metadata.customer);
    for (const code of codes) assert.doesNotMatch(first.text, new RegExp(code));

    first.requests.length = 0;
    const again = await go(["--mode", "production", "--assume-unused", "--write"], { intents, w: first });
    assert.equal(again.code, 0);
    assert.match(again.text, /\.\.\.JKMN {2}already open/);
    assert.match(again.text, /Opened: 0 \(\$0\.00\)\. Already open: 2/);
    assert.deepEqual(posts(again.requests), [], "a second run writes nothing at all");
    assert.equal(again.fake.accounts.size, 2);
  });

  test("the sheet decides: Balance wins, Used alone and a missing or repeated code are skipped, blank means unused", async () => {
    const intents = [intent(0, { amount: 125000 }), intent(1), intent(2), intent(3), intent(4), intent(5)];
    const sheet = [
      "Sold,Code,Amount,Used,Balance,Notes",
      `"June 15, 2026","${codes[0]}","$1,250.00","50","$1,250.00","gift, for ""Pat"""`,
      `x,${codes[1]},,100,40.00,`,
      `x,${codes[2]},,75,,`,
      `x,${codes[3]},,,0.00,`,
      `x,${codes[4]},,,,`,
      `x,${codes[4]},,,10,`,
    ].join("\n");
    const result = await go(["--mode", "production", "--sheet", "tab.csv", "--write"], { intents, sheet });
    assert.equal(result.code, 0);
    const line = (code) => result.lines.find((text) => text.startsWith(`  ...${code.slice(-4)}`));
    assert.match(line(codes[0]), /opened with \$1,250\.00/);
    assert.match(line(codes[1]), /opened with \$40\.00/);
    assert.match(line(codes[2]), /skipped: the sheet has a Used amount but no Balance/);
    assert.match(line(codes[3]), /skipped: nothing left/);
    assert.match(line(codes[4]), /skipped: the code appears more than once in the sheet/);
    assert.match(line(codes[5]), /skipped: the code is not in the sheet/);
    assert.equal(result.fake.accounts.size, 2);
    assert.equal(result.fake.balanceOf(result.fake.products.get("hl-gift-qrstvwxyz234").metadata.customer), 4000);
    assert.equal(result.fake.products.get("hl-gift-qrstvwxyz234").metadata.face, "25000", "the face stays what it sold for");
  });

  test("refunded or disputed sales, other sites, other modes, other currencies and unpaid payments are not opened", async () => {
    const intents = [
      intent(0),
      intent(1, { refunded: 1 }),
      intent(2, { disputed: true }),
      intent(3, { site: "other-site" }),
      intent(4, { mode: "preview" }),
      intent(5, { currency: "cad" }),
      intent(6, { code: "TTTT-TTTT-TTTT", status: "requires_payment_method" }),
      { id: "pi_other", status: "succeeded", created: CREATED, metadata: { note: "not ours" }, latest_charge: { amount_refunded: 0, disputed: false, created: CREATED } },
    ];
    const result = await go(["--mode", "production", "--assume-unused", "--write"], { intents });
    assert.equal(result.code, 0);
    assert.equal(result.fake.accounts.size, 1);
    assert.ok(result.fake.products.has("hl-gift-abcdefghjkmn"));
    assert.match(result.lines.find((text) => text.includes("...Z234")), /skipped: the purchase was refunded or disputed/);
    assert.match(result.lines.find((text) => text.includes("...DEFG")), /skipped: the purchase was refunded or disputed/);
    assert.equal(result.lines.filter((text) => text.startsWith("  ...")).length, 3, "only this site's paid sales of this mode and currency are listed");
    assert.match(result.text, /Gift card sales of this site and mode: 3 \(other gift card payments, unpaid or in another mode, not listed: 4\)/);
  });

  test("a code on two payments opens neither, and a payment that took another amount is refused", async () => {
    const twice = [intent(0), intent(1, { code: codes[0] }), intent(2, { received: 100 }), intent(3, { paidCurrency: "cad" }), intent(4)];
    const w = world(twice);
    const result = await go(["--mode", "production", "--assume-unused", "--write"], { intents: twice, w });
    assert.equal(w.fake.accounts.size, 1, "only the last one opened");
    assert.equal(result.lines.filter((line) => /same code is on more than one payment/.test(line)).length, 2);
    assert.equal(result.lines.filter((line) => /did not take the certificate's amount/.test(line)).length, 2);
  });
  test("a certificate with nothing left is closed for good: a later --assume-unused run cannot open it", async () => {
    const intents = [intent(0)];
    const w = world(intents);
    const first = await go(["--mode", "production", "--sheet", "tab.csv", "--write"], { intents, w, sheet: `Code,Used,Balance\n${codes[0]},250,0` });
    assert.match(first.lines.join("\n"), /nothing left/);
    assert.equal(w.byId.get("pi_0").metadata.hl_account, "none");
    const second = await go(["--mode", "production", "--assume-unused", "--write"], { intents, w });
    assert.match(second.lines.join("\n"), /closed by an earlier run/);
    assert.equal(w.fake.accounts.size, 0);
  });
  test("it reads every page of payments", async () => {
    const intents = [0, 1, 2, 3, 4].map((index) => intent(index));
    const result = await go(["--mode", "production", "--assume-unused", "--write"], { intents, w: world(intents, { pageSize: 2 }) });
    assert.equal(result.fake.accounts.size, 5);
    assert.equal(result.requests.filter((request) => request.path === "/payment_intents").length, 3);
  });

  test("a sale that fails is reported, the rest go on, the exit code is 1, and a second run finishes it", async () => {
    const intents = [intent(0), intent(1)];
    const w = world(intents);
    w.fake.failNext("createAccount", 2);
    const first = await go(["--mode", "production", "--assume-unused", "--write"], { intents, w });
    assert.equal(first.code, 1);
    assert.match(first.lines.find((text) => text.includes("...JKMN")), /failed: Stripe did not answer clearly/);
    assert.match(first.lines.find((text) => text.includes("...Z234")), /opened with/);
    assert.match(first.text, /Failed: 1/);
    const second = await go(["--mode", "production", "--assume-unused", "--write"], { intents, w });
    assert.equal(second.code, 0);
    assert.equal(w.fake.accounts.size, 2);
    assert.equal(w.fake.balanceOf(w.fake.products.get("hl-gift-abcdefghjkmn").metadata.customer), 25000);
  });

  test("a payment that already names its account keeps it, and a deleted Product never mints a second balance", async () => {
    const intents = [intent(0)];
    const w = world(intents);
    await go(["--mode", "production", "--assume-unused", "--write"], { intents, w });
    const customer = w.byId.get("pi_0").metadata.hl_account;
    w.fake.deleteProduct("hl-gift-abcdefghjkmn");
    w.fake.forgetKeys();
    const result = await go(["--mode", "production", "--assume-unused", "--write"], { intents, w });
    assert.equal(result.code, 0);
    assert.match(result.text, /opened with \$250\.00/);
    assert.equal(w.fake.accounts.size, 1);
    assert.equal(w.fake.products.get("hl-gift-abcdefghjkmn").metadata.customer, customer);
    assert.equal(w.fake.entriesOf(customer).length, 1, "the opening credit is not posted twice");
  });

  test("the last day follows the certificate's validity, as the sale would have set it", async () => {
    const result = await go(["--mode", "production", "--assume-unused", "--write"], { cards: { validForMonths: 60 } });
    assert.equal(result.fake.products.get("hl-gift-abcdefghjkmn").metadata.expires, "2031-06-15");
  });

  test("no line and no request carries the key where it should not: only in the authorization header", async () => {
    const result = await go(["--mode", "production", "--assume-unused", "--write"]);
    assert.doesNotMatch(result.text, /rk_live|fakefake/);
    for (const request of result.requests) assert.equal(request.headers.authorization, `Bearer ${LIVE}`);
  });

  test("a preview run needs a test key and reaches only its own sales", async () => {
    const intents = [intent(0, { mode: "preview" }), intent(1)];
    const result = await go(["--mode", "preview", "--assume-unused", "--write"], { intents, env: { STRIPE_SECRET_KEY: TEST } });
    assert.equal(result.code, 0);
    assert.equal(result.fake.accounts.size, 1);
    assert.equal(result.fake.products.get("hl-gift-abcdefghjkmn").metadata.mode, "preview");
    assert.equal(mine(result.requests).length > 0, true);
  });
});

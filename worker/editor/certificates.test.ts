import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { FakeStripeLedger } from "../payments/fake-stripe-ledger.ts";
import { openAccount, takeValue, type LedgerContext } from "../gift-cards/redemption.ts";
import { createCertificateDesk, type CertificateDeskDeps } from "./certificates.ts";

const CODE = "ABCD-EFGH-JKMN";
const PAY = "pi_sale1";
const FACE = 49800;
const T0 = Date.UTC(2026, 10, 30, 18, 0, 0);
const YES = "Yes, use it for the phone booking";

interface Use {
  code: string;
  usedMinor: number;
  balanceMinor: number;
}

async function setup(open: { expires?: string | null; openingMinor?: number } = {}, overrides: Partial<CertificateDeskDeps> = {}) {
  const fake = new FakeStripeLedger();
  fake.clock = Math.floor(T0 / 1000);
  fake.setPayment(PAY);
  const copies: Use[] = [];
  const ctx: LedgerContext = { ledger: fake, site: "example-site", mode: "production", currency: "usd", timeZone: "America/Chicago", now: () => T0 };
  const opened = await openAccount(ctx, {
    code: CODE,
    faceMinor: FACE,
    openingMinor: open.openingMinor ?? FACE,
    currency: "usd",
    paymentId: PAY,
    soldIso: "2026-11-30T18:00:00.000Z",
    expires: open.expires === undefined ? "2027-11-30" : open.expires,
  });
  assert.ok(opened.ok);
  const desk = createCertificateDesk({
    ledger: fake,
    site: "example-site",
    mode: "production",
    currency: "usd",
    timeZone: "America/Chicago",
    now: () => T0,
    settleSession: async () => "open",
    copy: async (use) => void copies.push({ code: use.code, usedMinor: use.usedMinor, balanceMinor: use.balanceMinor }),
    ...overrides,
  });
  return { fake, desk, copies, ctx, accountId: opened.accountId };
}

const asked = (args: Partial<{ code: string; amount: string; balanceSeen: string; note: string; confirmation: string }> = {}) => ({
  code: CODE,
  amount: "249",
  balanceSeen: "498.00",
  note: "Phone booking for two rings",
  confirmation: YES,
  ...args,
});

describe("look", () => {
  test("says what it sold for, what is left, what is held, what is used and when it stops working", async () => {
    const { desk, ctx, accountId, fake } = await setup();
    const found = await desk.look("abcd efgh-jkmn\n");
    assert.equal(found.isError, undefined);
    assert.match(found.text, /ending JKMN/);
    assert.match(found.text, /Sold for \$498\.00/);
    assert.match(found.text, /Left to use: \$498\.00/);
    assert.match(found.text, /Used so far: \$0\.00/);
    assert.match(found.text, /Works until November 30, 2027/);
    assert.doesNotMatch(found.text, /Held by/);
    assert.doesNotMatch(found.text, new RegExp(CODE), "only the end of the code is repeated");
    assert.deepEqual(found.data, { ending: "JKMN", soldMinor: FACE, leftMinor: FACE, heldMinor: 0, usedMinor: 0, expires: "2027-11-30", problem: null });

    const account = { code: CODE, accountId, faceMinor: FACE, paymentId: PAY, expires: "2027-11-30" };
    assert.ok((await takeValue(ctx, account, { ref: "r1", valueMinor: 10000, session: "cs_r1", description: "Booking r1" })).ok);
    fake.dashboardEntry(accountId, -2500);
    const later = await desk.look(CODE);
    assert.match(later.text, /Left to use: \$373\.00/);
    assert.match(later.text, /Held by bookings in progress: \$100\.00/);
    assert.match(later.text, /Used so far: \$25\.00/);
  });

  test("a certificate with no last day says so", async () => {
    const { desk } = await setup({ expires: null });
    const found = await desk.look(CODE);
    assert.match(found.text, /no last day/);
    assert.equal((found.data as { expires: string | null }).expires, null);
  });

  test("it settles takes by their payment page only: expired comes back, complete is used, open stays held", async () => {
    const states: Record<string, "open" | "complete" | "expired" | "unknown"> = { cs_a: "expired", cs_b: "complete", cs_c: "open" };
    const { desk, ctx, accountId } = await setup({}, { settleSession: async (id) => states[id] ?? "unknown" });
    const account = { code: CODE, accountId, faceMinor: FACE, paymentId: PAY, expires: null };
    for (const ref of ["a", "b", "c"]) assert.ok((await takeValue(ctx, account, { ref, valueMinor: 1000, session: `cs_${ref}`, description: `Booking ${ref}` })).ok);
    const found = await desk.look(CODE);
    assert.match(found.text, /Left to use: \$478\.00/);
    assert.match(found.text, /Held by bookings in progress: \$10\.00/);
    assert.match(found.text, /Used so far: \$10\.00/);
  });

  test("a take with no payment page stays held, even when old: the owner's tools have no calendar to ask", async () => {
    const { ctx, accountId, fake } = await setup();
    const account = { code: CODE, accountId, faceMinor: FACE, paymentId: PAY, expires: null };
    assert.ok((await takeValue(ctx, account, { ref: "x", valueMinor: 5000, events: ["ev1"], description: "Booking x" })).ok);
    fake.clock += 7200;
    const late = createCertificateDeskAt(fake, T0 + 7_200_000);
    assert.match((await late.look(CODE)).text, /Held by bookings in progress: \$50\.00/);
  });

  test("a certificate bought with a refunded or disputed payment still shows its balance, and says visitors cannot use it", async () => {
    const { desk, fake } = await setup();
    fake.setPayment(PAY, { refundedMinor: 100 });
    const found = await desk.look(CODE);
    assert.equal(found.isError, undefined);
    assert.match(found.text, /Left to use: \$498\.00/);
    assert.match(found.text, /refunded or disputed/);
    assert.match(found.text, /cannot use it/);
    assert.equal((found.data as { problem: string }).problem, "refunded");
  });

  test("an expired certificate still shows its balance, and says it has expired", async () => {
    const { desk } = await setup({ expires: "2026-11-29" });
    const found = await desk.look(CODE);
    assert.match(found.text, /Left to use: \$498\.00/);
    assert.match(found.text, /expired on November 29, 2026/);
    assert.equal((found.data as { problem: string }).problem, "expired");
  });

  test("not a code, no such code and an unreadable ledger are plain sentences", async () => {
    const { desk, fake } = await setup();
    const notCode = await desk.look("hello");
    assert.equal(notCode.isError, true);
    assert.match(notCode.text, /does not look like a gift certificate code/);
    const unknown = await desk.look("ZZZZ-ZZZZ-ZZZZ");
    assert.equal(unknown.isError, true);
    assert.match(unknown.text, /no gift certificate with that code/);
    fake.failNext("readIndex");
    const down = await desk.look(CODE);
    assert.equal(down.isError, true);
    assert.match(down.text, /Stripe did not answer clearly/);
    assert.match(down.text, /Nothing was changed/);
  });

  test("looking writes nothing to the Sheet", async () => {
    const { desk, copies } = await setup();
    await desk.look(CODE);
    assert.deepEqual(copies, []);
  });
});

function createCertificateDeskAt(fake: FakeStripeLedger, now: number) {
  return createCertificateDesk({ ledger: fake, site: "example-site", mode: "production", currency: "usd", timeZone: "America/Chicago", now: () => now, settleSession: async () => "open" });
}

describe("spend", () => {
  test("takes the amount, says what is left, and writes it to the ledger and the Sheet copy", async () => {
    const { desk, fake, copies, accountId } = await setup();
    const done = await desk.spend(asked());
    assert.equal(done.isError, undefined);
    assert.match(done.text, /Used \$249\.00 from the gift certificate ending JKMN/);
    assert.match(done.text, /\$249\.00 is left/);
    assert.equal(fake.balanceOf(accountId), 24900);
    const entry = fake.entriesOf(accountId).at(-1)!;
    assert.equal(entry.valueMinor, -24900);
    assert.equal(entry.metadata["kind"], "owner");
    assert.deepEqual(copies, [{ code: CODE, usedMinor: 24900, balanceMinor: 24900 }]);
    assert.deepEqual(done.data, { ending: "JKMN", usedNowMinor: 24900, leftMinor: 24900 });
  });

  test("a Sheet copy that fails changes nothing and logs no code", async () => {
    const lines: string[] = [];
    const original = console.log;
    console.log = (line: string) => void lines.push(String(line));
    try {
      const failing = await setup({}, {
        copy: async () => {
          throw new Error(`boom ${CODE}`);
        },
      });
      assert.equal((await failing.desk.spend(asked())).isError, undefined);
    } finally {
      console.log = original;
    }
    assert.deepEqual(lines.map((line) => JSON.parse(line)), [{ event: "certificate_copy_failed" }]);
  });

  test("all takes what is left", async () => {
    const { desk, fake, accountId } = await setup();
    const done = await desk.spend(asked({ amount: "all" }));
    assert.match(done.text, /Used \$498\.00/);
    assert.match(done.text, /Nothing is left/);
    assert.equal(fake.balanceOf(accountId), 0);
    const again = await desk.spend(asked({ amount: "all", balanceSeen: "0.00" }));
    assert.equal(again.isError, true);
    assert.match(again.text, /Nothing is left/);
    assert.match(again.text, /Nothing was changed/);
  });

  test("an amount may be typed 249, 249.00, $249 or $1,249.50", async () => {
    const { desk, fake, accountId } = await setup({ openingMinor: 500000 });
    assert.ok(!(await desk.spend(asked({ amount: "$1,249.50", balanceSeen: "$5,000.00" }))).isError);
    assert.equal(fake.balanceOf(accountId), 500000 - 124950);
    assert.ok(!(await desk.spend(asked({ amount: "249.00", balanceSeen: "3750.50" }))).isError);
    assert.ok(!(await desk.spend(asked({ amount: "$249", balanceSeen: "3501.50" }))).isError);
    assert.ok(!(await desk.spend(asked({ amount: "10.5", balanceSeen: "$3,252.50" }))).isError);
    assert.equal(fake.balanceOf(accountId), 500000 - 124950 - 24900 - 24900 - 1050);
  });

  test("a bad amount or balance is refused before Stripe is touched", async () => {
    const { desk, fake } = await setup();
    const before = fake.calls.length;
    for (const amount of ["", "0", "0.00", "-5", "1e3", "12.345", "abc", "249 dollars", "ALL", "all of it"]) {
      const result = await desk.spend(asked({ amount }));
      assert.equal(result.isError, true, amount);
      assert.match(result.text, /Nothing was changed/, amount);
    }
    for (const balanceSeen of ["", "lots", "-1", "498.001"]) {
      const result = await desk.spend(asked({ balanceSeen }));
      assert.equal(result.isError, true, balanceSeen);
      assert.match(result.text, /Nothing was changed/, balanceSeen);
    }
    assert.equal(fake.calls.length, before);
  });

  test("a note is one clean line of at most 100 characters, and is required", async () => {
    const { desk, fake, accountId } = await setup();
    assert.equal((await desk.spend(asked({ note: "" }))).isError, true);
    assert.equal((await desk.spend(asked({ note: " \n\t " }))).isError, true);
    const long = await desk.spend(asked({ note: "x".repeat(101) }));
    assert.equal(long.isError, true);
    assert.match(long.text, /100 characters/);
    assert.equal(fake.entriesOf(accountId).length, 1);
    const done = await desk.spend(asked({ note: "  phone\nbooking \t\u0007  for two\u0000 " }));
    assert.equal(done.isError, undefined);
    const entry = fake.entriesOf(accountId).at(-1)!;
    assert.equal(entry.metadata["note"], "phone booking for two");
    assert.equal((await setupLimit()).isError, undefined, "exactly 100 characters is fine");
  });

  test("the owner's own words are required", async () => {
    const { desk, fake, accountId } = await setup();
    for (const confirmation of ["", "   ", "y".repeat(501)]) {
      const result = await desk.spend(asked({ confirmation }));
      assert.equal(result.isError, true);
      assert.match(result.text, /owner's own words/);
      assert.match(result.text, /Nothing was changed/);
    }
    assert.equal(fake.entriesOf(accountId).length, 1);
  });

  test("a balance that is not the one the owner was shown is refused, so a repeat never takes twice", async () => {
    const { desk, fake, accountId } = await setup();
    assert.ok(!(await desk.spend(asked())).isError);
    const repeat = await desk.spend(asked());
    assert.equal(repeat.isError, true);
    assert.match(repeat.text, /\$249\.00/);
    assert.match(repeat.text, /not \$498\.00/);
    assert.match(repeat.text, /Nothing was changed/);
    assert.equal(fake.balanceOf(accountId), 24900);
  });

  test("more than what is left is refused with what is left", async () => {
    const { desk, fake, accountId } = await setup();
    const result = await desk.spend(asked({ amount: "498.01" }));
    assert.equal(result.isError, true);
    assert.match(result.text, /Only \$498\.00 is left/);
    assert.match(result.text, /Nothing was changed/);
    assert.equal(fake.balanceOf(accountId), FACE);
  });

  test("an amount held by a booking in progress cannot be used, and a take whose page expired can", async () => {
    const states: Record<string, "open" | "expired"> = { cs_r1: "open" };
    const { desk, ctx, accountId, fake } = await setup({}, { settleSession: async (id) => states[id] ?? "open" });
    const account = { code: CODE, accountId, faceMinor: FACE, paymentId: PAY, expires: null };
    assert.ok((await takeValue(ctx, account, { ref: "r1", valueMinor: 40000, session: "cs_r1", description: "Booking r1" })).ok);
    const tooMuch = await desk.spend(asked({ amount: "100", balanceSeen: "98.00" }));
    assert.equal(tooMuch.isError, true);
    assert.match(tooMuch.text, /Only \$98\.00 is left/);
    states["cs_r1"] = "expired";
    const done = await desk.spend(asked({ amount: "100", balanceSeen: "498.00" }));
    assert.equal(done.isError, undefined, done.text);
    assert.equal(fake.balanceOf(accountId), 39800);
  });

  test("a code that is not one, not found or unreadable is refused and nothing is changed", async () => {
    const { desk, fake, accountId } = await setup();
    assert.match((await desk.spend(asked({ code: "nope" }))).text, /does not look like a gift certificate code/);
    assert.match((await desk.spend(asked({ code: "ZZZZ-ZZZZ-ZZZZ" }))).text, /no gift certificate with that code/);
    fake.failNext("readIndex");
    const down = await desk.spend(asked());
    assert.equal(down.isError, true);
    assert.match(down.text, /Nothing was changed/);
    assert.equal(fake.entriesOf(accountId).length, 1);
  });

  test("an expired or refunded certificate can still be zeroed by hand, and the answer says visitors cannot use it", async () => {
    const expired = await setup({ expires: "2026-11-29" });
    const one = await expired.desk.spend(asked());
    assert.equal(one.isError, undefined);
    assert.match(one.text, /expired/);
    assert.equal(expired.fake.balanceOf(expired.accountId), 24900);
    const refunded = await setup();
    refunded.fake.setPayment(PAY, { disputed: true });
    const two = await refunded.desk.spend(asked({ amount: "all" }));
    assert.equal(two.isError, undefined);
    assert.match(two.text, /refunded or disputed/);
    assert.equal(refunded.fake.balanceOf(refunded.accountId), 0);
  });

  test("when Stripe does not answer clearly after the use was sent, it says to look the code up before trying again", async () => {
    const { desk, fake, accountId } = await setup();
    fake.failNext("post");
    const result = await desk.spend(asked());
    assert.equal(result.isError, true);
    assert.match(result.text, /Stripe did not answer clearly; look the code up before trying again\./);
    assert.doesNotMatch(result.text, /Nothing was changed/);
    assert.equal(fake.balanceOf(accountId), FACE);
  });

  test("a use whose answer is lost is given back, so a repeat takes exactly once", async () => {
    const { desk, fake, accountId } = await setup();
    fake.dropAnswers(1);
    const lost = await desk.spend(asked());
    assert.equal(lost.isError, true);
    assert.match(lost.text, /look the code up before trying again/);
    assert.equal(fake.balanceOf(accountId), FACE, "the value that may have been taken is given back");
    assert.match((await desk.look(CODE)).text, /Left to use: \$498\.00/);
    assert.ok(!(await desk.spend(asked())).isError);
    assert.equal(fake.balanceOf(accountId), 24900);
    assert.equal((await desk.spend(asked())).isError, true, "the same words again are refused");
    assert.equal(fake.balanceOf(accountId), 24900);
  });

  test("the answer never holds the full code, and no log line holds it", async () => {
    const { desk } = await setup();
    const lines: string[] = [];
    const original = console.log;
    console.log = (line: string) => void lines.push(String(line));
    try {
      const results = [await desk.look(CODE), await desk.spend(asked()), await desk.spend(asked({ code: "ZZZZ-ZZZZ-ZZZZ" })), await desk.spend(asked({ amount: "x" }))];
      for (const result of results) {
        assert.doesNotMatch(result.text, new RegExp(CODE));
        assert.doesNotMatch(JSON.stringify(result.data), new RegExp(CODE));
      }
    } finally {
      console.log = original;
    }
    assert.deepEqual(lines, []);
  });
});

async function setupLimit() {
  const { desk } = await setup({ openingMinor: 100000 });
  return desk.spend(asked({ note: "n".repeat(100), balanceSeen: "1000.00" }));
}

describe("the desk's own code", () => {
  test("it logs nothing but fixed event names and holds no network or key", () => {
    const source = readFileSync(join(import.meta.dirname, "certificates.ts"), "utf8");
    assert.doesNotMatch(source, /\bfetch\(|process\.env|console\./);
    for (const match of source.matchAll(/\blog\(([^)]*)\)/g)) assert.match(match[1] ?? "", /^"[a-z_]+"$/);
  });
});

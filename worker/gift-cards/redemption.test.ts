import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { FakeStripeLedger } from "../payments/fake-stripe-ledger.ts";
import {
  findAccount,
  findAccountForOwner,
  giveBack,
  markSpent,
  openAccount,
  readBalance,
  settleTakes,
  takeValue,
  useByHand,
  type Account,
  type LedgerContext,
  type SettleHooks,
} from "./redemption.ts";

const CODE = "ABCD-EFGH-JKMN";
const PAY = "pi_sale1";
const T0 = Date.UTC(2026, 10, 30, 18, 0, 0); // 12:00 in Chicago
let clock = T0;

const FACE = 49800;

function setup(overrides: Partial<LedgerContext> = {}) {
  const fake = new FakeStripeLedger();
  clock = T0;
  fake.clock = Math.floor(T0 / 1000);
  fake.setPayment(PAY);
  const ctx: LedgerContext = { ledger: fake, site: "example-site", mode: "production", currency: "usd", timeZone: "America/Chicago", now: () => clock, ...overrides };
  return { fake, ctx };
}

const input = (extra: Partial<Parameters<typeof openAccount>[1]> = {}) => ({ code: CODE, faceMinor: FACE, openingMinor: FACE, currency: "usd" as const, paymentId: PAY, soldIso: "2026-11-30T18:00:00.000Z", expires: null, ...extra });

async function opened(extra: Partial<Parameters<typeof openAccount>[1]> = {}, overrides: Partial<LedgerContext> = {}) {
  const { fake, ctx } = setup(overrides);
  const result = await openAccount(ctx, input(extra));
  assert.ok(result.ok);
  const found = await findAccount(ctx, CODE);
  assert.ok(found.ok, JSON.stringify(found));
  return { fake, ctx, account: found.account, accountId: result.accountId };
}

const take = (ref: string, valueMinor: number, extra: Record<string, unknown> = {}) => ({ ref, valueMinor, description: `Booking ${ref}`, session: `cs_${ref}`, ...extra });
const available = async (ctx: LedgerContext, accountId: string): Promise<number> => {
  const balance = await readBalance(ctx, accountId);
  assert.ok(balance.ok);
  return balance.value.availableMinor;
};
const hooks = (state: "open" | "complete" | "expired" | "unknown", events: boolean | null = null): SettleHooks => ({ session: async () => state, eventsExist: async () => events });

describe("openAccount", () => {
  test("opens a Customer with its opening credit and an index Product, once", async () => {
    const { fake, ctx } = setup();
    const result = await openAccount(ctx, input({ expires: "2027-11-30" }));
    assert.ok(result.ok && result.opened);
    assert.equal(fake.balanceOf(result.accountId), FACE);
    const entries = fake.entriesOf(result.accountId);
    assert.equal(entries.length, 1);
    assert.equal(entries[0]!.metadata["kind"], "open");
    const product = fake.products.get("hl-gift-abcdefghjkmn");
    assert.ok(product);
    assert.equal(product.active, false);
    assert.deepEqual(product.metadata, { customer: result.accountId, face: String(FACE), currency: "usd", payment: PAY, site: "example-site", mode: "production", sold: "2026-11-30T18:00:00.000Z", expires: "2027-11-30" });
  });
  test("a second run finds the account and changes nothing", async () => {
    const { fake, ctx } = setup();
    const first = await openAccount(ctx, input());
    const second = await openAccount(ctx, input());
    assert.ok(first.ok && second.ok);
    assert.equal(second.accountId, first.accountId);
    assert.equal(second.opened, false);
    assert.equal(fake.accounts.size, 1);
    assert.equal(fake.balanceOf(first.accountId), FACE);
  });
  test("two runs at once, with a gap between every call, open one account with one credit", async () => {
    const { fake, ctx } = setup();
    fake.gap = FakeStripeLedger.tick;
    const [a, b] = await Promise.all([openAccount(ctx, input()), openAccount(ctx, input())]);
    assert.ok(a.ok && b.ok);
    assert.equal(a.accountId, b.accountId);
    assert.equal(fake.accounts.size, 1);
    assert.equal(fake.balanceOf(a.accountId), FACE);
  });
  test("two runs at once after Stripe forgot its keys: two Customers may be made, but one Product decides and the other run uses it", async () => {
    const { fake, ctx } = setup();
    fake.gap = async () => {
      await FakeStripeLedger.tick();
      fake.forgetKeys();
    };
    const [a, b] = await Promise.all([openAccount(ctx, input()), openAccount(ctx, input())]);
    assert.ok(a.ok && b.ok);
    assert.equal(a.accountId, b.accountId, "both runs end on the account the Product names");
    assert.equal(fake.balanceOf(a.accountId), FACE);
    assert.equal(fake.products.size, 1);
    assert.equal(fake.products.get("hl-gift-abcdefghjkmn")!.metadata["customer"], a.accountId);
  });
  test("after the Product is deleted by hand, the sale's own account is reused and nothing is minted twice", async () => {
    const { fake, ctx } = setup();
    const first = await openAccount(ctx, input());
    assert.ok(first.ok);
    fake.deleteProduct("hl-gift-abcdefghjkmn");
    fake.forgetKeys();
    const again = await openAccount(ctx, input({ existingAccountId: first.accountId }));
    assert.ok(again.ok);
    assert.equal(again.accountId, first.accountId);
    assert.equal(fake.accounts.size, 1);
    assert.equal(fake.balanceOf(first.accountId), FACE, "one opening credit only");
    assert.ok(fake.products.has("hl-gift-abcdefghjkmn"), "the index is back");
  });
  test("a Product that exists wins over the account given", async () => {
    const { fake, ctx } = setup();
    const first = await openAccount(ctx, input());
    assert.ok(first.ok);
    const other = await openAccount(ctx, input({ existingAccountId: "cus_other" }));
    assert.ok(other.ok);
    assert.equal(other.accountId, first.accountId);
    assert.equal(fake.accounts.size, 1);
  });
  test("failures: reading the index, making the account, the credit; a failed index write reads the Product and, with none, fails", async () => {
    for (const op of ["readIndex", "createAccount", "post"] as const) {
      const { fake, ctx } = setup();
      fake.failNext(op);
      assert.deepEqual(await openAccount(ctx, input()), { ok: false }, op);
    }
    const { fake, ctx } = setup();
    fake.failNext("createIndex");
    assert.deepEqual(await openAccount(ctx, input()), { ok: false });
    // The retry finds the account's credit already there and writes the index.
    const retry = await openAccount(ctx, input());
    assert.ok(retry.ok);
    assert.equal(fake.balanceOf(retry.accountId), FACE);
  });
  test("a lost answer to the index write is not a second account: the run reads what is there", async () => {
    const { fake, ctx } = setup();
    fake.gap = async () => {
      if (fake.calls.at(-1) === "post") fake.dropAnswers(1);
    };
    // Calls: readIndex, createAccount, entries, post (credit), then the createIndex answer is lost.
    const result = await openAccount(ctx, input());
    assert.ok(result.ok, JSON.stringify(result));
    assert.equal(fake.accounts.size, 1);
    assert.equal(fake.balanceOf(result.accountId), FACE);
  });
});

describe("findAccount", () => {
  test("finds a good code", async () => {
    const { account } = await opened({ expires: "2027-11-30" });
    assert.equal(account.code, CODE);
    assert.equal(account.faceMinor, FACE);
    assert.equal(account.paymentId, PAY);
    assert.equal(account.expires, "2027-11-30");
  });
  test("an unknown code, another site's, another mode's and another currency's are all not_found", async () => {
    const { ctx } = await opened();
    assert.deepEqual(await findAccount(ctx, "ZZZZ-ZZZZ-ZZZZ"), { ok: false, problem: "not_found" });
    assert.deepEqual(await findAccount({ ...ctx, site: "other-site" }, CODE), { ok: false, problem: "not_found" });
    assert.deepEqual(await findAccount({ ...ctx, mode: "preview" }, CODE), { ok: false, problem: "not_found" });
    assert.deepEqual(await findAccount({ ...ctx, currency: "cad" }, CODE), { ok: false, problem: "not_found" });
  });
  test("the last day itself works; the day after is expired, judged in the business's zone", async () => {
    const { ctx } = await opened({ expires: "2026-11-30" });
    assert.ok((await findAccount(ctx, CODE)).ok, "the last day, 12:00 in Chicago");
    clock = Date.UTC(2026, 11, 1, 5, 30, 0); // 23:30 on 30 Nov in Chicago, already 1 Dec in UTC
    assert.ok((await findAccount(ctx, CODE)).ok, "still the last day in Chicago");
    clock = Date.UTC(2026, 11, 1, 6, 0, 1); // 00:00:01 on 1 Dec in Chicago
    assert.deepEqual(await findAccount(ctx, CODE), { ok: false, problem: "expired" });
  });
  test("a sale that was refunded, even partly, or disputed is refused", async () => {
    const { fake, ctx } = await opened();
    fake.setPayment(PAY, { refundedMinor: 1 });
    assert.deepEqual(await findAccount(ctx, CODE), { ok: false, problem: "refunded" });
    fake.setPayment(PAY, { disputed: true });
    assert.deepEqual(await findAccount(ctx, CODE), { ok: false, problem: "refunded" });
    fake.setPayment(PAY);
    assert.ok((await findAccount(ctx, CODE)).ok);
  });
  test("the owner refunds the purchase in Stripe, then the code is used: refused, and no take is made", async () => {
    const { fake, ctx } = await opened();
    fake.setPayment(PAY, { refundedMinor: FACE });
    const found = await findAccount(ctx, CODE);
    assert.deepEqual(found, { ok: false, problem: "refunded" });
    assert.equal(fake.accounts.size, 1);
    assert.equal(fake.entriesOf([...fake.accounts.keys()][0]!).length, 1, "the code was refused before anything was taken");
  });
  test("any failed call, and a sale that cannot be read, is unavailable", async () => {
    for (const op of ["readIndex", "readPayment"] as const) {
      const { fake, ctx } = await opened();
      fake.failNext(op);
      assert.deepEqual(await findAccount(ctx, CODE), { ok: false, problem: "unavailable" }, op);
    }
    const { fake, ctx } = await opened();
    fake.payments.delete(PAY);
    assert.deepEqual(await findAccount(ctx, CODE), { ok: false, problem: "unavailable" });
  });
});

describe("findAccountForOwner", () => {
  test("a good code has no problem", async () => {
    const { ctx } = await opened({ expires: "2027-11-30" });
    const found = await findAccountForOwner(ctx, CODE);
    assert.ok(found.ok);
    assert.equal(found.problem, null);
    assert.equal(found.account.faceMinor, FACE);
  });
  test("an expired code and a refunded or disputed sale still give the account, with the problem named", async () => {
    const { ctx } = setup();
    assert.ok((await openAccount(ctx, input({ expires: "2026-11-29" }))).ok);
    const expired = await findAccountForOwner(ctx, CODE);
    assert.ok(expired.ok);
    assert.equal(expired.problem, "expired");
    assert.equal(expired.account.faceMinor, FACE);
    assert.deepEqual(await findAccount(ctx, CODE), { ok: false, problem: "expired" });
    const second = await opened();
    second.fake.setPayment(PAY, { refundedMinor: 1 });
    const refunded = await findAccountForOwner(second.ctx, CODE);
    assert.ok(refunded.ok);
    assert.equal(refunded.problem, "refunded");
    second.fake.setPayment(PAY, { disputed: true });
    const disputed = await findAccountForOwner(second.ctx, CODE);
    assert.ok(disputed.ok && disputed.problem === "refunded");
  });
  test("unknown, another site's and unreadable stay refused", async () => {
    const { fake, ctx } = await opened();
    assert.deepEqual(await findAccountForOwner(ctx, "ZZZZ-ZZZZ-ZZZZ"), { ok: false, problem: "not_found" });
    assert.deepEqual(await findAccountForOwner({ ...ctx, site: "other-site" }, CODE), { ok: false, problem: "not_found" });
    fake.failNext("readPayment");
    assert.deepEqual(await findAccountForOwner(ctx, CODE), { ok: false, problem: "unavailable" });
  });
});

describe("readBalance", () => {
  test("opening = available + held + spent, whatever has happened", async () => {
    const { fake, ctx, account, accountId } = await opened();
    assert.ok((await takeValue(ctx, account, take("r1", 10000))).ok);
    assert.ok((await takeValue(ctx, account, take("r2", 5000))).ok);
    assert.ok((await takeValue(ctx, account, take("r3", 2000))).ok);
    assert.ok(await markSpent(ctx, accountId, "r2", "paid"));
    assert.ok(await giveBack(ctx, accountId, "r3"));
    assert.ok((await useByHand(ctx, account, { valueMinor: 1000, balanceSeenMinor: FACE - 15000, note: "phone booking" })).ok);
    fake.dashboardEntry(accountId, -300);
    fake.dashboardEntry(accountId, 100);
    const balance = await readBalance(ctx, accountId);
    assert.ok(balance.ok);
    assert.deepEqual(balance.value, { availableMinor: FACE - 10000 - 5000 - 1000 - 300 + 100, heldMinor: 10000, spentMinor: 5000 + 1000 + 300 - 100, openingMinor: FACE, faceMinor: FACE });
    assert.equal(balance.value.openingMinor, balance.value.availableMinor + balance.value.heldMinor + balance.value.spentMinor);
  });
  test("a certificate opened with part already used by hand still says what it was sold for", async () => {
    const { ctx, accountId } = await opened({ faceMinor: FACE, openingMinor: 20000 });
    const balance = await readBalance(ctx, accountId);
    assert.ok(balance.ok);
    assert.deepEqual([balance.value.openingMinor, balance.value.faceMinor, balance.value.availableMinor], [20000, FACE, 20000]);
  });
  test("a failed listing is a failure, not a zero", async () => {
    const { fake, ctx, accountId } = await opened();
    fake.failNext("entries");
    assert.equal((await readBalance(ctx, accountId)).ok, false);
  });
  test("a manual entry from the Stripe Dashboard counts", async () => {
    const { fake, ctx, account, accountId } = await opened();
    fake.dashboardEntry(accountId, -48000);
    assert.equal(await available(ctx, accountId), 1800);
    assert.deepEqual(await takeValue(ctx, account, take("r1", 1801)), { ok: false, reason: "insufficient" });
    assert.ok((await takeValue(ctx, account, take("r2", 1800))).ok);
  });
});

describe("takeValue", () => {
  test("498.00 pays 249.00 twice, then refuses 0.01", async () => {
    const { fake, ctx, account, accountId } = await opened();
    const first = await takeValue(ctx, account, take("r1", 24900));
    assert.deepEqual(first.ok && first.leftMinor, 24900);
    const second = await takeValue(ctx, account, take("r2", 24900));
    assert.deepEqual(second.ok && second.leftMinor, 0);
    assert.deepEqual(await takeValue(ctx, account, take("r3", 1)), { ok: false, reason: "insufficient" });
    assert.equal(fake.balanceOf(accountId), 0);
    assert.equal(fake.entriesOf(accountId).length, 3, "the refused take left nothing behind");
  });
  test("the entry says what it is: kind, ref, the page it waits on, and words the owner can read; no time in it", async () => {
    const { fake, ctx, account, accountId } = await opened();
    await takeValue(ctx, account, take("r1", 100, { session: "cs_test_9" }));
    await takeValue(ctx, account, { ref: "r2", valueMinor: 100, events: ["e1", "e2"], description: "Booking r2" });
    const [, one, two] = fake.entriesOf(accountId);
    assert.deepEqual(one!.metadata, { kind: "hold", ref: "r1", session: "cs_test_9" });
    assert.deepEqual(two!.metadata, { kind: "hold", ref: "r2", events: "e1,e2" });
    assert.equal(one!.valueMinor, -100);
  });
  test("the same ref again is the same take: it stands once", async () => {
    const { fake, ctx, account, accountId } = await opened();
    const first = await takeValue(ctx, account, take("r1", 24900));
    const again = await takeValue(ctx, account, take("r1", 24900));
    assert.ok(first.ok && again.ok);
    assert.equal(again.entryId, first.entryId);
    assert.equal(fake.balanceOf(accountId), FACE - 24900);
  });
  test("bad input is refused without touching the ledger", async () => {
    const { fake, ctx, account } = await opened();
    const calls = fake.calls.length;
    for (const bad of [0, -5, 1.5, Number.NaN]) assert.deepEqual(await takeValue(ctx, account, take("r1", bad)), { ok: false, reason: "unavailable" });
    assert.deepEqual(await takeValue(ctx, account, take("", 100)), { ok: false, reason: "unavailable" });
    assert.equal(fake.calls.length, calls);
  });
  test("two bookings race for one code with no lock: of two that cannot both fit, at most one stands, and the balance is never below zero", async () => {
    const { fake, ctx, account, accountId } = await opened({ faceMinor: 24900, openingMinor: 24900 });
    fake.gap = FakeStripeLedger.tick;
    const results = await Promise.all([takeValue(ctx, account, take("ra", 24900)), takeValue(ctx, account, take("rb", 24900))]);
    const stood = results.filter((r) => r.ok).length;
    assert.ok(stood <= 1, JSON.stringify(results));
    fake.gap = async () => {};
    assert.equal(fake.balanceOf(accountId), 24900 - 24900 * stood, "whatever was refused came back");
  });
  test("the second to post always sees both, so staggered takes leave exactly one, in either listing order", async () => {
    for (const reversed of [false, true]) {
      const { fake, ctx, account, accountId } = await opened({ faceMinor: 24900, openingMinor: 24900 });
      const real = fake.entries.bind(fake);
      // Stripe documents no order for two entries of the same second: the rule may not depend on it.
      if (reversed) fake.entries = async (id) => { const r = await real(id); return r.ok ? { ok: true, value: [...r.value].reverse() } : r; };
      // B has read the balance before A posts (no lock), then posts and lists after A is finished.
      const posting = fake.post.bind(fake);
      let release: () => void = () => {};
      const held = new Promise<void>((resolve) => { release = resolve; });
      fake.post = async (id, entry, key) => { if (entry.metadata["ref"] === "rb") await held; return posting(id, entry, key); };
      const b = takeValue(ctx, account, take("rb", 24900));
      const a = await takeValue(ctx, account, take("ra", 24900));
      release();
      assert.ok(a.ok);
      assert.deepEqual(await b, { ok: false, reason: "insufficient" });
      assert.equal(fake.balanceOf(accountId), 0);
    }
  });
  test("five at once for a balance that fits two: at most two stand, never below zero", async () => {
    const { fake, ctx, account, accountId } = await opened({ faceMinor: 50000, openingMinor: 50000 });
    fake.gap = FakeStripeLedger.tick;
    const results = await Promise.all(["r1", "r2", "r3", "r4", "r5"].map((ref) => takeValue(ctx, account, take(ref, 25000))));
    fake.gap = async () => {};
    const stood = results.filter((r) => r.ok).length;
    assert.ok(stood <= 2);
    assert.equal(fake.balanceOf(accountId), 50000 - 25000 * stood);
    const entries = fake.entriesOf(accountId);
    const given = new Set(entries.filter((e) => e.metadata["kind"] === "release").map((e) => e.metadata["of"]));
    assert.equal(entries.filter((e) => e.metadata["kind"] === "hold" && !given.has(e.id)).length, stood, "every take that was refused gave itself back");
  });
  test("two that both fit both stand", async () => {
    const { fake, ctx, account, accountId } = await opened();
    fake.gap = FakeStripeLedger.tick;
    const results = await Promise.all([takeValue(ctx, account, take("ra", 24900)), takeValue(ctx, account, take("rb", 24900))]);
    fake.gap = async () => {};
    assert.ok(results.every((r) => r.ok));
    assert.equal(fake.balanceOf(accountId), FACE - 49800);
  });
  test("a listing that does not show the take yet is refused, and settling gives the value back", async () => {
    const { fake, ctx, account, accountId } = await opened();
    const real = fake.entries.bind(fake);
    fake.entries = async (id) => {
      const listed = await real(id);
      return listed.ok ? { ok: true, value: listed.value.filter((entry) => entry.metadata["kind"] !== "hold") } : listed;
    };
    assert.deepEqual(await takeValue(ctx, account, take("r1", 24900)), { ok: false, reason: "unavailable" });
    fake.entries = real;
    assert.equal(fake.balanceOf(accountId), FACE - 24900, "held, never free to spend twice");
    await settleTakes(ctx, accountId, { session: async () => "expired", eventsExist: async () => false });
    fake.clock += 3600;
    await settleTakes({ ...ctx, now: () => fake.clock * 1000 }, accountId, { session: async () => "expired", eventsExist: async () => false });
    assert.equal(fake.balanceOf(accountId), FACE);
  });
  test("a take whose answer is lost is refused, and the value comes back at once", async () => {
    const { fake, ctx, account, accountId } = await opened();
    fake.dropAnswers(1);
    assert.deepEqual(await takeValue(ctx, account, take("r1", 24900)), { ok: false, reason: "unavailable" });
    assert.equal(fake.balanceOf(accountId), FACE, "Stripe did apply the debit; the give-back undid it");
    assert.equal(fake.entriesOf(accountId).length, 3, "open, the take, its give-back");
  });
  test("a take whose answer is lost and whose give-back fails too: the take stays, and settling on the next read gives it back", async () => {
    const { fake, ctx, account, accountId } = await opened();
    let armed = false;
    fake.gap = async () => {
      if (!armed && fake.calls.at(-1) === "post") {
        armed = true;
        fake.failNext("post", 1);
      }
    };
    fake.dropAnswers(1);
    assert.deepEqual(await takeValue(ctx, account, take("r1", 24900)), { ok: false, reason: "unavailable" });
    fake.gap = async () => {};
    assert.equal(fake.balanceOf(accountId), FACE - 24900, "still taken");
    await settleTakes(ctx, accountId, hooks("expired"));
    assert.equal(fake.balanceOf(accountId), FACE, "back on the next read");
  });
  test("a failed post and a failed second listing are refused and leave the balance whole", async () => {
    const a = await opened();
    a.fake.failNext("post");
    assert.deepEqual(await takeValue(a.ctx, a.account, take("r1", 100)), { ok: false, reason: "unavailable" });
    assert.equal(a.fake.balanceOf(a.accountId), FACE);

    const b = await opened();
    let entriesCalls = 0;
    b.fake.gap = async () => {
      if (b.fake.calls.at(-1) === "post" && entriesCalls++ === 0) b.fake.failNext("entries", 1);
    };
    assert.deepEqual(await takeValue(b.ctx, b.account, take("r1", 100)), { ok: false, reason: "unavailable" });
    b.fake.gap = async () => {};
    assert.equal(b.fake.balanceOf(b.accountId), FACE, "the take was given back");
  });
  test("an unreadable ledger is a refusal", async () => {
    const { fake, ctx, account } = await opened();
    fake.failNext("entries");
    assert.deepEqual(await takeValue(ctx, account, take("r1", 100)), { ok: false, reason: "unavailable" });
  });
});

describe("giveBack", () => {
  test("with no take of that ref it is true and changes nothing", async () => {
    const { fake, ctx, accountId } = await opened();
    assert.equal(await giveBack(ctx, accountId, "never"), true);
    assert.equal(fake.entriesOf(accountId).length, 1);
  });
  test("take then give back twice restores once", async () => {
    const { fake, ctx, account, accountId } = await opened();
    await takeValue(ctx, account, take("r1", 24900));
    assert.equal(await giveBack(ctx, accountId, "r1"), true);
    assert.equal(await giveBack(ctx, accountId, "r1"), true);
    assert.equal(fake.balanceOf(accountId), FACE);
    assert.equal(fake.entriesOf(accountId).length, 3);
  });
  test("a second take with the same ref after a give-back is refused", async () => {
    const { fake, ctx, account, accountId } = await opened();
    await takeValue(ctx, account, take("r1", 24900));
    await giveBack(ctx, accountId, "r1");
    assert.deepEqual(await takeValue(ctx, account, take("r1", 24900)), { ok: false, reason: "unavailable" });
    assert.equal(fake.balanceOf(accountId), FACE);
  });
  test("the expired webhook delivered twice, and once more 25 hours later with forgotten keys: the value comes back once", async () => {
    const { fake, ctx, account, accountId } = await opened();
    await takeValue(ctx, account, take("r1", 24900));
    assert.equal(await giveBack(ctx, accountId, "r1"), true);
    assert.equal(await giveBack(ctx, accountId, "r1"), true);
    clock += 25 * 3600_000;
    fake.forgetKeys();
    assert.equal(await giveBack(ctx, accountId, "r1"), true);
    assert.equal(fake.balanceOf(accountId), FACE);
    assert.equal(fake.entriesOf(accountId).filter((e) => e.metadata["kind"] === "release").length, 1);
  });
  test("two give-backs at once give back once", async () => {
    const { fake, ctx, account, accountId } = await opened();
    await takeValue(ctx, account, take("r1", 24900));
    fake.gap = FakeStripeLedger.tick;
    const both = await Promise.all([giveBack(ctx, accountId, "r1"), giveBack(ctx, accountId, "r1")]);
    fake.gap = async () => {};
    assert.deepEqual(both, [true, true]);
    assert.equal(fake.balanceOf(accountId), FACE, "the key makes the two writes one");
  });
  test("a take marked spent is final: not given back", async () => {
    const { fake, ctx, account, accountId } = await opened();
    await takeValue(ctx, account, take("r1", 24900));
    assert.equal(await markSpent(ctx, accountId, "r1", "Booking r1, paid"), true);
    assert.equal(await giveBack(ctx, accountId, "r1"), false);
    assert.equal(fake.balanceOf(accountId), FACE - 24900);
  });
  test("a failed listing or write is false, so the caller can try again", async () => {
    const { fake, ctx, account, accountId } = await opened();
    await takeValue(ctx, account, take("r1", 24900));
    fake.failNext("entries");
    assert.equal(await giveBack(ctx, accountId, "r1"), false);
    fake.failNext("post");
    assert.equal(await giveBack(ctx, accountId, "r1"), false);
    assert.equal(await giveBack(ctx, accountId, "r1"), true);
    assert.equal(fake.balanceOf(accountId), FACE);
  });
});

describe("markSpent", () => {
  test("annotates the take: spent, with the booking's words, and the amount never changes", async () => {
    const { fake, ctx, account, accountId } = await opened();
    await takeValue(ctx, account, take("r1", 24900));
    assert.equal(await markSpent(ctx, accountId, "r1", "Booking r1, paid"), true);
    assert.equal(await markSpent(ctx, accountId, "r1", "Booking r1, paid"), true, "again is still true");
    const hold = fake.entriesOf(accountId)[1]!;
    assert.equal(hold.metadata["state"], "spent");
    assert.equal(hold.metadata["ref"], "r1");
    assert.equal(hold.valueMinor, -24900);
    assert.equal(fake.accounts.get(accountId)!.entries[1]!.description, "Booking r1, paid");
  });
  test("is false for a take that does not exist or was given back", async () => {
    const { ctx, account, accountId } = await opened();
    assert.equal(await markSpent(ctx, accountId, "nope", "x"), false);
    await takeValue(ctx, account, take("r1", 100));
    await giveBack(ctx, accountId, "r1");
    assert.equal(await markSpent(ctx, accountId, "r1", "x"), false);
  });
});

describe("settleTakes", () => {
  test("a page that expired gives its take back; complete marks it spent; open and unknown leave it", async () => {
    const results: Record<string, "open" | "complete" | "expired" | "unknown"> = { ex: "expired", co: "complete", op: "open", un: "unknown" };
    const { fake, ctx, account, accountId } = await opened();
    for (const ref of Object.keys(results)) assert.ok((await takeValue(ctx, account, take(ref, 1000))).ok);
    await settleTakes(ctx, accountId, { session: async (id) => results[id.replace("cs_", "")] ?? "unknown", eventsExist: async () => null });
    const by = (ref: string) => fake.entriesOf(accountId).find((e) => e.metadata["ref"] === ref && e.metadata["kind"] === "hold")!;
    assert.equal(by("co").metadata["state"], "spent");
    assert.equal(by("op").metadata["state"], undefined);
    assert.equal(by("un").metadata["state"], undefined);
    assert.equal(fake.entriesOf(accountId).filter((e) => e.metadata["kind"] === "release").length, 1);
    assert.equal(fake.balanceOf(accountId), FACE - 3000);
  });
  test("a take with no page: left under 15 minutes, given back when older and no event exists, spent when one does, left when the calendar cannot be asked", async () => {
    const { fake, ctx, account, accountId } = await opened();
    const noPage = (ref: string, events: string[]) => takeValue(ctx, account, { ref, valueMinor: 1000, events, description: `Booking ${ref}` });
    await noPage("young", ["e0"]);
    clock += 10 * 60_000;
    fake.clock += 10 * 60;
    await settleTakes(ctx, accountId, hooks("open", false));
    assert.equal(fake.balanceOf(accountId), FACE - 1000, "10 minutes: left");
    await noPage("gone", ["e1"]);
    await noPage("real", ["e2"]);
    await noPage("blind", ["e3"]);
    await noPage("bare", []);
    clock += 16 * 60_000;
    fake.clock += 16 * 60;
    const exists: Record<string, boolean | null> = { e0: false, e1: false, e2: true, e3: null };
    await settleTakes(ctx, accountId, { session: async () => "unknown", eventsExist: async (ids) => exists[ids[0] ?? ""] ?? null });
    const holds = fake.entriesOf(accountId).filter((e) => e.metadata["kind"] === "hold");
    const state = (ref: string) => holds.find((e) => e.metadata["ref"] === ref)!.metadata["state"];
    assert.equal(state("young"), undefined, "its event is gone: given back, not spent");
    assert.equal(state("real"), "spent");
    assert.equal(state("blind"), undefined);
    const released = new Set(fake.entriesOf(accountId).filter((e) => e.metadata["kind"] === "release").map((e) => e.metadata["ref"]));
    assert.deepEqual([...released].sort(), ["bare", "gone", "young"]);
  });
  test("judges at most 10 open takes per read", async () => {
    const { fake, ctx, account, accountId } = await opened({ faceMinor: 1_000_000, openingMinor: 1_000_000 });
    for (let i = 0; i < 12; i++) assert.ok((await takeValue(ctx, account, take(`r${i}`, 100))).ok);
    await settleTakes(ctx, accountId, hooks("expired"));
    assert.equal(fake.entriesOf(accountId).filter((e) => e.metadata["kind"] === "release").length, 10);
    await settleTakes(ctx, accountId, hooks("expired"));
    assert.equal(fake.entriesOf(accountId).filter((e) => e.metadata["kind"] === "release").length, 12);
    assert.equal(fake.balanceOf(accountId), 1_000_000);
  });
  test("an unreadable ledger changes nothing and does not throw", async () => {
    const { fake, ctx, account, accountId } = await opened();
    await takeValue(ctx, account, take("r1", 100));
    fake.failNext("entries");
    await settleTakes(ctx, accountId, hooks("expired"));
    assert.equal(fake.balanceOf(accountId), FACE - 100);
  });
});

describe("useByHand", () => {
  const seen = FACE;
  test("takes the value when the owner's balance is the real one", async () => {
    const { fake, ctx, account, accountId } = await opened();
    const result = await useByHand(ctx, account, { valueMinor: 10000, balanceSeenMinor: seen, note: "Phone booking for Pat" });
    assert.deepEqual(result, { ok: true, leftMinor: FACE - 10000 });
    const entry = fake.entriesOf(accountId)[1]!;
    assert.equal(entry.metadata["kind"], "owner");
    assert.equal(fake.accounts.get(accountId)!.entries[1]!.description, "Used by hand: Phone booking for Pat");
  });
  test("repeated with the same balance the owner was shown, it takes once", async () => {
    const { fake, ctx, account, accountId } = await opened();
    const input = { valueMinor: 10000, balanceSeenMinor: seen, note: "x" };
    assert.ok((await useByHand(ctx, account, input)).ok);
    assert.deepEqual(await useByHand(ctx, account, input), { ok: false, reason: "changed" });
    assert.equal(fake.balanceOf(accountId), FACE - 10000);
  });
  test("two calls at once with the same amount and a different note: one use stands, and the refused call never undoes the other's", async () => {
    const { fake, ctx, account, accountId } = await opened();
    fake.gap = FakeStripeLedger.tick;
    const results = await Promise.all(["Pat's phone booking", "phone booking, Pat"].map((note) => useByHand(ctx, account, { valueMinor: 10000, balanceSeenMinor: seen, note })));
    fake.gap = async () => {};
    assert.equal(results.filter((r) => r.ok).length, 1, JSON.stringify(results));
    assert.equal(fake.balanceOf(accountId), FACE - 10000);
    assert.equal(fake.entriesOf(accountId).filter((e) => e.metadata["kind"] === "release").length, 0);
  });
  test("an entry in another currency makes the certificate unreadable, never a wrong sum", async () => {
    const { fake, ctx, account, accountId } = await opened();
    fake.dashboardEntry(accountId, 100, "eur");
    assert.equal((await readBalance(ctx, accountId)).ok, false);
    assert.deepEqual(await takeValue(ctx, account, take("r1", 100)), { ok: false, reason: "unavailable" });
  });
  test("the entry says which owner used it, by an id that is not their email", async () => {
    const { fake, ctx, account, accountId } = await opened();
    assert.ok((await useByHand(ctx, account, { valueMinor: 100, balanceSeenMinor: seen, note: "x", by: "0123456789abcdef" })).ok);
    assert.equal(fake.entriesOf(accountId)[1]!.metadata["by"], "0123456789abcdef");
  });
  test("the same words twice at once take once", async () => {
    const { fake, ctx, account, accountId } = await opened();
    fake.gap = FakeStripeLedger.tick;
    const input = { valueMinor: 10000, balanceSeenMinor: seen, note: "x" };
    const results = await Promise.all([useByHand(ctx, account, input), useByHand(ctx, account, input)]);
    fake.gap = async () => {};
    assert.equal(fake.balanceOf(accountId), FACE - 10000);
    assert.equal(results.filter((r) => r.ok).length, 2 - results.filter((r) => !r.ok).length);
    assert.ok(fake.entriesOf(accountId).filter((e) => e.metadata["kind"] === "owner").length === 1, "one owner entry, the key made the two writes one");
  });
  test("a changed balance, too much, bad input and an unreadable ledger are refused", async () => {
    const { fake, ctx, account, accountId } = await opened();
    assert.deepEqual(await useByHand(ctx, account, { valueMinor: 100, balanceSeenMinor: seen - 1, note: "x" }), { ok: false, reason: "changed" });
    assert.deepEqual(await useByHand(ctx, account, { valueMinor: seen + 1, balanceSeenMinor: seen, note: "x" }), { ok: false, reason: "insufficient" });
    assert.deepEqual(await useByHand(ctx, account, { valueMinor: 0, balanceSeenMinor: seen, note: "x" }), { ok: false, reason: "unavailable" });
    fake.failNext("entries");
    assert.deepEqual(await useByHand(ctx, account, { valueMinor: 100, balanceSeenMinor: seen, note: "x" }), { ok: false, reason: "unavailable" });
    assert.equal(fake.balanceOf(accountId), FACE);
  });
  test("a booking that took value in between wins: the owner's use is refused as changed", async () => {
    const { ctx, account } = await opened();
    await takeValue(ctx, account, take("r1", 100));
    assert.deepEqual(await useByHand(ctx, account, { valueMinor: 100, balanceSeenMinor: seen, note: "x" }), { ok: false, reason: "changed" });
  });
  test("a lost answer is refused and the use is undone", async () => {
    const { fake, ctx, account, accountId } = await opened();
    fake.dropAnswers(1);
    assert.deepEqual(await useByHand(ctx, account, { valueMinor: 10000, balanceSeenMinor: seen, note: "x" }), { ok: false, reason: "unavailable" });
    assert.equal(fake.balanceOf(accountId), FACE);
  });
  test("the same use again after the balance returned to the same figure takes again, inside the day the key is remembered", async () => {
    const { fake, ctx, account, accountId } = await opened();
    const input = { valueMinor: 10000, balanceSeenMinor: seen, note: "x" };
    assert.ok((await useByHand(ctx, account, input)).ok);
    fake.dashboardEntry(accountId, 10000);
    assert.equal(fake.balanceOf(accountId), FACE);
    assert.ok((await useByHand(ctx, account, input)).ok);
    assert.equal(fake.balanceOf(accountId), FACE - 10000, "the second use is a real one, not an echo of the first");
  });
  test("a use that was given back can be asked for again and is really taken", async () => {
    const { fake, ctx, account, accountId } = await opened();
    fake.dropAnswers(1);
    const input = { valueMinor: 10000, balanceSeenMinor: seen, note: "x" };
    assert.equal((await useByHand(ctx, account, input)).ok, false);
    assert.ok((await useByHand(ctx, account, input)).ok);
    assert.equal(fake.balanceOf(accountId), FACE - 10000);
  });
  test("the owner's use and a booking race for the last of it: at most one stands", async () => {
    const { fake, ctx, account, accountId } = await opened({ faceMinor: 10000, openingMinor: 10000 });
    fake.gap = FakeStripeLedger.tick;
    const [owner, booking] = await Promise.all([useByHand(ctx, account, { valueMinor: 10000, balanceSeenMinor: 10000, note: "x" }), takeValue(ctx, account, take("r1", 10000))]);
    fake.gap = async () => {};
    const stood = [owner.ok, booking.ok].filter(Boolean).length;
    assert.ok(stood <= 1);
    assert.equal(fake.balanceOf(accountId), 10000 - 10000 * stood);
  });
});

describe("the shipped Worker never imports the test ledger", () => {
  test("no non-test file under worker/ or src/ names it", () => {
    const hits: string[] = [];
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.(ts|tsx|mjs)$/.test(name) && !name.endsWith(".test.ts") && !name.endsWith("fake-stripe-ledger.ts") && readFileSync(path, "utf8").includes("fake-stripe-ledger")) hits.push(path);
      }
    };
    walk(join(import.meta.dirname, ".."));
    walk(join(import.meta.dirname, "..", "..", "src"));
    assert.deepEqual(hits, []);
  });
  test("redemption.ts and the ledger client log nothing themselves", () => {
    for (const file of ["redemption.ts", "../payments/stripe-ledger.ts"]) assert.doesNotMatch(readFileSync(join(import.meta.dirname, file), "utf8"), /console\.|\blog\(/, file);
  });
});

void ({} as Account);

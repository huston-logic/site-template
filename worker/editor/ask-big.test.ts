// Build it for me (design 2026-12-13-edit-mode-big-asks-design.md, B9) with the mock runner (the real one is big-runner.test.ts): off means 404 and nothing shown; on, the say-back
// offers a preview, the progress lines run, the preview link is checked, Accept and Drop work, and the month's count is taken and given
// back. The fake KV is strict: a second write to one key in a request fails the test. No network, no real runner.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { AskAnswer, BigAnswer } from "./edit-mode/ask/contract.ts";
import { ASK_MARKER, SIZE_TOOL } from "./edit-mode/ask/contract.ts";
import { ASK_SCRIPT } from "./edit-mode/ask-script.ts";
import { BIG_BUILD_SCRIPT } from "./edit-mode/layers/big-build.ts";
import { EDIT_SCRIPT } from "./edit-mode/script.ts";
import { MOCK_HEAD, MOCK_PREVIEW_URL, mockRunner, safePreviewUrl, type BigStatus, type MockRunner } from "./edit-mode/ask/big-build.ts";
import { accessToken, makeOwnerRig, RIG_SITE, toolReply, type OwnerRig } from "./edit-mode-rig.ts";
import { seedFiles } from "./test-support.ts";

const pagesOf = (): Record<string, string> => Object.fromEntries(Object.entries(seedFiles()).filter(([path]) => path.startsWith("src/content/pages/")));
const headers = async (extra: Record<string, string> = {}) => ({ "Cf-Access-Jwt-Assertion": await accessToken(), ...extra });
async function post<T>(r: OwnerRig, path: string, body: unknown, owner = true): Promise<{ status: number; body: T }> {
  const response = await r.handle(new Request(`${RIG_SITE}${path}`, { method: "POST", headers: owner ? await headers({ origin: RIG_SITE, "content-type": "application/json" }) : { origin: RIG_SITE, "content-type": "application/json" }, body: JSON.stringify(body) }));
  return { status: response.status, body: (await response.json().catch(() => null)) as T };
}
async function get<T>(r: OwnerRig, path: string, owner = true): Promise<{ status: number; body: T }> {
  const response = await r.handle(new Request(`${RIG_SITE}${path}`, { headers: owner ? await headers() : {} }));
  return { status: response.status, body: (await response.json().catch(() => null)) as T };
}
const bigAsk = async (r: OwnerRig) => {
  r.queue.push(() => toolReply(SIZE_TOOL, { size: "big", understood: ["You want a pricing calculator."], needs: "A new calculator section.", pages: [], photos: [] }));
  r.clock.advance(61_000);
  return post<AskAnswer>(r, "/owner/edit/ask", { page: "/", block: null, ask: "add a pricing calculator with my own design" });
};
const rig = (perMonth: number, runner?: MockRunner, selfServe = false) =>
  makeOwnerRig(pagesOf(), { ai: { bigAsks: { perMonth, selfServe } }, strictKv: true, ...(runner ? { bigRunner: runner } : {}) });
const start = (r: OwnerRig) => post<BigAnswer>(r, "/owner/edit/ask/big/start", {});
const status = (r: OwnerRig) => get<BigAnswer>(r, "/owner/edit/ask/big/status");

test("off (perMonth 0): the say-back carries no allowance and every big route is a 404", async () => {
  const r = await rig(0, mockRunner());
  const said = await bigAsk(r);
  assert.equal(said.body.outcome, "big");
  assert.equal(said.body.bigBuild, undefined);
  assert.equal((await start(r)).status, 404);
  assert.equal((await status(r)).status, 404);
  assert.equal((await post(r, "/owner/edit/ask/big/accept", { head: MOCK_HEAD })).status, 404);
  assert.equal((await post(r, "/owner/edit/ask/big/drop", {})).status, 404);
  assert.equal(r.big?.calls.length, 0);
  // The editor script has no boot flag for it.
  const script = await (await r.handle(new Request(`${RIG_SITE}/owner/edit/editor.js`, { headers: await headers() }))).text();
  assert.doesNotMatch(script, /"big":true/);
  // And none of its code: the script is the ask box's own, word for word.
  assert.equal(script.split("\n").slice(1).join("\n"), EDIT_SCRIPT.replace(ASK_MARKER + "\n", ASK_SCRIPT + "\n"));
  assert.doesNotMatch(script, /ask\/big|Build it for me|bigpanel|bigruns/);
  // Nor does a state answer mention a build.
  const state = await get<{ ask: Record<string, unknown> }>(r, "/owner/edit/status");
  assert.equal("build" in state.body.ask, false);
  assert.equal(said.body.message, "This needs Huston Logic to build.");
});

test("on, and the site's GitHub setup is not there: nothing is offered, start is refused with nothing counted, and the screen is told", async () => {
  const runner = mockRunner({ notReady: true });
  const r = await rig(2, runner);
  const said = await bigAsk(r);
  assert.equal(said.body.message, "This needs Huston Logic to build.");
  assert.equal("bigBuild" in said.body, false);
  const refused = await start(r);
  assert.equal(refused.status, 409);
  assert.equal(refused.body.gone, true);
  assert.deepEqual(runner.calls, []);
  runner.setup.there = true;
  assert.equal((await bigAsk(r)).body.bigBuild?.left, 2);
});

test("on without a runner (the editor's GitHub settings or the preview address missing): the routes are 404 and nothing is offered", async () => {
  const r = await rig(2);
  const said = await bigAsk(r);
  assert.equal(said.body.bigBuild, undefined);
  assert.equal((await start(r)).status, 404);
  assert.equal((await status(r)).status, 404);
});

test("on: the big say-back offers the allowance, and start, status, ready and accept walk the progress lines", async () => {
  const runner = mockRunner();
  const r = await rig(2, runner);
  const said = await bigAsk(r);
  assert.deepEqual({ ...said.body.bigBuild, renews: "x" }, { perMonth: 2, left: 2, renews: "x" });
  const script = await (await r.handle(new Request(`${RIG_SITE}/owner/edit/editor.js`, { headers: await headers() }))).text();
  assert.match(script, /"big":true/);
  assert.equal(script.split("\n").slice(1).join("\n"), EDIT_SCRIPT.replace(ASK_MARKER + "\n", () => ASK_SCRIPT + "\n" + BIG_BUILD_SCRIPT));

  const started = await start(r);
  assert.equal(started.status, 200);
  assert.equal(started.body.state, "queued");
  assert.equal(started.body.message, "Queued");
  assert.deepEqual({ ...started.body.bigBuild, renews: "x" }, { perMonth: 2, left: 1, renews: "x" });
  // The owner's words went to the runner as data.
  assert.equal(runner.started[0]?.ask, "add a pricing calculator with my own design");
  assert.deepEqual(runner.started[0]?.understood, ["You want a pricing calculator."]);
  assert.equal(runner.started[0]?.needs, "A new calculator section.");
  assert.equal(runner.started[0]?.page, "/");

  assert.deepEqual([(await status(r)).body.message, (await status(r)).body.message], ["Building", "Checks running"]);
  const ready = await status(r);
  assert.equal(ready.body.state, "ready");
  assert.equal(ready.body.message, "Ready: open the preview");
  assert.equal(ready.body.previewUrl, MOCK_PREVIEW_URL);

  const accepted = await post<BigAnswer>(r, "/owner/edit/ask/big/accept", { head: MOCK_HEAD });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.message, "Sent to Huston Logic for a final look");
  assert.ok(runner.calls.some((call) => call.startsWith("accept:")));
  // Nothing is left to accept, and a second start is allowed (one left).
  assert.equal((await post(r, "/owner/edit/ask/big/accept", { head: MOCK_HEAD })).status, 400);
  assert.equal((await status(r)).body.state, "none");
});

test("Accept says it goes live once every check passes only when selfServe is on", async () => {
  const r = await rig(2, mockRunner({ script: [{ state: "ready", previewUrl: MOCK_PREVIEW_URL }] }), true);
  await bigAsk(r);
  await start(r);
  await status(r);
  const accepted = await post<BigAnswer>(r, "/owner/edit/ask/big/accept", { head: MOCK_HEAD });
  assert.equal(accepted.body.message, "Will go live once every check passes");
});

test("Accept before the build is ready is refused, and Drop works at any point", async () => {
  const runner = mockRunner();
  const r = await rig(2, runner);
  await bigAsk(r);
  await start(r);
  assert.equal((await post(r, "/owner/edit/ask/big/accept", { head: MOCK_HEAD })).status, 409);
  const dropped = await post<BigAnswer>(r, "/owner/edit/ask/big/drop", {});
  assert.equal(dropped.status, 200);
  assert.equal(dropped.body.message, "Dropped. Nothing changed on your site.");
  assert.ok(runner.calls.some((call) => call.startsWith("drop:")));
  assert.equal((await post(r, "/owner/edit/ask/big/drop", {})).status, 400);
});

test("only an https preview link is shown; anything else ends the build as failed and gives the count back", async () => {
  for (const bad of ["http://preview.example.test/x", "javascript:alert(1)", "https://user:pw@preview.example.test/x", "https://preview.example.test/a b", undefined]) {
    const runner = mockRunner({ script: [{ state: "ready", ...(bad === undefined ? {} : { previewUrl: bad }) }] });
    const r = await rig(2, runner);
    await bigAsk(r);
    assert.equal((await start(r)).body.bigBuild?.left, 1);
    const found = await status(r);
    assert.equal(found.body.state, "failed", String(bad));
    assert.equal(found.body.previewUrl, undefined);
    assert.equal(found.body.message, "Couldn't finish. Nothing changed and it wasn't counted.");
    assert.equal(found.body.bigBuild?.left, 2);
    assert.ok(runner.calls.some((call) => call.startsWith("drop:")));
  }
  assert.equal(safePreviewUrl("https://preview.example.test/x"), "https://preview.example.test/x");
  assert.equal(safePreviewUrl("https://localhost/x"), null);
});

test("the month's count: taken at start, refused at the limit, given back when the runner fails before ready, kept after ready", async () => {
  const runner = mockRunner({ script: [{ state: "failed" }] });
  const r = await rig(1, runner);
  await bigAsk(r);
  assert.equal((await start(r)).body.bigBuild?.left, 0);
  const failed = await status(r);
  assert.equal(failed.body.state, "failed");
  assert.equal(failed.body.bigBuild?.left, 1);
  // Given back, so the owner can start again; this one reaches ready and is accepted, and the count stays taken.
  const again = await bigAsk(r);
  assert.equal(again.body.bigBuild?.left, 1);
  runner.script([{ state: "ready", previewUrl: MOCK_PREVIEW_URL }]);
  assert.equal((await start(r)).status, 200);
  assert.equal((await status(r)).body.state, "ready");
  assert.equal((await post<BigAnswer>(r, "/owner/edit/ask/big/accept", { head: MOCK_HEAD })).body.bigBuild?.left, 0);
  const third = await bigAsk(r);
  assert.deepEqual({ ...third.body.bigBuild, renews: "x" }, { perMonth: 1, left: 0, renews: "x" });
  assert.match(third.body.bigBuild?.renews ?? "", /^[A-Z][a-z]+ 1$/);
  const refused = await start(r);
  assert.equal(refused.status, 429);
  assert.match(refused.body.message, /^You have used this month's build\. It renews on [A-Z][a-z]+ 1\.$/);
  assert.equal(runner.calls.filter((call) => call === "start").length, 2);
});

test("starts have a monthly limit of their own that a failed build does not give back, two above the month's builds", async () => {
  const runner = mockRunner({ script: [{ state: "failed" }] });
  const r = await rig(1, runner);
  for (const left of [1, 1, 0]) {
    await bigAsk(r);
    assert.equal((await start(r)).status, 200);
    const failed = await status(r);
    assert.equal(failed.body.message, "Couldn't finish. Nothing changed and it wasn't counted.");
    assert.equal(failed.body.bigBuild?.left, left);
  }
  const said = await bigAsk(r);
  const line = /^3 builds were started this month, and that is the most, even when some couldn't finish\. You can start one again on [A-Z][a-z]+ 1\. Until then, use Send to a person\.$/;
  assert.match(said.body.bigBuild?.stopped ?? "", line);
  const refused = await start(r);
  assert.equal(refused.status, 429);
  assert.match(refused.body.message, line);
  assert.equal(runner.started.length, 3);
  // The next month starts again.
  r.clock.advance(32 * 86_400_000);
  assert.deepEqual({ ...(await bigAsk(r)).body.bigBuild, renews: "x" }, { perMonth: 1, left: 1, renews: "x" });
});

test("when failed builds leave fewer starts than builds, the offer is told so: it is not 'the last of your 2'", async () => {
  const r = await rig(2, mockRunner({ script: [{ state: "failed" }] }));
  const seen: unknown[] = [];
  for (let i = 0; i < 4; i += 1) {
    const { renews: _renews, ...rest } = (await bigAsk(r)).body.bigBuild ?? { renews: "" };
    seen.push(rest);
    await start(r);
    await status(r);
  }
  assert.deepEqual(seen, [{ perMonth: 2, left: 2 }, { perMonth: 2, left: 2 }, { perMonth: 2, left: 2 }, { perMonth: 2, left: 1, fewer: true }]);
  assert.equal((await bigAsk(r)).body.bigBuild?.fewer, undefined);
});

test("a start the runner refuses costs nothing and keeps the write-up to send", async () => {
  const r = await rig(2, mockRunner({ failStart: true }));
  await bigAsk(r);
  const failed = await start(r);
  assert.equal(failed.status, 502);
  assert.match(failed.body.message, /wasn't counted/);
  assert.equal((await bigAsk(r)).body.bigBuild?.left, 2);
  assert.equal((await post(r, "/owner/edit/ask/send", {})).status, 200);
});

test("another owner's build in flight keeps a second from starting; one that waits for its owner does not", async () => {
  const runner = mockRunner({ script: [{ state: "building" }] });
  const r = await rig(3, runner);
  r.t.kv.store.set("bigruns", { value: JSON.stringify([{ id: "9", owner: "someone-else" }]), ttl: undefined });
  await bigAsk(r);
  const refused = await start(r);
  assert.equal(refused.status, 409);
  assert.equal(refused.body.message, "Another build on this site is still going. Try again when it is ready.");
  r.t.kv.store.set("bigruns", { value: JSON.stringify([{ id: "9", owner: "someone-else", rests: true }]), ttl: undefined });
  assert.equal((await start(r)).status, 200);
  assert.equal(JSON.parse(r.t.kv.store.get("bigruns")?.value ?? "[]").length, 2);
});

test("one build at a time, nothing to build without a big ask, and a status with no build says so", async () => {
  const r = await rig(3, mockRunner());
  assert.equal((await start(r)).status, 400);
  assert.equal((await status(r)).body.state, "none");
  await bigAsk(r);
  assert.equal((await start(r)).status, 200);
  await bigAsk(r);
  assert.equal((await start(r)).status, 409);
});

test("a failure after ready is not given back; a runner that throws on status leaves the build as it was", async () => {
  const states: BigStatus[] = [{ state: "ready", previewUrl: MOCK_PREVIEW_URL }];
  const runner = mockRunner({ script: states });
  const r = await rig(2, runner);
  await bigAsk(r);
  await start(r);
  assert.equal((await status(r)).body.state, "ready");
  runner.script([{ state: "failed" }]);
  const after = await status(r);
  assert.equal(after.body.state, "failed");
  assert.equal(after.body.bigBuild?.left, 1);
  const broken = await rig(2, { ...mockRunner(), status: async () => { throw new Error("down"); } });
  await bigAsk(broken);
  await start(broken);
  assert.equal((await status(broken)).status, 502);
});

test("every big route needs the owner's sign-in and the site's own origin", async () => {
  const r = await rig(2, mockRunner());
  await bigAsk(r);
  const anon = await r.handle(new Request(`${RIG_SITE}/owner/edit/ask/big/start`, { method: "POST", headers: { origin: RIG_SITE, "content-type": "application/json" }, body: "{}" }));
  assert.notEqual(anon.status, 200);
  const anonStatus = await r.handle(new Request(`${RIG_SITE}/owner/edit/ask/big/status`));
  assert.notEqual(anonStatus.status, 200);
  const elsewhere = await r.handle(new Request(`${RIG_SITE}/owner/edit/ask/big/start`, { method: "POST", headers: await headers({ origin: "https://other.example.test", "content-type": "application/json" }), body: "{}" }));
  assert.equal(elsewhere.status, 403);
  assert.equal(r.big?.calls.length, 0);
  assert.equal((await r.handle(new Request(`${RIG_SITE}/owner/edit/ask/big/start`, { headers: await headers() }))).status, 405);
  assert.equal((await r.handle(new Request(`${RIG_SITE}/owner/edit/ask/big/nothing`, { headers: await headers() }))).status, 404);
});

test("a HEAD on the status route never asks the runner and changes nothing", async () => {
  const runner = mockRunner();
  const r = await rig(2, runner);
  await bigAsk(r);
  await start(r);
  const before = runner.calls.length;
  const response = await r.handle(new Request(`${RIG_SITE}/owner/edit/ask/big/status`, { method: "HEAD", headers: await headers() }));
  assert.equal(response.status, 200);
  assert.equal(runner.calls.length, before);
});

test("accept and drop are safe to repeat in the runner", async () => {
  const runner = mockRunner();
  const first = await runner.start({ owner: { email: "a@example.test" } as never, page: "/", ask: "x", understood: [], needs: "" });
  await runner.accept(first.id);
  await runner.accept(first.id);
  await runner.drop(first.id);
  const failing = mockRunner({ failAct: true });
  await assert.rejects(failing.accept("x"));
});

test("a KV write that fails after the runner accepted answers try again, and the retry succeeds", async () => {
  const runner = mockRunner({ script: [{ state: "ready", previewUrl: MOCK_PREVIEW_URL }] });
  const r = await rig(2, runner);
  await bigAsk(r);
  await start(r);
  await status(r);
  const kv = r.t.kv;
  const real = kv.put.bind(kv);
  kv.put = async () => { throw new Error("KV down"); };
  const refused = await post<BigAnswer>(r, "/owner/edit/ask/big/accept", { head: MOCK_HEAD });
  assert.equal(refused.status, 503);
  assert.match(refused.body.message, /Try again/);
  kv.put = real;
  const retried = await post<BigAnswer>(r, "/owner/edit/ask/big/accept", { head: MOCK_HEAD });
  assert.equal(retried.status, 200);
  assert.equal(runner.calls.filter((call) => call.startsWith("accept:")).length, 2);
});

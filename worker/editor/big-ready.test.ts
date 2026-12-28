// Build it for me waits for the site's GitHub setup (ask/big-ready.ts): what counts as proof, how long an answer is kept and carried over
// a new commit, that an error is never taken for an answer, and what the owner gets while it is not there. The fake KV is strict. No
// network, no real GitHub.
import assert from "node:assert/strict";
import { test } from "node:test";
import { BUILD_WORKFLOW, createBigReady, READY_KEY, REVIEW_WORKFLOW } from "./edit-mode/ask/big-ready.ts";
import { BIG_LABELS, createBigRunner } from "./edit-mode/ask/big-runner.ts";
import { createBigDesk } from "./edit-mode/ask/big-build.ts";
import { SIZE_TOOL, type AskAnswer, type BigAnswer } from "./edit-mode/ask/contract.ts";
import { accessToken, makeOwnerRig, RIG_SITE, toolReply } from "./edit-mode-rig.ts";
import { FakeGitHub } from "./fake-github.ts";
import type { GitHub } from "./github.ts";
import { FakeKv, seedFiles } from "./test-support.ts";

function counted(real: FakeGitHub): { github: GitHub; calls: string[] } {
  const calls: string[] = [];
  const github = new Proxy(real, {
    get(target, name) {
      const value: unknown = Reflect.get(target, name, target);
      return typeof value !== "function" ? value : (...args: unknown[]) => (calls.push(String(name)), (value as (...given: unknown[]) => unknown).apply(target, args));
    },
  });
  return { github, calls };
}

function site(review = true, scope = false) {
  const real = new FakeGitHub({ "README.md": "x" });
  const { github, calls } = counted(real);
  const kv = new FakeKv();
  kv.strict = true;
  const at = { value: new Date("2026-12-27T12:00:00Z") };
  const desk = createBigReady({ github, now: () => at.value, review, scope });
  const store = kv.asNamespace() as never;
  return {
    real, calls, kv, at,
    known: () => (kv.resetRequest(), (calls.length = 0), desk.known(store)),
    fresh: () => (kv.resetRequest(), (calls.length = 0), desk.fresh(store)),
    lost: () => (kv.resetRequest(), desk.lost(store)),
    later: (minutes: number) => void (at.value = new Date(at.value.getTime() + minutes * 60_000)),
  };
}

test("ready is both workflows on main, filled in, and the newest proof by GitHub's own workflows green", async () => {
  const s = site();
  assert.equal(await s.fresh(), false);
  assert.deepEqual(s.calls, ["headOfMain", "fileAt"], "a site with no workflow costs two calls");
  s.real.proveBuilds();
  assert.equal(await s.fresh(), true);
  assert.deepEqual(s.calls, ["headOfMain", "fileAt", "checkRuns", "fileAt"]);

  // Run again by hand at the same commit: the newest one counts, in whatever order GitHub lists them.
  s.real.proveBuilds({ conclusion: "failure" });
  assert.equal(await s.fresh(), false);
  s.real.proveBuilds({ id: 9 });
  s.real.proveBuilds({ id: 3, conclusion: "failure" });
  assert.equal(await s.fresh(), true);
  for (const over of [{ app: "someone-else" }, { app: undefined }, { conclusion: "cancelled" }, { conclusion: "skipped" }, { conclusion: "neutral" }]) {
    const t = site();
    t.real.setChecks(t.real.proveBuilds(over), [{ name: "big-ask-ready", status: "completed", conclusion: "success", id: 1, app: "github-actions", ...over }]);
    assert.equal(await t.fresh(), false, JSON.stringify(over));
  }

  // A value left to fill in, in either file. Without the design review among its checks a site needs only the first.
  for (const [path, review, ready] of [[BUILD_WORKFLOW, true, false], [REVIEW_WORKFLOW, true, false], [REVIEW_WORKFLOW, false, true]] as const) {
    const t = site(review);
    t.real.proveBuilds();
    t.real.commitToMain({ [path]: "uses: example/action@[[SHA]]\n" });
    t.real.proveBuilds();
    assert.equal(await t.fresh(), ready, `${path} ${review}`);
  }
});

test("where Accept puts a build live by itself, the job big-ask-scope must be in ci.yml too", async () => {
  for (const [text, ready] of [["jobs:\n  check:\n    runs-on: x\n", false], ["# big-ask-scope: later\njobs:\n  other:\n    name: big-ask-scope\n", false], ["jobs:\n  big-ask-scope: # the fence\n    runs-on: x\n", true]] as const) {
    for (const scope of [true, false]) {
      const s = site(true, scope);
      s.real.proveBuilds();
      s.real.commitToMain({ ".github/workflows/ci.yml": text });
      s.real.proveBuilds();
      assert.equal(await s.fresh(), ready || !scope, `${text} ${scope}`);
    }
  }
});

test("an answer is kept for 10 minutes, then looked up again", async () => {
  const s = site();
  assert.equal(await s.known(), false);
  s.real.proveBuilds();
  s.later(9);
  assert.equal(await s.known(), false);
  assert.deepEqual(s.calls, []);
  s.later(1);
  assert.equal(await s.known(), true);
  s.later(5);
  assert.equal(await s.known(), true);
  assert.deepEqual(s.calls, []);
});

test("a new commit on main carries ready for 30 minutes while its proof is not in, and a failed proof ends it at once", async () => {
  const s = site();
  s.real.proveBuilds();
  assert.equal(await s.known(), true);
  s.later(60);
  s.real.commitToMain({ "README.md": "y" });
  assert.equal(await s.known(), true, "no check yet");
  s.later(20);
  s.real.proveBuilds({ status: "in_progress", conclusion: null });
  assert.equal(await s.known(), true, "still running");
  s.later(10);
  assert.equal(await s.known(), false, "30 minutes from first seeing this commit");
  s.later(10);
  assert.equal(await s.known(), false);
  // The next commit has nothing to carry, and a green proof is enough by itself.
  s.real.commitToMain({ "README.md": "z" });
  assert.equal(await s.fresh(), false);
  s.real.proveBuilds();
  assert.equal(await s.fresh(), true);
  s.real.commitToMain({ "README.md": "w" });
  s.real.proveBuilds({ conclusion: "failure" });
  assert.equal(await s.fresh(), false);
  // Switched off (the job is skipped) is an answer, not a wait: nothing is carried.
  const off = site();
  off.real.proveBuilds();
  assert.equal(await off.fresh(), true);
  off.real.commitToMain({ "README.md": "y" });
  off.real.proveBuilds({ conclusion: "skipped" });
  assert.equal(await off.fresh(), false);
  // A site that never was ready is not carried.
  const t = site();
  t.real.proveBuilds({ status: "queued", conclusion: null });
  assert.equal(await t.fresh(), false);
});

test("a proof that turned out wrong is not believed again: only a newer green one is", async () => {
  const s = site();
  s.real.proveBuilds();
  assert.equal(await s.fresh(), true);
  await s.lost();
  assert.equal(await s.known(), false);
  s.later(60);
  assert.equal(await s.known(), false, "the same green run does not bring it back");
  assert.equal(await s.fresh(), false);
  // Nor does a new commit while its own proof is not in, a red one, or an older green one.
  s.real.commitToMain({ "README.md": "y" });
  assert.equal(await s.fresh(), false);
  s.real.proveBuilds({ conclusion: "failure" });
  assert.equal(await s.fresh(), false);
  s.real.setChecks((await s.real.headOfMain()).commit, [{ name: "big-ask-ready", status: "completed", conclusion: "success", app: "github-actions", id: 1 }]);
  assert.equal(await s.fresh(), false);
  s.real.proveBuilds();
  assert.equal(await s.fresh(), true, "run again after the fix");
  // Carried over a new commit when the build was lost: the run that was trusted is the one remembered.
  s.real.commitToMain({ "README.md": "z" });
  assert.equal(await s.fresh(), true);
  await s.lost();
  assert.equal(await s.fresh(), false);
  s.real.proveBuilds();
  assert.equal(await s.fresh(), true);
});

test("an error from GitHub is not ready for this answer only, and the stored answer is not touched", async () => {
  const s = site();
  s.real.proveBuilds();
  assert.equal(await s.known(), true);
  const before = s.kv.store.get(READY_KEY)?.value;
  const real = s.real.checkRuns.bind(s.real);
  s.real.checkRuns = async () => { throw new Error("down"); };
  s.later(10);
  assert.equal(await s.known(), false);
  assert.equal(s.kv.store.get(READY_KEY)?.value, before);
  s.real.checkRuns = real;
  assert.equal(await s.known(), true, "the next question asks again");
});

const headers = async () => ({ "Cf-Access-Jwt-Assertion": await accessToken(), origin: RIG_SITE, "content-type": "application/json" });

/** The owner's own routes, with the real runner on the fake GitHub. */
async function ownerRig() {
  let calls: string[] = [];
  let desk: ReturnType<typeof createBigDesk>;
  const r = await makeOwnerRig(Object.fromEntries(Object.entries(seedFiles()).filter(([path]) => path.startsWith("src/content/pages/"))), {
    ai: { bigAsks: { perMonth: 2 } },
    strictKv: true,
    bigRunner: (t) => {
      const seen = counted(t.github);
      calls = seen.calls;
      const runner = createBigRunner({ github: seen.github, config: t.config, kv: t.kv.asNamespace(), now: () => t.now.value, selfServe: false, fetch: (async () => new Response(null, { status: 404 })) as unknown as typeof fetch });
      desk = createBigDesk({ kv: t.kv.asNamespace(), runner, settings: { perMonth: 2, selfServe: false }, timeZone: "UTC", now: () => t.now.value });
      return runner;
    },
  });
  const send = async <T = BigAnswer>(method: "GET" | "POST", path: string, body?: unknown): Promise<{ status: number; body: T }> => {
    const response = await r.handle(new Request(`${RIG_SITE}/owner/edit/${path}`, { method, headers: await headers(), ...(method === "POST" ? { body: JSON.stringify(body ?? {}) } : {}) }));
    return { status: response.status, body: (await response.json()) as T };
  };
  return {
    r, calls, send,
    ask: () => {
      r.queue.push(() => toolReply(SIZE_TOOL, { size: "big", understood: ["You want your prices as cards."], needs: "A new section.", pages: [], photos: [] }));
      r.clock.advance(61_000);
      return send<AskAnswer>("POST", "ask", { page: "/", block: null, ask: "a section that shows my prices as cards" });
    },
    tick: async () => (r.t.kv.resetRequest(), desk?.advance()),
    later: (minutes: number) => void (r.t.now.value = new Date(r.t.now.value.getTime() + minutes * 60_000)),
  };
}

test("GitHub not set up: a big ask goes to a person as if builds were off, and nothing can be started or counted", async () => {
  const o = await ownerRig();
  const said = await o.ask();
  assert.equal(said.body.outcome, "big");
  assert.equal(said.body.message, "This needs Huston Logic to build.");
  assert.equal("bigBuild" in said.body, false);
  const state = await o.send<{ ask: Record<string, unknown> }>("GET", "status");
  assert.equal(state.body.ask.build, null);
  assert.equal("bigBuild" in state.body.ask, false);

  const refused = await o.send("POST", "ask/big/start");
  assert.equal(refused.status, 409);
  assert.deepEqual(refused.body, { ok: false, gone: true, message: "Builds aren't available on this site right now. Nothing was counted. Use Send to a person instead." });
  assert.equal(o.r.t.github.issues.length, 0);
  assert.equal([...o.r.t.kv.store.keys()].some((key) => /^big(?:count|run|build)/.test(key)), false);
  // The way to a person it names still works: the write-up is still held.
  assert.equal((await o.send("POST", "ask/send", {})).status, 200);
});

test("the offer appears by itself once the setup is there, and start looks again rather than trust the stored answer", async () => {
  const o = await ownerRig();
  await o.ask();
  o.r.t.github.proveBuilds();
  o.later(10);
  const said = await o.ask();
  assert.equal(said.body.message, "This needs something new built for your site.");
  assert.equal(said.body.bigBuild?.left, 2);

  // Switched off on GitHub's side a moment later: the stored answer still says ready.
  o.r.t.github.proveBuilds({ conclusion: "failure" });
  assert.equal((await o.send("POST", "ask/big/start")).body.gone, true);
  assert.equal(o.r.t.github.issues.length, 0);
  assert.equal("bigBuild" in (await o.ask()).body, false, "and the offer is gone for the next ask too");

  o.r.t.github.proveBuilds();
  const started = await o.send("POST", "ask/big/start");
  assert.equal(started.status, 200, started.body.message);
  assert.equal(started.body.bigBuild?.left, 1);
});

test("a build already going is never stranded: the timer, status and drop ask nothing about the setup", async () => {
  const o = await ownerRig();
  const head = o.r.t.github.proveBuilds();
  await o.ask();
  assert.equal((await o.send("POST", "ask/big/start")).status, 200);
  await o.r.t.github.addLabels(o.r.t.github.issues[0].number, [BIG_LABELS.running]);
  o.r.t.github.setChecks(head, []);
  o.later(45);
  o.calls.length = 0;
  await o.tick();
  assert.deepEqual(o.calls, ["getIssue"]);
  assert.equal((await o.send("GET", "ask/big/status")).body.state, "building");
  assert.equal((await o.send("POST", "ask/big/drop")).body.message, "Dropped. Nothing changed on your site.");
  assert.equal(o.calls.includes("headOfMain") || o.calls.includes("checkRuns"), false);
});

test("a build GitHub never picks up ends after 10 minutes, isn't counted, and takes the offer away", async () => {
  const o = await ownerRig();
  o.r.t.github.proveBuilds();
  await o.ask();
  await o.send("POST", "ask/big/start");
  const issue = o.r.t.github.issues[0];
  o.later(10);
  await o.tick();
  assert.equal(issue.state, "open");
  o.later(1);
  await o.tick();
  assert.equal(issue.state, "closed");
  const found = await o.send<{ ask: { build: { message: string } } }>("GET", "status");
  assert.equal(found.body.ask.build.message, "Couldn't finish. Nothing changed and it wasn't counted.");
  assert.deepEqual(JSON.parse(o.r.t.kv.store.get(`bigbuild:${issue.number}`)?.value ?? "{}").reasons, ["GitHub did not start the build. Check the variables BIG_ASKS and EDITOR_BOT_LOGIN and that big-ask.yml is on main. Then run big-ask-ready under Actions: the offer stays hidden until it passes again."]);
  assert.equal((await o.send("GET", "ask/big/status")).body.bigBuild?.left, 2);
  assert.equal("bigBuild" in (await o.ask()).body, false);
  // Nor 10 minutes later, on the same proof; a newer green one brings it back.
  o.later(11);
  assert.equal("bigBuild" in (await o.ask()).body, false);
  assert.equal((await o.send("POST", "ask/big/start")).body.gone, true);
  o.r.t.github.proveBuilds();
  o.later(11);
  assert.equal((await o.ask()).body.bigBuild?.left, 2);
});

test("a build that waits behind one dropped while it was being written is given its turn", async () => {
  const o = await ownerRig();
  o.r.t.github.proveBuilds();
  await o.ask();
  await o.send("POST", "ask/big/start");
  await o.r.t.github.addLabels(o.r.t.github.issues[0].number, [BIG_LABELS.running]);
  await o.send("POST", "ask/big/drop");
  await o.ask();
  assert.equal((await o.send("POST", "ask/big/start")).status, 200);
  o.later(20);
  await o.tick();
  assert.equal(o.r.t.github.issues[1].state, "open");
});

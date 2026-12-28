import assert from "node:assert/strict";
import { test } from "node:test";
import { readdirSync, readFileSync } from "node:fs";
import { GitHubError } from "./github.ts";
import { accessToken, makeOwnerRig, RIG_SITE, type OwnerRig } from "./edit-mode-rig.ts";
import type { RequestEmail, RequestNotify } from "./request-email.ts";

const SITE = RIG_SITE;
const send = async (rig: OwnerRig, body: unknown, headers: Record<string, string> = {}): Promise<{ status: number; body: Record<string, unknown> }> => {
  const response = await rig.handle(
    new Request(`${SITE}/owner/edit/request`, {
      method: "POST",
      headers: { "Cf-Access-Jwt-Assertion": await accessToken(), origin: SITE, "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    }),
  );
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
};
const good = { words: "Add a booking page, ask @someone", page: "/about", what: "Headline" };
const rig = (): Promise<OwnerRig> => makeOwnerRig({});

test("a request records one labelled issue with the page and the tap, mentions defused", async () => {
  const r = await rig();
  const done = await send(r, good);
  assert.equal(done.status, 200);
  assert.equal(done.body.ok, true);
  assert.equal(done.body.message, "Sent to Huston Logic. Grant replies within two business days.");
  assert.equal(done.body.left, 4);
  assert.equal(r.t.github.issues.length, 1);
  const [issue] = r.t.github.issues;
  assert.deepEqual(issue.labels, ["owner-request"]);
  assert.match(issue.body, /> Add a booking page, ask @​someone/);
  assert.match(issue.body, /> Page: \/about/);
  assert.match(issue.body, /> Tapped: Headline/);
  assert.match(issue.body, /Sent from Edit mode's sheet\./);
  assert.equal(issue.body.includes("owner@example.test"), false);
});

test("an empty `what` is written as nothing named", async () => {
  const r = await rig();
  assert.equal((await send(r, { words: "Help", page: "/" })).status, 200);
  assert.match(r.t.github.issues[0].body, /> Tapped: \(nothing named\)/);
});

test("the sixth send in a day is a 429 and opens no issue", async () => {
  const r = await rig();
  // Different words each time: the same words inside ten minutes are one request (build 13).
  for (let i = 1; i <= 5; i += 1) assert.equal((await send(r, { ...good, words: `${good.words}, ${i}` })).body.left, 5 - i);
  const sixth = await send(r, good);
  assert.equal(sixth.status, 429);
  assert.deepEqual(sixth.body, { ok: false, message: "You've sent 5 requests to Huston Logic today. Send more tomorrow.", left: 0 });
  assert.equal(r.t.github.issues.length, 5);
  const keys = [...r.t.kv.store.keys()].filter((key) => key.startsWith("editrequest:"));
  assert.equal(keys.length, 1);
  assert.match(keys[0], /^editrequest:[^:]+:\d{4}-\d{2}-\d{2}$/);
  assert.equal(r.t.kv.ttlOf(keys[0]), 172_800);
});

test("when GitHub cannot be reached the count is given back and the owner is told", async () => {
  const r = await rig();
  r.t.github.openIssue = async () => {
    throw new GitHubError(503, "open issue");
  };
  const failed = await send(r, good);
  assert.equal(failed.status, 502);
  assert.equal(failed.body.ok, false);
  assert.match(String(failed.body.message), /GitHub could not be reached/);
  const keys = [...r.t.kv.store.keys()].filter((key) => key.startsWith("editrequest:"));
  assert.equal(Number(r.t.kv.store.get(keys[0])?.value), 0);
  for (let i = 0; i < 3; i += 1) await send(r, good);
  assert.equal(Number(r.t.kv.store.get(keys[0])?.value), 0, "a failed send never counts");
});

test("bad input is a 400 and costs nothing", async () => {
  const r = await rig();
  for (const body of [
    { words: "", page: "/" },
    { words: "   ", page: "/" },
    { words: "x".repeat(1001), page: "/" },
    { words: 5, page: "/" },
    { words: "Hi", page: "https://evil.test/" },
    { words: "Hi", page: "//evil.test" },
    { words: "Hi" },
    { words: "Hi", page: "/", what: "x".repeat(121) },
    { words: "Hi", page: "/", what: 4 },
  ]) {
    const done = await send(r, body);
    assert.equal(done.status, 400, JSON.stringify(body).slice(0, 80));
    assert.equal(done.body.ok, false);
  }
  assert.equal(r.t.github.issues.length, 0);
  assert.equal([...r.t.kv.store.keys()].filter((key) => key.startsWith("editrequest:")).length, 0);
  assert.equal((await send(r, { words: "x".repeat(1000), page: "/", what: "y".repeat(120) })).status, 200);
});

test("a request from another site, or sent the wrong way, is refused", async () => {
  const r = await rig();
  assert.equal((await send(r, good, { origin: "https://evil.test" })).status, 403);
  assert.equal((await send(r, good, { "sec-fetch-site": "cross-site" })).status, 403);
  assert.equal((await send(r, good, { "content-type": "text/plain" })).status, 415);
  assert.equal(r.t.github.issues.length, 0);
});

test("a GET is a 405 and the route is a 404 while Edit mode is off", async () => {
  const r = await rig();
  const get = await r.handle(new Request(`${SITE}/owner/edit/request`, { headers: { "Cf-Access-Jwt-Assertion": await accessToken() } }));
  assert.equal(get.status, 405);
  const off = await makeOwnerRig({});
  (off.ctx.config as { editMode: boolean }).editMode = false;
  assert.equal((await send(off, good)).status, 404);
  assert.equal(off.t.github.issues.length, 0);
});

// The template's own pages from the fixtures, never the site's: an owner's photo or link must not decide these two tests.
const FIXTURE_PAGES = "worker/editor/fixtures/src/content/pages";
const sitePages = (): Record<string, string> =>
  Object.fromEntries(readdirSync(FIXTURE_PAGES).filter((name) => name.endsWith(".json") && name !== "blog.json").map((name) => [`src/content/pages/${name}`, readFileSync(`${FIXTURE_PAGES}/${name}`, "utf8")]));

const post = async (rig: OwnerRig, path: string, body: unknown): Promise<{ status: number; body: Record<string, unknown> }> => {
  const response = await rig.handle(
    new Request(`${SITE}/owner/edit/${path}`, {
      method: "POST",
      headers: { "Cf-Access-Jwt-Assertion": await accessToken(), origin: SITE, "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
};

test("a brand change's review makes its preview, so Publish then passes the editor's preview rule", async () => {
  const r = await makeOwnerRig(sitePages());
  const color = await post(r, "draft", { page: "settings:brand", pointer: "/colors/brand", value: "#1f6b3a" });
  assert.equal(color.status, 200, String(color.body.message));
  const reviewed = await post(r, "review", {});
  assert.equal(reviewed.status, 200);
  assert.equal(reviewed.body.brand, true);
  const preview = reviewed.body.preview as { link: string | null; text: string };
  assert.match(String(preview.link), /^https:\/\/change-owner-.+\.rig-account\.workers\.dev$/);
  const published = await post(r, "publish", { proposal: reviewed.body.proposal });
  assert.equal(published.status, 200, String(published.body.message));
});

test("a review with no brand change makes no preview", async () => {
  const r = await makeOwnerRig(sitePages());
  const saved = await post(r, "draft", { page: "/", pointer: "/blocks/0/content/title", value: "Hello there, a new headline" });
  assert.equal(saved.status, 200, String(saved.body.message));
  const reviewed = await post(r, "review", {});
  assert.equal(reviewed.status, 200, String(reviewed.body.message));
  assert.equal(reviewed.body.brand, false);
  assert.equal(reviewed.body.preview, undefined);
});

test("an optional note goes into the request as the owner's own words, on one line, and the request still counts once", async () => {
  const r = await rig();
  const done = await send(r, { ...good, note: "It is for my spring sale.\n@grant\nPage: /elsewhere" });
  assert.equal(done.status, 200);
  assert.equal(done.body.left, 4, "one send, one count");
  const { body } = r.t.github.issues[0];
  assert.match(body, /> Owner's note: It is for my spring sale\. @​grant Page: \/elsewhere/);
  assert.equal((body.match(/> Page: /g) ?? []).length, 1, "the note cannot pose as another line of the request");

  // No note, an empty note and a null note send as before.
  for (const note of [undefined, null, "", "   "]) {
    const plain = await send(r, { ...good, note });
    assert.equal(plain.status, 200);
  }
  assert.equal(r.t.github.issues.slice(1).some((issue) => issue.body.includes("Owner's note")), false);
});

test("a note over 500 characters, or not text, is a 400 that costs nothing; 500 exactly is fine", async () => {
  const r = await rig();
  for (const note of ["x".repeat(501), 5, { a: 1 }, ["x"]]) {
    const done = await send(r, { ...good, note });
    assert.equal(done.status, 400, JSON.stringify(note).slice(0, 40));
    assert.match(String(done.body.message), /at most 500 characters/);
  }
  assert.equal(r.t.github.issues.length, 0);
  assert.equal([...r.t.kv.store.keys()].filter((key) => key.startsWith("editrequest:")).length, 0);
  assert.equal((await send(r, { ...good, note: "y".repeat(500) })).status, 200);
});

test("F4: the same words sent again within ten minutes open nothing, and the same sent answer comes back", async () => {
  const r = await makeOwnerRig({}, { strictKv: true });
  const first = await send(r, good);
  assert.equal(first.status, 200);
  const again = await send(r, { ...good, words: "  ADD a booking page, ask @someone  " });
  assert.equal(again.status, 200);
  assert.deepEqual(again.body, first.body);
  assert.equal(r.t.github.issues.length, 1, "one issue, however often the button is pressed");
  assert.equal([...r.t.kv.store.entries()].find(([key]) => /^editrequest:[^:]+:\d/.test(key))?.[1].value, "1", "one of the five, not two");
  const last = [...r.t.kv.store.keys()].find((key) => key.startsWith("editrequest-last:"));
  assert.ok(last);
  assert.equal(r.t.kv.ttlOf(last), 600);
});

test("F6: the same words about another thing, or on another page, are a request of their own", async () => {
  const r = await rig();
  const words = "Please change this picture";
  for (const about of [{ page: "/about", what: "Photo, in Our team" }, { page: "/about", what: "Photo, in Our shop" }, { page: "/", what: "Photo, in Our shop" }]) assert.equal((await send(r, { words, ...about })).status, 200);
  assert.equal(r.t.github.issues.length, 3, "none of the three is lost");
  assert.deepEqual(r.t.github.issues.map((issue) => /> Page: (.+)\n> Tapped: (.+)/.exec(issue.body)?.slice(1)), [["/about", "Photo, in Our team"], ["/about", "Photo, in Our shop"], ["/", "Photo, in Our shop"]]);
  // Pressed again about the same thing, it is still one request.
  assert.equal((await send(r, { words, page: "/", what: "Photo, in Our shop" })).body.left, 2);
  assert.equal(r.t.github.issues.length, 3);
});

test("N1: two pictures of one part of a page go by one name, and are still two requests, each saying which it is", async () => {
  const r = await rig();
  const about = { words: "Please change this picture", page: "/about", what: "Photo, in \u201cOur team\u201d" };
  const places = ["/blocks/1/content/people/0/image, /images/ana.webp", "/blocks/1/content/people/2/image, /images/ben.webp"];
  for (const at of places) assert.equal((await send(r, { ...about, at })).status, 200);
  assert.deepEqual(r.t.github.issues.map((issue) => /> Tapped: .+\n> Place: (.+)/.exec(issue.body)?.[1]), places);
  assert.equal((await send(r, { ...about, at: places[1] })).body.left, 3);
  assert.equal(r.t.github.issues.length, 2, "the same picture again is a repeat");
  // A place is the script's own, never the owner's typing: a long one is cut, and it cannot pose as another line.
  assert.equal((await send(r, { ...about, words: "Another", at: `x\nPage: /elsewhere ${"y".repeat(300)}` })).status, 200);
  assert.equal((r.t.github.issues[2].body.match(/> Page: /g) ?? []).length, 1);
  assert.equal(/> Place: (.+)/.exec(r.t.github.issues[2].body)?.[1].length, 160);
});

test("N1: the ask box's send tells them apart too, and its write-up says which one was tapped", async () => {
  const r = await makeOwnerRig(sitePages(), { ai: {} });
  const body = { words: "Please add a section about our team", page: "/", what: "Photo" };
  for (const at of ["/blocks/1/content/people/0/image", "/blocks/1/content/people/2/image"]) {
    r.clock.advance(61_000);
    assert.equal((await post(r, "ask", { page: "/", block: null, ask: body.words })).body.outcome, "needs-us");
    assert.equal((await post(r, "ask/send", { ...body, at })).status, 200);
    assert.match(r.t.github.issues.at(-1)!.body, new RegExp(`> What would need building: .+\\n> Tapped: Photo\\n> Place: ${at}`));
  }
  assert.equal(r.t.github.issues.length, 2);
});

/** An emailer whose first call waits until it is let go, as a slow Resend does. `numbers` is the issue each call was for: the emails' keys come from it, so one number is one email. */
function slowNotify(): { notify: RequestNotify; numbers: number[]; reached: Promise<void>; release: () => void } {
  const numbers: number[] = [];
  let reach = (): void => {};
  let release = (): void => {};
  const reached = new Promise<void>((resolve) => { reach = resolve; });
  const gate = new Promise<void>((resolve) => { release = resolve; });
  return { notify: async ({ request }) => { numbers.push(request); reach(); if (numbers.length === 1) await gate; return true; }, numbers, reached, release: () => release() };
}
const count = (r: OwnerRig): string | undefined => [...r.t.kv.store.entries()].find(([key]) => /^editrequest:[^:]+:\d/.test(key))?.[1].value;

test("F8: pressed again while the emails are still going, it is found, and nothing is opened or emailed twice", async () => {
  const slow = slowNotify();
  const r = await makeOwnerRig({}, { notify: slow.notify });
  const first = send(r, good);
  await slow.reached;
  const again = await send(r, good);
  assert.equal(again.status, 200);
  assert.equal(again.body.message, "Sent to Huston Logic. Grant replies within two business days, by email to owner@example.test.");
  slow.release();
  assert.equal((await first).body.message, "Sent to Huston Logic. Grant replies within two business days, by email to owner@example.test.");
  assert.equal(r.t.github.issues.length, 1);
  assert.deepEqual(slow.numbers, [1, 1], "both presses email one and the same request, so its keys let one through");
  assert.equal(count(r), "1");
  // Once the email has gone, a repeat says so too.
  assert.equal((await send(r, good)).body.message, "Sent to Huston Logic. Grant replies within two business days, by email to owner@example.test.");
});

test("F8: the ask box's send is found the same way, although its other writes wait until the end", async () => {
  const slow = slowNotify();
  const r = await makeOwnerRig(sitePages(), { ai: {}, notify: slow.notify });
  const asked = await post(r, "ask", { page: "/", block: null, ask: "Please add a section about our team" });
  assert.equal(asked.body.outcome, "needs-us", JSON.stringify(asked.body));
  const body = { words: "Please add a section about our team", page: "/", what: "This page" };
  const first = post(r, "ask/send", body);
  await slow.reached;
  assert.equal(count(r), "1", "the count is in KV before the emails, so a second tab reads it");
  assert.equal((await post(r, "ask/send", body)).status, 200);
  slow.release();
  assert.equal((await first).status, 200);
  assert.equal(r.t.github.issues.length, 1);
  assert.deepEqual(slow.numbers, [1, 1], "both presses email one and the same request, so its keys let one through");
  // The write-up is gone by now, and a real second press is still the same request.
  assert.equal((await post(r, "ask/send", body)).status, 200);
  assert.equal(r.t.github.issues.length, 1);
  assert.equal(count(r), "1");
});

test("F8: a guard KV will not keep never turns a sent request into an error, and no key is written twice in one request", async () => {
  const r = await makeOwnerRig({}, { strictKv: true, notify: async () => true });
  assert.equal((await send(r, good)).body.emailed, true);
  assert.equal((await send(r, good)).body.emailed, true);
  const refused = await makeOwnerRig({}, { notify: async () => true });
  const put = refused.t.kv.put.bind(refused.t.kv);
  refused.t.kv.put = async (key, value, options) => {
    if (/^editrequest-/.test(key)) throw new Error("KV PUT failed: 429 Too Many Requests");
    await put(key, value, options);
  };
  const done = await send(refused, good);
  assert.equal(done.status, 200);
  assert.equal(done.body.emailed, true);
  assert.equal(refused.t.github.issues.length, 1);
});

test("N2: a first press cut off before its email went is emailed by the second, with everything the first knew", async () => {
  const mails: RequestEmail[] = [];
  let down = true;
  const r = await makeOwnerRig(sitePages(), { ai: {}, strictKv: true, notify: async (mail) => { mails.push(mail); if (down) throw new Error("cut off"); return true; } });
  const words = "Please add a section about our team";
  await post(r, "ask", { page: "/", block: null, ask: words });
  const body = { words, page: "/", what: "Photo", at: "/blocks/1/content/image" };
  assert.equal((await post(r, "ask/send", body)).body.message, "Sent to Huston Logic. Grant replies within two business days.");
  down = false;
  const again = await post(r, "ask/send", body);
  assert.equal(again.body.message, "Sent to Huston Logic. Grant replies within two business days, by email to owner@example.test.");
  assert.equal(mails.length, 2);
  assert.deepEqual(mails[1], mails[0], "the same issue, so the same keys, and the same email");
  assert.notEqual(mails[1].missing, "");
  assert.equal(r.t.github.issues.length, 1);
  assert.equal(count(r), "1");
  // Emailed now: pressed once more, nothing goes.
  await post(r, "ask/send", body);
  assert.equal(mails.length, 2);
});

// Workers KV takes one write per key per second, so making the review may write the owner's draft (and its history) only once.
import assert from "node:assert/strict";
import { test } from "node:test";
import { accessToken, makeOwnerRig, RIG_SITE, type OwnerRig } from "./edit-mode-rig.ts";
import { OWNER } from "./uploads-test-support.ts";

const owner = { email: OWNER };
const json = (value: object) => JSON.stringify(value, null, 2) + "\n";
const home = json({
  path: "/",
  title: "Acme Pottery",
  description: "A small pottery that makes bowls and cups by hand, in town.",
  status: "live",
  blocks: [{ type: "hero", content: { title: "Things done well", action: { label: "Get in touch", href: "/contact" } } }],
});
const contact = json({ path: "/contact", title: "Contact", description: "How to reach the pottery, by phone, by email or in person.", status: "live", blocks: [{ type: "hero", content: { title: "Get in touch" } }] });

const TITLE = "/blocks/0/content/title";

/** A strict store, and every write to each key since the last reset. */
async function make(): Promise<{ rig: OwnerRig; reset: () => void; writes: () => Record<string, number> }> {
  const rig = await makeOwnerRig({ "src/content/pages/home.json": home, "src/content/pages/contact.json": contact }, { strictKv: true });
  const kv = rig.t.kv;
  let seen: string[] = [];
  const put = kv.put.bind(kv);
  const remove = kv.delete.bind(kv);
  kv.put = async (...args: Parameters<typeof put>) => {
    seen.push(args[0]);
    return put(...args);
  };
  kv.delete = async (...args: Parameters<typeof remove>) => {
    seen.push(args[0]);
    return remove(...args);
  };
  const reset = (): void => {
    kv.resetRequest();
    seen = [];
  };
  const writes = (): Record<string, number> => {
    const count: Record<string, number> = {};
    for (const key of seen) if (/^edit(draft|hist):/.test(key)) count[key.split(":")[0]] = (count[key.split(":")[0]] ?? 0) + 1;
    return count;
  };
  return { rig, reset, writes };
}

async function change(rig: OwnerRig, reset: () => void): Promise<void> {
  reset();
  const words = await rig.t.editor.editSave(owner, { page: "/", pointer: TITLE, value: "Bread and bowls" });
  assert.equal(words.isError, undefined, words.text);
  reset();
  const added = await rig.t.editor.layoutSave(owner, { page: "/", action: "add", after: "0", type: "price-list", variant: "list" });
  assert.equal(added.isError, undefined, added.text);
  reset();
}

const review = async (rig: OwnerRig): Promise<Response> =>
  rig.handle(new Request(`${RIG_SITE}/owner/edit/review`, { method: "POST", headers: { "Cf-Access-Jwt-Assertion": await accessToken(), origin: RIG_SITE, "content-type": "application/json" }, body: "{}" }));

test("a review of a text change and a layout change writes the draft once and the history never", async () => {
  const { rig, reset, writes } = await make();
  await change(rig, reset);
  const response = await review(rig);
  const body = (await response.json()) as { ok: boolean; proposal: string };
  assert.equal(response.status, 200, JSON.stringify(body));
  assert.deepEqual(writes(), { editdraft: 1 });
  // The draft remembers the proposal, so a second review takes the first one's place, again in one write.
  const state = await rig.t.editor.editState(owner, "/");
  assert.equal((state.data as { draft: { review: string } }).draft.review, body.proposal);
  reset();
  assert.equal((await review(rig)).status, 200);
  assert.deepEqual(writes(), { editdraft: 1 });
});

test("a review that cannot store its proposal still forgets the one before it, in one write", async () => {
  const { rig, reset, writes } = await make();
  await change(rig, reset);
  assert.equal((await review(rig)).status, 200);
  reset();
  const put = rig.t.kv.put;
  rig.t.kv.put = async (...args: Parameters<typeof put>) => {
    if (args[0].startsWith("proposal:")) throw new Error("the store is away");
    return put(...args);
  };
  const response = await review(rig).catch(() => null);
  assert.notEqual(response?.status, 200);
  assert.deepEqual(writes(), { editdraft: 1 });
  rig.t.kv.put = put;
  const state = await rig.t.editor.editState(owner, "/");
  assert.equal((state.data as { draft: { review: string | null } }).draft.review ?? null, null);
});

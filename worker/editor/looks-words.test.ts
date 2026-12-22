// Build 12: the looks check also answers with what is worth a warning about the draft's words, worked out in the Worker so the
// owner's editor needs no copy of the word rules.
import assert from "node:assert/strict";
import { test } from "node:test";
import { accessToken, makeOwnerRig, RIG_SITE, type OwnerRig } from "./edit-mode-rig.ts";
import { GitHubError } from "./github.ts";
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
const business = json({ name: "Acme Pottery", phone: "555 0142", email: "hello@example.com", address: ["1 Main Street"], hours: null, social: [] });
const CAPS = "This is all capitals. It reads as shouting.";

const make = (): Promise<OwnerRig> => makeOwnerRig({ "src/content/pages/home.json": home, "src/content/pages/contact.json": contact, "src/content/business.json": business });

async function save(rig: OwnerRig, page: string, pointer: string, value: unknown): Promise<void> {
  rig.t.kv.resetRequest();
  const saved = await rig.t.editor.editSave(owner, { page, pointer, value });
  assert.equal(saved.isError, undefined, saved.text);
}

async function words(rig: OwnerRig): Promise<Record<string, unknown>[]> {
  const response = await rig.handle(
    new Request(`${RIG_SITE}/owner/edit/looks`, { method: "POST", headers: { "Cf-Access-Jwt-Assertion": await accessToken(), origin: RIG_SITE, "content-type": "application/json" }, body: JSON.stringify({ links: [] }) }),
  );
  const body = (await response.json()) as { words: Record<string, unknown>[] };
  assert.equal(response.status, 200);
  return body.words;
}

test("no draft, or words with nothing to say: an empty list, and GitHub is not asked", async () => {
  const rig = await make();
  assert.deepEqual(await words(rig), []);
  await save(rig, "/", "/blocks/0/content/title", "Bread and bowls");
  rig.t.github.fileAt = async () => assert.fail("nothing needs the business name");
  rig.t.github.headOfMain = async () => assert.fail("nothing needs the site");
  assert.deepEqual(await words(rig), []);
});

test("an all capitals headline: the line, and a fix that keeps the business's name", async () => {
  const rig = await make();
  await save(rig, "/", "/blocks/0/content/title", "COME AND SEE ACME POTTERY");
  assert.deepEqual(await words(rig), [
    { page: "/", pointer: "/blocks/0/content/title", word: "Headline", text: "COME AND SEE ACME POTTERY", id: "caps", line: CAPS, fix: { label: "Use normal capitals", value: "Come and see Acme Pottery" } },
  ]);
});

test("a business name changed in the same draft is the one kept", async () => {
  const rig = await make();
  await save(rig, "settings:business", "/name", "Bolt Studio");
  await save(rig, "/", "/blocks/0/content/title", "COME AND SEE BOLT STUDIO");
  assert.equal((( await words(rig))[0].fix as { value: string }).value, "Come and see Bolt Studio");
});

test("when the business name cannot be read the line stays and no fix is offered", async () => {
  const rig = await make();
  await save(rig, "/", "/blocks/0/content/title", "COME AND SEE US TODAY");
  rig.t.github.fileAt = async () => {
    throw new GitHubError(503, "read file");
  };
  assert.deepEqual(await words(rig), [{ page: "/", pointer: "/blocks/0/content/title", word: "Headline", text: "COME AND SEE US TODAY", id: "caps", line: CAPS }]);
});

test("a button's address is not words; an address line is warned of with no fix, since it is saved as a whole", async () => {
  const rig = await make();
  await save(rig, "/", "/blocks/0/content/action/href", "https://example.com/MENU");
  await save(rig, "/", "/blocks/0/content/action/label", "SAY HELLO TODAY");
  await save(rig, "settings:business", "/address", ["12 HIGH STREET WEST"]);
  const found = await words(rig);
  assert.deepEqual(found.map((entry) => [entry.page, entry.pointer, entry.text, "fix" in entry]), [
    ["/", "/blocks/0/content/action/label", "SAY HELLO TODAY", true],
    ["settings:business", "/address", "12 HIGH STREET WEST", false],
  ]);
});

test("a section the owner added is checked as it stands, its untouched example prices included", async () => {
  const rig = await make();
  rig.t.kv.resetRequest();
  const added = await rig.t.editor.layoutSave(owner, { page: "/", action: "add", after: "0", type: "price-list", variant: "list" });
  assert.equal(added.isError, undefined, added.text);
  const id = (added.data as { id: string }).id;
  await save(rig, "/", `/blocks/${id}/content/heading`, "WHAT THINGS COST HERE");
  const found = await words(rig);
  assert.deepEqual(found.filter((entry) => entry.id === "zero-price").map((entry) => [entry.pointer, entry.text]), [
    [`/blocks/${id}/content/items/0/price`, "$00"],
    [`/blocks/${id}/content/items/1/price`, "$00.00"],
    [`/blocks/${id}/content/items/2/price`, "from $00"],
    [`/blocks/${id}/content/items/3/price`, "$000"],
  ]);
  assert.deepEqual(found.filter((entry) => entry.id === "caps").map((entry) => entry.pointer), [`/blocks/${id}/content/heading`]);
  assert.equal(found[found.length - 1].id, "caps", "capitals come last");
});

test("an added item's words are warned of, with no fix the draft could not take", async () => {
  const rig = await make();
  rig.t.kv.resetRequest();
  const added = await rig.t.editor.itemSave(owner, { action: "add-doc", kind: "team", values: { name: "Jo Bell", role: "HEAD POTTER AND OWNER" } });
  assert.equal(added.isError, undefined, added.text);
  assert.deepEqual(await words(rig), [{ page: "item:team/jo-bell", pointer: "/role", word: "Role", text: "HEAD POTTER AND OWNER", id: "caps", line: CAPS }]);
});

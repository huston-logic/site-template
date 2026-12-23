// Build 12: the looks check also answers with what is worth a warning about the draft's words, worked out in the Worker so the
// owner's editor needs no copy of the word rules.
import assert from "node:assert/strict";
import { test } from "node:test";
import { accessToken, makeOwnerRig, RIG_SITE, type OwnerRig } from "./edit-mode-rig.ts";
import { registry } from "../../src/blocks/definitions.ts";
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

const FILLER = "These are still the example's words. Type your own, or take the line out.";
const examples = async (rig: OwnerRig): Promise<unknown[][]> => (await words(rig)).filter((entry) => entry.id === "example").map((entry) => [entry.page, entry.pointer, entry.line, "fix" in entry]);

test("a new section's example words are one row, at the first line that still has them, and none once each is the owner's", async () => {
  const rig = await make();
  rig.t.kv.resetRequest();
  const added = await rig.t.editor.layoutSave(owner, { page: "/", action: "add", after: "0", type: "highlights", variant: "two-column" });
  const at = `/blocks/${(added.data as { id: string }).id}/content`;
  assert.deepEqual(await examples(rig), [["/", `${at}/heading`, "This new part still has 7 lines of example words.", false]]);
  await save(rig, "/", `${at}/heading`, "What we make");
  assert.deepEqual(await examples(rig), [["/", `${at}/items/0/title`, "This new part still has 6 lines of example words.", false]]);
  for (const n of [0, 1, 2]) for (const name of ["title", "body"]) if (n + name !== "2body") await save(rig, "/", `${at}/items/${n}/${name}`, `Our own ${name} number ${n + 1}.`);
  assert.deepEqual(await examples(rig), [["/", `${at}/items/2/body`, FILLER, false]]);
  await save(rig, "/", `${at}/items/2/body`, "Glazed by hand.");
  assert.deepEqual(await examples(rig), []);
});

test("a new page's example words are said too, and a published section with the same words never is", async () => {
  const example = registry.find((entry) => entry.type === "highlights")!.example as Record<string, unknown>;
  const live = json({ ...(JSON.parse(home) as object), blocks: [...(JSON.parse(home) as { blocks: unknown[] }).blocks, { type: "highlights", content: example }] });
  const rig = await makeOwnerRig({ "src/content/pages/home.json": live, "src/content/pages/contact.json": contact, "src/content/business.json": business });
  await save(rig, "/", "/blocks/0/content/title", "Bread and bowls");
  assert.deepEqual(await examples(rig), []);
  // An item added to that live list starts as a copy of the last one, so its words are the example's still.
  rig.t.kv.resetRequest();
  const item = await rig.t.editor.layoutSave(owner, { page: "/", action: "add-item", block: 1, list: "/items" });
  assert.equal(item.isError, undefined, item.text);
  assert.deepEqual(await examples(rig), [["/", "/blocks/1/content/items/@1/title", "This new part still has 2 lines of example words.", false]]);
  rig.t.kv.resetRequest();
  const made = await rig.t.editor.pageSave(owner, { name: "Our classes", title: "Classes at Acme Pottery", description: "Evening classes at the pottery, for beginners and for people who have made a bowl before.", menu: false });
  assert.equal(made.isError, undefined, made.text);
  // Its top section holds the page's name only; a section added under it brings its example's words.
  const onPage = async () => (await examples(rig)).filter(([page]) => page === "/our-classes");
  assert.deepEqual(await onPage(), []);
  const first = `${(made.data as { first: string }).first}`;
  rig.t.kv.resetRequest();
  const under = await rig.t.editor.layoutSave(owner, { page: "/our-classes", action: "add", after: first, type: "faq", variant: "default" });
  assert.equal(under.isError, undefined, under.text);
  assert.deepEqual((await onPage()).map((entry) => entry[2]), ["This new part still has 5 lines of example words."]);
});

test("a new page with only its name is said, last of all; a part on it ends that, and a published page is never judged", async () => {
  const rig = await make();
  // Home and Contact hold one top part with little in it: they are on the site, so nothing is said of them.
  await save(rig, "/contact", "/blocks/0/content/title", "COME AND SEE US TODAY");
  assert.deepEqual((await words(rig)).map((entry) => entry.id), ["caps"]);
  rig.t.kv.resetRequest();
  const made = await rig.t.editor.pageSave(owner, { name: "Our classes", title: "Classes at Acme Pottery", description: "Evening classes at the pottery, for beginners and for people who have made a bowl before.", menu: false });
  assert.equal(made.isError, undefined, made.text);
  const first = (made.data as { first: string }).first;
  const found = await words(rig);
  assert.deepEqual(found.map((entry) => entry.id), ["caps", "name-only"]);
  assert.deepEqual(found[1], { page: "/our-classes", pointer: `/blocks/${first}/content/title`, word: "Page", text: "Our classes", id: "name-only", line: "This new page has only its name so far. Add a part to it, or it will look empty." });
  rig.t.kv.resetRequest();
  const under = await rig.t.editor.layoutSave(owner, { page: "/our-classes", action: "add", after: first, type: "faq", variant: "default" });
  assert.equal(under.isError, undefined, under.text);
  assert.ok(!(await words(rig)).some((entry) => entry.id === "name-only"));
});

test("an item the owner filled in line by line is theirs, whatever lines they left out", async () => {
  const example = registry.find((entry) => entry.type === "highlights")!.example as Record<string, unknown>;
  const live = json({ ...(JSON.parse(home) as object), blocks: [...(JSON.parse(home) as { blocks: unknown[] }).blocks, { type: "highlights", content: example }] });
  const rig = await makeOwnerRig({ "src/content/pages/home.json": live, "src/content/pages/contact.json": contact, "src/content/business.json": business });
  const item = await rig.t.editor.layoutSave(owner, { page: "/", action: "add-item", block: 1, list: "/items", content: { title: "Mugs", body: "Made to order." } });
  assert.equal(item.isError, undefined, item.text);
  assert.deepEqual(await words(rig), []);
});

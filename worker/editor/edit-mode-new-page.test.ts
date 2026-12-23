// What a page made from its name, and its two search boxes, is once it is published: what the editor and the demo draw must be the same
// (tests/a11y/edit-mode-new-page.spec.ts). And what the draft of a new section holds.
import assert from "node:assert/strict";
import { test } from "node:test";
import { registry } from "../../src/blocks/definitions.ts";
import { pickable } from "../../src/edit-mode/sections.ts";
import { makeOwnerRig, type OwnerRig } from "./edit-mode-rig.ts";
import { OWNER } from "./uploads-test-support.ts";

const owner = { email: OWNER };
const json = (value: object) => JSON.stringify(value, null, 2) + "\n";
const page = (path: string, title: string) => json({ path, title, description: `${title}: a small pottery that makes bowls and cups by hand, in town.`, status: "live", blocks: [{ type: "hero", content: { title } }] });
const make = (): Promise<OwnerRig> => makeOwnerRig({ "src/content/pages/home.json": page("/", "Acme Pottery"), "src/content/pages/contact.json": page("/contact", "Contact") });
const SEARCH = { title: "Classes at Acme Pottery", description: "Evening classes at the pottery, for beginners and for people who have made a bowl before." };

async function newPage(rig: OwnerRig, menu: boolean): Promise<{ first: string }> {
  const made = await rig.t.editor.pageSave(owner, { name: "Our classes", ...SEARCH, menu });
  assert.equal(made.isError, undefined, made.text);
  return made.data as { first: string };
}

test("a page made with only its name and its two search boxes goes live as one top part that holds the name, and nothing else", async () => {
  const rig = await make();
  await newPage(rig, false);
  const review = await rig.t.editor.editReview(owner);
  assert.equal(review.isError, undefined, review.text);
  const published = await rig.t.editor.publish((review.data as { proposal: string }).proposal, "Yes", owner);
  assert.equal(published.isError, undefined, published.text);
  rig.t.github.merge((published.data as { change: number }).change);
  const { commit } = await rig.t.github.headOfMain();
  const written = await rig.t.github.fileAt(commit, "src/content/pages/our-classes.json");
  assert.deepEqual(JSON.parse(String(written)), { path: "/our-classes", ...SEARCH, status: "live", blocks: [{ type: "hero", variant: "default", content: { title: "Our classes" } }] });
});

test("the editor is told of that one line only, so it has nothing else to draw or to change there", async () => {
  const rig = await make();
  await newPage(rig, false);
  const state = await rig.t.editor.editState(owner, "/our-classes");
  const { blocks } = (state.data as { page: { blocks: { type: string; fields: { pointer: string; value: unknown }[] }[] } }).page;
  assert.deepEqual(blocks.map((block) => [block.type, block.fields.map((field) => [field.pointer, field.value])]), [["hero", [["/title", "Our classes"]]]]);
});

test("a new section's draft holds the design's whole example, for every design the owner can add", async () => {
  const kinds = new Set(["posts", "videos", "episodes", "testimonials", "team", "events", "catalog"]);
  let tried = 0;
  for (const definition of registry.filter((entry) => pickable(entry, kinds))) {
    const rig = await make();
    const { first } = await newPage(rig, false);
    rig.t.kv.resetRequest();
    const added = await rig.t.editor.layoutSave(owner, { page: "/our-classes", action: "add", after: first, type: definition.type, variant: definition.variants[0].name });
    // A list of items the site has none of cannot be added there.
    if (added.isError) continue;
    tried += 1;
    const draft = [...rig.t.kv.store].find(([key]) => key.startsWith("editdraft:"))![1];
    const entries = (JSON.parse(draft.value) as { layouts: Record<string, { type: string; content: unknown }[]> }).layouts["/our-classes"];
    assert.deepEqual(entries.find((entry) => entry.type === definition.type)?.content, definition.example, definition.type);
  }
  assert.ok(tried >= 10, `${tried} designs tried`);
});

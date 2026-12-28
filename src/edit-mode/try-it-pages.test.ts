import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { registry } from "../blocks/definitions.ts";
import { pathForFile } from "../blocks/schema.ts";
import { tryItFileName, tryItPage } from "./try-it-pages.ts";

const dir = new URL("../content/pages/", import.meta.url);
const files = readdirSync(dir).filter((name) => name.endsWith(".json"));

describe("tryItPage", () => {
  it("is null unless the file is a live page with a list of blocks", () => {
    assert.equal(tryItPage(null, registry), null);
    assert.equal(tryItPage({ path: "/x", status: "archived", blocks: [] }, registry), null);
    assert.equal(tryItPage({ path: "/x", status: "live", blocks: "no" }, registry), null);
    assert.equal(tryItPage({ status: "live", blocks: [] }, registry), null);
    // A live page with nothing to change gets no file, so the demo says the page can't be edited here.
    assert.equal(tryItPage({ path: "/x", status: "live", blocks: [] }, registry), null);
    assert.equal(tryItPage({ path: "/x", status: "live", blocks: [{ type: "no-such-block", content: {} }] }, registry), null);
  });

  it("lists a block's fields with their values and skips blocks with nothing to edit", () => {
    const hero = registry.find((entry) => entry.type === "hero");
    assert.ok(hero);
    const page = tryItPage(
      { path: "/x", status: "live", blocks: [{ type: "hero", content: hero.example }, { type: "no-such-block", content: {} }, "junk"] },
      registry,
    );
    assert.ok(page);
    assert.equal(page.path, "/x");
    assert.equal(page.blocks.length, 1);
    const block = page.blocks[0];
    assert.ok(block);
    assert.deepEqual([block.index, block.type], [0, "hero"]);
    const title = block.fields.find((field) => field.pointer === "/title");
    assert.ok(title && title.kind === "text");
    assert.equal(title.value, (hero.example as { title: string }).title);
  });

  it("builds every live page file of the template, each at the path its file name gives", () => {
    assert.ok(files.length > 0);
    for (const name of files) {
      const file: unknown = JSON.parse(readFileSync(new URL(name, dir), "utf8"));
      const page = tryItPage(file, registry);
      if (page === null) continue;
      assert.equal(page.path, pathForFile(name));
      assert.equal(`${tryItFileName(page.path)}.json`, name);
      for (const block of page.blocks) for (const field of block.fields) assert.notEqual(field.value, undefined, `${name} ${block.index} ${field.pointer}`);
    }
  });
});

describe("tryItPage with a layout context (build 4)", () => {
  const context = { contactPath: "/contact", catalogPath: "/shop" };
  it("lists every block with its title, place and why it must stay, and gives a page with nothing editable a file", () => {
    const hero = registry.find((entry) => entry.type === "hero");
    assert.ok(hero);
    const file = { path: "/contact", status: "live", blocks: [{ type: "hero", content: hero.example }, { type: "contact-form", content: {} }, { type: "closing-cta", variant: "plain", content: {} }] };
    const page = tryItPage(file, registry, context);
    assert.ok(page?.layout);
    assert.deepEqual(page.layout.map((entry) => [entry.index, entry.type]), [[0, "hero"], [1, "contact-form"], [2, "closing-cta"]]);
    assert.match(page.layout[0]?.keep ?? "", /top of the page/);
    assert.match(page.layout[1]?.keep ?? "", /contact form/);
    assert.equal(page.layout[2]?.keep, null);
    assert.equal(page.layout[2]?.variant, "plain");
    assert.equal(page.layout[2]?.position, "last");
    assert.equal(tryItPage({ path: "/x", status: "live", blocks: [] }, registry, context)?.layout?.length, 0);
    assert.equal(tryItPage({ path: "/x", status: "archived", blocks: [] }, registry, context), null);
  });
});

describe("tryItPage lists (build 6)", () => {
  it("lists the lists of objects a block holds, with the definition's own limits, and leaves the key out of a page with none", () => {
    const faq = registry.find((entry) => entry.type === "faq");
    const hero = registry.find((entry) => entry.type === "hero");
    assert.ok(faq && hero);
    const file = { path: "/x", status: "live", blocks: [{ type: "hero", content: hero.example }, { type: "faq", content: faq.example }] };
    const page = tryItPage(file, registry);
    assert.ok(page?.lists);
    // The rows of buttons are lists too: a section with none yet has an empty one.
    const content = page.lists.filter((entry) => !entry.row);
    assert.deepEqual(page.lists.filter((entry) => entry.row).map((entry) => [entry.block, entry.pointer, entry.live]), [[0, "/buttons", 0], [1, "/buttons", 0]]);
    const list = content[0];
    assert.ok(list);
    const spec = faq.fields["items"];
    assert.ok(spec && spec.kind === "list");
    assert.deepEqual(content.map((entry) => entry.block), [1]);
    assert.deepEqual([list.pointer, list.min, list.max, list.live], ["/items", spec.min, spec.max, (faq.example as { items: unknown[] }).items.length]);
    assert.equal(list.needsPhoto, false);
    assert.deepEqual(list.fields.map((field) => [field.name, field.word, field.kind, field.max, field.required]), [
      ["question", "Question", "text", 140, true],
      ["answer", "Answer", "text", 900, true],
    ]);
    const image = { src: "/images/a.jpg", alt: "A table by a window" };
    const ideas = tryItPage({ path: "/z", status: "live", blocks: [{ type: "highlights", content: { heading: "Services", items: [{ title: "A", body: "B", image }, { title: "C", body: "D", image }] } }] }, registry);
    assert.equal(ideas?.lists?.find((entry) => !entry.row)?.needsPhoto, true);
    assert.equal(tryItPage({ path: "/y", status: "live", blocks: [{ type: "contact-form", content: registry.find((entry) => entry.type === "contact-form")!.example }] }, registry)?.lists, undefined);
  });
});

describe("tryItPage collections (build 9)", () => {
  it("names each section that shows a collection with the New screen's form, and a testimonial list is never offered an add", () => {
    const team = registry.find((entry) => entry.type === "team");
    const reviews = registry.find((entry) => entry.type === "testimonials");
    assert.ok(team && reviews);
    const page = tryItPage({ path: "/x", status: "live", blocks: [{ type: "team", content: team.example }, { type: "testimonials", content: reviews.example }] }, registry);
    assert.deepEqual(page?.collections?.map((c) => [c.block, c.kind, c.word, c.canAdd]), [[0, "team", "team member", true], [1, "testimonials", "review", false]]);
    assert.deepEqual(page?.collections?.[0].fields.map((f) => f.name), ["name", "role"]);
    assert.match(page?.collections?.[1].why ?? "", /written OK first/);
  });
});

describe("tryItFileName", () => {
  it("maps a path to its page file's name", () => {
    assert.equal(tryItFileName("/"), "home");
    assert.equal(tryItFileName("/about"), "about");
    assert.equal(tryItFileName("/services/residential"), "services--residential");
  });
});

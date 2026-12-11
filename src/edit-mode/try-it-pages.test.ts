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

describe("tryItFileName", () => {
  it("maps a path to its page file's name", () => {
    assert.equal(tryItFileName("/"), "home");
    assert.equal(tryItFileName("/about"), "about");
    assert.equal(tryItFileName("/services/residential"), "services--residential");
  });
});

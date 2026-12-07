import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { staticParams, targetFor } from "./path-target.ts";

const ctx = { thanksPath: "/contact/thanks", catalogPagePath: "/shop" as string | null };

describe("targetFor", () => {
  it("one segment is a page", () => assert.deepEqual(targetFor(["about"], ctx), { kind: "page", path: "/about" }));
  it("two segments under the catalog page are a piece", () => assert.deepEqual(targetFor(["shop", "tall-jug"], ctx), { kind: "item", pagePath: "/shop", slug: "tall-jug" }));
  it("two segments anywhere else are a page", () => assert.deepEqual(targetFor(["services", "residential"], ctx), { kind: "page", path: "/services/residential" }));
  it("with no catalog page, two segments are a page", () => assert.deepEqual(targetFor(["shop", "x"], { ...ctx, catalogPagePath: null }), { kind: "page", path: "/shop/x" }));
  it("the thanks address wins", () => assert.deepEqual(targetFor(["contact", "thanks"], ctx), { kind: "thanks" }));
  it("three segments are nothing", () => assert.equal(targetFor(["a", "b", "c"], ctx), undefined));
});

describe("staticParams", () => {
  const input = { ...ctx, pagePaths: ["/", "/blog", "/about", "/services/residential", "/shop"], itemSlugs: ["tall-jug"], blogPath: "/blog" };
  it("builds one-level pages, two-level pages, pieces and the thanks page", () => {
    assert.deepEqual(staticParams(input), [
      { path: ["about"] },
      { path: ["services", "residential"] },
      { path: ["shop"] },
      { path: ["shop", "tall-jug"] },
      { path: ["contact", "thanks"] },
    ]);
  });
  it("builds no pieces without a catalog page", () => {
    assert.deepEqual(staticParams({ ...input, catalogPagePath: null, itemSlugs: [] }).map((p) => p.path.join("/")), ["about", "services/residential", "shop", "contact/thanks"]);
  });
});

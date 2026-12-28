import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { LoadedItem } from "../collections/schema.ts";
import { buildCatalogData, parseCatalogData } from "./data.ts";
import type { PricingTable } from "./schema.ts";

const pricing: PricingTable = {
  currency: "USD",
  rounding: 5,
  spread: 0,
  note: "Estimates only.",
  groups: [{ id: "metal", name: "Metal", choices: [{ id: "plain", label: "Plain", add: 0 }, { id: "gilded", label: "Gilded", multiply: 1.25 }] }],
  perPerson: null,
  exact: {
    "live-ring": { metal: { gilded: 2100 } },
    "draft-ring": { metal: { gilded: 3100 } },
    "archived-ring": { metal: { gilded: 4100 } },
  },
  amounts: {
    "live-ring": { metal: { plain: 0, gilded: 504 } },
    "draft-ring": { metal: { plain: 0, gilded: 604 } },
    "archived-ring": { metal: { plain: 0, gilded: 704 } },
  },
};

const piece = (slug: string, status: LoadedItem["status"]): LoadedItem => ({
  kind: "catalog",
  slug,
  status,
  data: { name: slug, price: { low: 1000, high: 1500 }, options: ["metal"], perPerson: false },
});
const settings = { itemWord: { singular: "piece", plural: "pieces" }, filters: [] };

describe("buildCatalogData", () => {
  test("production data (visible items only) leaves out a draft and an archived piece's exact prices and slugs", () => {
    const data = buildCatalogData({ items: [piece("live-ring", "live"), piece("draft-ring", "draft"), piece("archived-ring", "archived")].filter((item) => item.status === "live"), settings, pricing, pagePath: "/shop" });
    assert.deepEqual(Object.keys(data.pricing.exact), ["live-ring"]);
    const bold = piece("live-ring", "live");
    const named = buildCatalogData({ items: [{ ...bold, data: { ...bold.data, name: "**Oval** ring" } }], settings, pricing, pagePath: "/shop" });
    assert.equal(named.items["live-ring"]?.name, "Oval ring", "a quote's email names the piece without its marks");
    const text = JSON.stringify(data);
    assert.deepEqual(Object.keys(data.pricing.amounts ?? {}), ["live-ring"]);
    for (const hidden of ["draft-ring", "archived-ring", "3100", "4100", "604", "704"]) assert.ok(!text.includes(hidden), hidden);
    assert.ok(parseCatalogData(JSON.parse(text)), "the strict reader still accepts it");
  });

  test("an archived item given by mistake is still left out, with its exact prices and amounts", () => {
    const data = buildCatalogData({ items: [piece("live-ring", "live"), piece("archived-ring", "archived")], settings, pricing, pagePath: null });
    assert.deepEqual(Object.keys(data.items), ["live-ring"]);
    assert.deepEqual(Object.keys(data.pricing.exact), ["live-ring"]);
    assert.deepEqual(Object.keys(data.pricing.amounts ?? {}), ["live-ring"]);
  });

  test("a preview build (drafts shown) keeps a draft piece and its exact prices, never an archived one's", () => {
    const data = buildCatalogData({ items: [piece("live-ring", "live"), piece("draft-ring", "draft")], settings, pricing, pagePath: "/shop" });
    assert.deepEqual(Object.keys(data.items), ["live-ring", "draft-ring"]);
    assert.equal(data.items["draft-ring"]?.status, "draft");
    assert.deepEqual(Object.keys(data.pricing.exact), ["live-ring", "draft-ring"]);
    assert.deepEqual(Object.keys(data.pricing.amounts ?? {}), ["live-ring", "draft-ring"]);
  });

  test("a table without amounts builds and parses", () => {
    const old: PricingTable = { ...pricing };
    delete old.amounts;
    const data = buildCatalogData({ items: [piece("live-ring", "live")], settings, pricing: old, pagePath: null });
    assert.deepEqual(data.pricing.amounts ?? {}, {});
    assert.ok(parseCatalogData(JSON.parse(JSON.stringify(data))));
  });

  test("the pricing table given is not changed", () => {
    buildCatalogData({ items: [piece("live-ring", "live")], settings, pricing, pagePath: null });
    assert.equal(Object.keys(pricing.exact).length, 3);
    assert.equal(Object.keys(pricing.amounts ?? {}).length, 3);
  });
});

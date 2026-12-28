import assert from "node:assert/strict";
import { test } from "node:test";
import { registry } from "../blocks/definitions.ts";
import { newAnchor, spotsOf } from "./spots.ts";

const page = (heading: string) => ({ path: "/services", blocks: [{ type: "hero", content: { title: "Services" } }, { type: "faq", content: { heading, items: [] } }] });

test("a spot is named by the words a visitor reads, without the marks", () => {
  assert.deepEqual(spotsOf(page("The ==spring==  **sale**"), registry, []).map((spot) => spot.heading), ["The spring sale"]);
  const typed = [{ page: "/services", pointer: "/blocks/1/content/heading", value: "==Our== prices" }];
  assert.deepEqual(spotsOf(page("Prices"), registry, typed).map((spot) => spot.heading), ["Our prices"]);
});

test("a new address is never one another section or the page's own frame has", () => {
  assert.equal(newAnchor("Main", new Set()), "main-2");
  assert.equal(newAnchor("Main", new Set(["main-2"])), "main-3");
  assert.equal(newAnchor("Mobile menu", new Set()), "mobile-menu-2");
  assert.equal(newAnchor("Mains", new Set()), "mains");
  assert.equal(newAnchor("Our prices", new Set(["our-prices"])), "our-prices-2");
});

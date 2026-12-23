import assert from "node:assert/strict";
import { test } from "node:test";
import { AI_READS, EVERY_PAGE_NOTE, GOOGLE_READS, NO_PAGE, shownAt, showsWhere } from "./shows-where.ts";

const at = shownAt([
  { path: "/", sections: [{ type: "hero", key: "0" }, { type: "latest-posts", key: "1" }] },
  { path: "/visit", sections: [{ type: "business-details", key: "2" }, { type: "team", key: "@a1" }] },
  { path: "/late", sections: [{ type: "business-details", key: "0" }, { type: "catalog", key: "3" }] },
]);

test("the first page in menu order that shows a kind of section wins", () => {
  assert.deepEqual(at["business-details"], { page: "/visit", key: "2" });
  assert.deepEqual(shownAt([]), {});
});

test("a site's own section that draws the hours is where they show, and not the address", () => {
  const own = [{ path: "/", sections: [{ type: "hero", key: "0" }, { type: "our-hours", key: "4" }] }];
  assert.equal(shownAt(own)["business-details"], undefined);
  const registry = [{ type: "our-hours", serves: ["hours"] }, { type: "hero" }];
  for (const pointer of ["/hours", "/hoursNote", "/specialHours"]) assert.deepEqual(showsWhere("settings:business", pointer, shownAt(own, registry), true), { href: "/", near: "section:4" }, pointer);
  // It draws no address: that still shows nowhere, or where the library's section is.
  assert.deepEqual(showsWhere("settings:business", "/address/0", shownAt(own, registry), true), { href: null, note: AI_READS });
  const both = shownAt([...own, { path: "/visit", sections: [{ type: "business-details", key: "1" }] }], registry);
  assert.deepEqual(showsWhere("settings:business", "/address/0", both, true), { href: "/visit", near: "section:1" });
});

test("every kind of change leads somewhere or says that it shows on no page", () => {
  const cases: [string, string, unknown][] = [
    ["/about", "/blocks/1/content/heading", { href: "/about", near: "section:1" }],
    ["/about", "/blocks/@a1/variant", { href: "/about", near: "section:@a1" }],
    ["/about", "/menu/label", { href: "/about", near: "menu" }],
    ["/about", "/title", { href: null, note: GOOGLE_READS }],
    ["/about", "/description", { href: null, note: GOOGLE_READS }],
    ["settings:notice", "/text", { href: "/" }],
    ["settings:business", "/phone", { href: "/", near: "footer" }],
    ["settings:business", "/name", { href: "/", near: "footer" }],
    ["settings:business", "/social", { href: "/", near: "footer" }],
    ["settings:business", "/address/0", { href: "/visit", near: "section:2" }],
    ["settings:business", "/hours", { href: "/visit", near: "section:2" }],
    ["settings:business", "/specialHours", { href: "/visit", near: "section:2" }],
    ["settings:business", "/serviceArea", { href: null, note: AI_READS }],
    ["settings:voice", "/tone", { href: null, note: AI_READS }],
    ["settings:brand", "/logo", { href: "/", near: "logo" }],
    ["settings:brand", "/colors/brand", { href: null, note: EVERY_PAGE_NOTE }],
    ["settings:pricing", "/exact/cake", { href: "/late", near: "section:3" }],
    ["item:catalog/cake", "/name", { href: "/late", near: "section:3" }],
    ["item:posts/hello", "/title", { href: "/", near: "section:1" }],
    ["item:team/ana", "/name", { href: "/visit", near: "section:@a1" }],
    ["item:events/fair", "/name", { href: null, note: NO_PAGE }],
  ];
  for (const [target, pointer, expected] of cases) assert.deepEqual(showsWhere(target, pointer, at, true), expected, `${target}${pointer}`);
  assert.deepEqual(showsWhere("settings:business", "/specialHours", at, false), { href: null, note: AI_READS });
  assert.deepEqual(showsWhere("settings:business", "/hours", {}, false), { href: null, note: AI_READS });
});

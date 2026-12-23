import assert from "node:assert/strict";
import { test } from "node:test";
import { isWebLink } from "./web-link.ts";

test("an outside link is one whatever the case of its scheme, so it always opens with noopener (HlLink.tsx)", () => {
  for (const href of ["https://example.com", "http://example.com", "HTTPS://example.com/order", "Https://example.com", "//example.com/a"]) assert.equal(isWebLink(href), true, href);
  for (const href of ["/", "/contact", "#events", "tel:5550142", "mailto:hello@example.com", "/https://example.com"]) assert.equal(isWebLink(href), false, href);
});

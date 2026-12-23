import assert from "node:assert/strict";
import { test } from "node:test";
import { tidyAddress, tidySocial } from "./tidy-address.ts";

const hostOf = (address: string): string => new URL(address).host;

test("an address typed without https:// gets it, and http:// becomes https://", () => {
  for (const [typed, host] of [
    ["instagram.com/examplebakery2", "instagram.com"],
    ["  www.facebook.com/example ", "www.facebook.com"],
    ["http://instagram.com/a", "instagram.com"],
    ["HTTP://youtu.be/x", "youtu.be"],
    ["HTTPS://example.com/order", "example.com"],
    ["Https://example.com", "example.com"],
    ["https://x.com/a", "x.com"],
  ] as const) {
    const out = tidyAddress(typed);
    assert.ok(out.startsWith("https:" + "//"), typed);
    assert.equal(hostOf(out), host, typed);
  }
  assert.equal(tidyAddress("instagram.com/examplebakery2"), "https://instagram.com/examplebakery2");
});

test("what is not an address is left as typed, for the check to refuse", () => {
  for (const typed of ["examplebakery2", "@examplebakery", "my bakery.page", "mailto:a@example.com", "javascript:alert(1)", "data:text/html,x", "ftp://example.com", "exa\u0001mple.com", "example.com/a\u0007b", "menu.pdf", "contact.html", "photo.jpg", "Our Menu.PDF", "a@example.com", ""]) assert.equal(tidyAddress(typed), typed.trim(), typed);
});

test("a page of the site, a part of a page and a phone or email link stay as they are", () => {
  for (const typed of ["/", "/contact", "/files/menu.pdf", "/menu.pdf", "//example.com/a", "#events", "?a=b.c", "tel:5550100143", "mailto:hello@example.com", "https://example.com/order"]) assert.equal(tidyAddress(typed), typed, typed);
});

test("social links are tidied one by one, and anything that is not a list of them is left alone", () => {
  assert.deepEqual(tidySocial([{ network: "instagram", url: "instagram.com/a" }]), [{ network: "instagram", url: "https://instagram.com/a" }]);
  for (const other of [null, "x", [null], [{ network: "x" }]]) assert.deepEqual(tidySocial(other), other);
});

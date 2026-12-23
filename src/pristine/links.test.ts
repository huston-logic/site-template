import assert from "node:assert/strict";
import { test } from "node:test";
import { checkable } from "./links.ts";

test("an https address on a public name is checkable", () => {
  for (const href of ["https://example.com", "https://example.com/menu?x=1#top", "https://www.shop.example.co.uk/a/b", "https://example.com./x", "HTTPS://Example.COM/", "https://bücher.example.com"]) assert.equal(checkable(href), true, href);
});

test("everything else is left alone", () => {
  const refused = [
    "",
    "/menu",
    "#top",
    "example.com",
    "//example.com/x",
    "http://example.com",
    "mailto:hello@example.com",
    "tel:+15550142",
    "javascript:alert(1)",
    "ftp://example.com",
    "https://localhost",
    "https://localhost./x",
    "https://api.localhost",
    "https://intranet",
    "https://intranet.",
    "https://printer.local",
    "https://db.internal",
    "https://router.lan",
    "https://nas.home.arpa",
    "https://127.0.0.1",
    "https://127.1",
    "https://2130706433",
    "https://0x7f.0.0.1",
    "https://10.0.0.8/admin",
    "https://169.254.169.254/latest/meta-data",
    "https://93.184.216.34",
    "https://[::1]",
    "https://[2606:2800:220:1:248:1893:25c8:1946]/",
    "https://example.com:8443",
    "https://user@example.com",
    "https://user:password@example.com",
    "https://",
    "https://exa mple.com",
  ];
  for (const href of refused) assert.equal(checkable(href), false, href);
});

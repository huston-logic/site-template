// The one check on where the assistant's links in words may go: only an address that is already there or that the owner gave.
import assert from "node:assert/strict";
import { test } from "node:test";
import { quote, wasWords } from "./edit-mode/history.ts";
import { strayLinks } from "./edit-mode/ask/given-links.ts";

test("an outside address nobody gave is found; one in the words, the ask or the business details is not", () => {
  const stray = strayLinks({ words: ["See [the map](https://maps.example.com/Shop)."], said: "Link Instagram to instagram.com/mybakery, and to www.example.org/a_(b).", facts: { phone: "(555) 010-0142", email: "hello@example.com" } });
  for (const fine of [
    "[Instagram](https://www.instagram.com/mybakery)",
    "[Instagram](https://instagram.com/mybakery/)",
    "[this](https://example.org/a_(b))",
    "[the map](https://maps.example.com/Shop)",
    "[Call me](tel:+15550100142)",
    "[Write to me](mailto:hello@example.com)",
    "[Services](/services#prices), [the booking page](@booking) and [the list](upload:abcd1234)",
    "no link at all, only https://elsewhere.example",
  ]) assert.equal(stray(fine), null, fine);
  for (const href of ["https://www.instagram.com/some-guess", "https://instagram.com", "https://gram.com/mybakery", "https://maps.example.com/shop", "tel:+15550109999", "mailto:info@example.com"]) {
    assert.equal(stray(`Follow [us here](${href}).`), href);
  }
});

test("a change row and the words that were there are quoted as a visitor reads them, cut after the marks are gone", () => {
  assert.equal(quote("==Our== **prices**"), "Our prices");
  const old = `${"a ".repeat(56)}**some bold words that run over**`;
  assert.doesNotMatch(wasWords(old, "new") ?? "", /\*/);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { newPageWords } from "./new-page-words.ts";

const bakery = { name: "Example Bakery", address: ["123 Example Street", "Sample City, ST 00000"] };
const fits = ({ title, description }: { title: string; description: string }): void => {
  assert.ok(title.length >= 1 && title.length <= 60, `title: ${title}`);
  assert.ok(description.length >= 50 && description.length <= 160, `${description.length}: ${description}`);
};

test("the two Google boxes come from the page's name, the business's name and its town, and pass the rules", () => {
  const words = newPageWords("Catering", bakery);
  fits(words);
  assert.equal(words.title, "Catering | Example Bakery");
  assert.equal(words.description, "Catering from Example Bakery in Sample City. This page tells you more about it.");
});

test("they pass with a short name, a long one, no business name, no town, and a placeholder is never copied", () => {
  for (const [name, business] of [
    ["A", { name: "", address: [] }],
    ["Tea", { name: "Jo", address: ["12 Main Street"] }],
    ["Wedding and party cakes to order for the whole of the county", { name: "The Very Long Name Bakery and Coffee House of Old Town", address: ["1 St", "Llanfairpwllgwyngyll, Wales"] }],
    ["Catering", { name: "[[Business name]]", address: ["[[Street]]", "[[Town, state]]"] }],
    ["Catering", null],
  ] as const) {
    const words = newPageWords(name, business);
    fits(words);
    assert.ok(!words.title.includes("[[") && !words.description.includes("[["), words.description);
  }
  assert.equal(newPageWords("Catering", { name: "Jo", address: ["12 Main Street"] }).description.includes(" in "), false);
  assert.deepEqual(newPageWords("  ", bakery), { title: "", description: "" });
});

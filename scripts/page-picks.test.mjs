// The rules by which the browser specs pick pages of whatever site they run on (tests/a11y/page-picks.ts), on made-up page files.
import assert from "node:assert/strict";
import { test } from "node:test";
import { addJobPages, ownPages } from "../tests/a11y/page-picks.ts";

const page = (file, path, types, more = {}) => ({ file, path, status: "live", blocks: types.map((type) => ({ type })), ...more });
const serves = (type, need) => type === need || (type === "bakery-questions" && need === "faq");
const sample = page("demos--bakery.json", "/demos/bakery", ["bakery-questions"], { demo: { id: "bakery" } });

test("a sample site's page is never picked, though its file comes first and it has a list of questions", () => {
  const files = [sample, page("home.json", "/", ["hero"]), page("services.json", "/services", ["faq"])];
  assert.deepEqual(ownPages(files).map((file) => file.path), ["/", "/services"]);
  assert.deepEqual(addJobPages(files, serves), { need: "faq", on: "/services", from: "/" });
  // Nor as the page to start on.
  assert.equal(addJobPages([{ ...sample, blocks: [] }, page("home.json", "/", ["faq"]), page("work.json", "/work", ["hero"])], serves).from, "/work");
});

test("without questions the job is a service, Home is looked on first, and an archived page does not count", () => {
  const files = [page("about.json", "/about", ["services"]), page("home.json", "/", ["services"]), page("old.json", "/old", ["faq"], { status: "archived" }), page("privacy.json", "/privacy", ["prose"])];
  assert.deepEqual(addJobPages(files, serves), { need: "services", on: "/", from: "/privacy" });
  assert.throws(() => addJobPages([sample, page("home.json", "/", ["hero"])], serves), /need a list/);
});

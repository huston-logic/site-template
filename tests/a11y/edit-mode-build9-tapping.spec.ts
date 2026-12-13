import type { Page } from "@playwright/test";
import { registerCases } from "./build9-tapping-cases";
import { addSections, ownerPages } from "./build9-tapping-support";
import { assets, ownerSession } from "./edit-sheet-support";

// Edit mode build 9, PR 3 (T1, T2) for the signed-in owner at 390 wide: add and take out collection items, a section's design and a
// video's address, through the owner's own routes. Nothing is published.
registerCases({
  name: "owner",
  url: "/",
  bar: "Edit mode",
  ready: "No unpublished changes",
  one: "1 unpublished change",
  setup: async (page: Page, context, browserName) => {
    await ownerSession(page, context, browserName, ownerPages(), { assets });
    await addSections(page);
  },
});

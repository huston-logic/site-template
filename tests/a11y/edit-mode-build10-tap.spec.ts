import type { Page } from "@playwright/test";
import { registerCases } from "./build10-tap-cases";
import { assets, ownerSession } from "./edit-sheet-support";

// Edit mode build 10, PR A for the signed-in owner at 390 wide. Every /owner/** request is answered by the real Worker route code over
// the editor's fakes; nothing is published.
registerCases({
  name: "owner",
  url: "/",
  bar: "Edit mode",
  ready: "No unpublished changes",
  one: "1 unpublished change",
  setup: async (page: Page, context, browserName) => {
    await ownerSession(page, context, browserName, undefined, { assets });
  },
});

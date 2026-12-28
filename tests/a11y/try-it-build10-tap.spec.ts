import type { Page } from "@playwright/test";
import { registerCases } from "./build10-tap-cases";
import { webkitHeaders } from "./edit-sheet-support";

// The same checks in try-it mode (the demo), with no sign-in: everything is kept in the tab and nothing is sent to the owner's routes.
registerCases({
  name: "demo",
  url: "/?try-it",
  bar: "Edit mode demo",
  ready: "No changes yet",
  one: "1 change",
  setup: async (page: Page, _context, browserName) => {
    await webkitHeaders(page, browserName);
  },
  saved: (page) => page.evaluate(() => sessionStorage.getItem("hl-try-draft") ?? ""),
});

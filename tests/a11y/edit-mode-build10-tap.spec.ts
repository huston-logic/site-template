import type { Page } from "@playwright/test";
import { registerCases } from "./build10-tap-cases";
import { assets, ownerSession } from "./edit-sheet-support";

// Edit mode build 10, PR A for the signed-in owner at 390 wide. Every /owner/** request is answered by the real Worker route code over
// the editor's fakes; nothing is published.
const sent = new WeakMap<Page, string[]>();
registerCases({
  name: "owner",
  url: "/",
  bar: "Edit mode",
  ready: "No changes yet",
  one: "1 change",
  setup: async (page: Page, context, browserName) => {
    const bodies: string[] = [];
    sent.set(page, bodies);
    page.on("request", (request) => { if (request.method() === "POST" && request.url().includes("/owner/edit/draft")) bodies.push(request.postData() ?? ""); });
    await ownerSession(page, context, browserName, undefined, { assets });
  },
  saved: async (page) => (sent.get(page) ?? []).join("\n"),
});

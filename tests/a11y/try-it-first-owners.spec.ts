import { type Page } from "@playwright/test";
import { activate, expectNoWrites, headline, openAsk, openTryDemo, watch, webkitHeaders } from "./edit-sheet-support";
import { firstOwnerCases } from "./first-owners-cases";

// The demo's twin of edit-mode-first-owners.spec.ts: the same cases, and nothing leaves the tab.
const seen = new WeakMap<Page, ReturnType<typeof watch>>();
firstOwnerCases({
  open: async (page, browserName, types) => {
    await openTryDemo(page, browserName, types);
    seen.set(page, watch(page));
  },
  asked: async (page, browserName, touch) => {
    if (!seen.has(page)) {
      seen.set(page, watch(page));
      await webkitHeaders(page, browserName);
      await page.goto("/?try-it");
      await page.getByRole("region", { name: "Edit mode demo" }).getByText("No changes yet").waitFor();
    }
    const ask = await openAsk(page, headline(page), touch);
    await activate(page, ask.getByRole("button", { name: /^Make this headline shorter/ }), touch);
  },
  after: (page) => expectNoWrites(seen.get(page) ?? []),
});

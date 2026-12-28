import { type Page } from "@playwright/test";
import { activate, assets, expectNoWrites, headline, HEADLINE_LABEL, openAsk, openOwnerDemo, ownerSession, sheet, watch } from "./edit-sheet-support";
import { firstOwnerCases } from "./first-owners-cases";

// What first-time owners tripped over, signed in over the Worker's real route code with the rig's scripted fake AI. A tap never asks the AI.
const seen = new WeakMap<Page, ReturnType<typeof watch>>();
firstOwnerCases({
  open: async (page, browserName, types) => {
    await openOwnerDemo(page, browserName, types);
    seen.set(page, watch(page));
  },
  asked: async (page, browserName, touch) => {
    if (!seen.has(page)) {
      seen.set(page, []);
      await ownerSession(page, page.context(), browserName, undefined, { ai: {}, assets });
      await page.goto("/");
      await page.getByRole("region", { name: "Edit mode" }).getByText("No changes yet").waitFor();
    }
    await openAsk(page, headline(page), touch, HEADLINE_LABEL);
    await sheet(page).getByLabel("Ask for a change").fill("make the headline shorter");
    await activate(page, sheet(page).getByRole("button", { name: "Ask AI", exact: true }), touch);
  },
  after: (page) => expectNoWrites((seen.get(page) ?? []).filter((request) => request.url().includes("/owner/edit/ask"))),
});

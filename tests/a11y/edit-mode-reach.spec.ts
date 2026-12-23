import { expect } from "@playwright/test";
import { sampleSite } from "../../src/content/sample-site";
import { openOwnerDemo, ownerSession, pageFiles, sheet } from "./edit-sheet-support";
import { SAMPLE } from "./hours-support";
import { editBar, reachCases, TYPES, wideCases } from "./reach-cases";

// Where focus goes, what covers it and what Enter does, in the owner's editor (reach-cases.ts).
const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;
reachCases({
  open: async (page, browserName) => {
    await openOwnerDemo(page, browserName, TYPES);
  },
  lands: "Quick changes",
  changed: /Unpublished change$/,
  publish: async (page) => {
    await expect(sheet(page, /^(Ready to publish|Before you publish)$/)).toBeVisible();
    await sheet(page).locator('[data-act="publish"]').focus();
    await page.keyboard.press("Enter");
  },
});

const visit = { path: "/visit", title: "Visit the shop", description: "Where the shop is and when it is open, all in one place.", status: "live", blocks: [{ type: "hero", content: { title: "Visit" } }, { type: "business-details", content: { heading: "Find us" } }] };
wideCases(async (page, browserName) => {
  await ownerSession(page, page.context(), browserName, { ...pageFiles(), "src/content/business.json": json({ ...sampleSite.business, listings: [], staffedLocation: false }), "src/content/pages/visit.json": json(visit) });
  await page.goto(SAMPLE);
  await expect(editBar(page)).toContainText("No changes yet");
});

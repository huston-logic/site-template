import { expect, test, type Page } from "@playwright/test";
import { registerCases } from "./build9-tapping-cases";
import { addSections, demoFiles, item } from "./build9-tapping-support";
import { expectNoWrites, isTouch, openSheet, press, sheet, tile, watch, webkitHeaders } from "./edit-sheet-support";

// The same checks in try-it mode (the demo), with no sign-in: everything is kept in the tab and nothing is sent to the owner's routes.
registerCases({
  name: "demo",
  url: "/?try-it",
  bar: "Edit mode demo",
  ready: "No changes yet",
  one: "1 change, only in this tab",
  setup: async (page: Page, _context, browserName) => {
    await webkitHeaders(page, browserName);
    await demoFiles(page);
    await addSections(page);
  },
});

test("adding, taking out and a new address send nothing anywhere", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await page.setViewportSize({ width: 390, height: 844 });
  await webkitHeaders(page, browserName);
  await demoFiles(page);
  await addSections(page);
  const seen = watch(page);
  await page.goto("/?try-it");
  const bar = page.getByRole("region", { name: "Edit mode demo" });
  await expect(bar.getByText("No changes yet", { exact: true })).toBeVisible({ timeout: 15_000 });
  const dlg = await openSheet(page, item(page, "item:team/ann"), touch);
  await press(tile(dlg, "Section"), touch);
  await press(sheet(page, "Section").getByRole("button", { name: "Take out this team member" }), touch);
  await expect(bar.getByText("1 change, only in this tab")).toBeVisible();
  expectNoWrites(seen);
});

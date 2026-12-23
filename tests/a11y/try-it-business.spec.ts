import { expect, test, type Locator, type Page } from "@playwright/test";
import { axeClean, headline, HEADLINE_LABEL, isTouch, openScreen, sheet, openSheet, press, watch, webkitHeaders } from "./edit-sheet-support";

// Edit mode build 8, PR 2 in try-it mode (the demo), at 390 wide with no sign-in: the Business screen answered in the tab, hours drawn on
// the page, the voice kept in the tab, and nothing sent to /api/** or /owner/**.
async function addHours(page: Page): Promise<Locator> {
  await page.evaluate(() => {
    const section = document.createElement("section");
    section.setAttribute("data-block", "business-details");
    section.innerHTML = '<div data-hl-doc="settings:business"><dl data-hl-f="/hours" id="test-hours"><div class="flex"><dt class="font-semibold">Monday to Friday</dt><dd>9 am to 5 pm</dd></div></dl></div>';
    document.querySelector("main")?.append(section);
  });
  return page.locator("#test-hours");
}

test.describe("Edit mode build 8: Business in try-it mode, at 390 wide", () => {
  test.beforeEach(async ({ page, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await webkitHeaders(page, browserName);
  });
  const toBusiness = async (page: Page, touch: boolean): Promise<{ bar: Locator; view: Locator }> => {
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await headline(page).scrollIntoViewIfNeeded();
    const dlg = await openSheet(page, headline(page), touch, HEADLINE_LABEL);
    return { bar, view: await openScreen(page, dlg, "Business", touch) };
  };

  test("hours change shows on the page, the voice saves in the tab, and the screen is accessible", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const { bar, view } = await toBusiness(page, touch);
    const hours = await addHours(page);
    await axeClean(page);
    const week = await openScreen(page, view, "Hours", touch);
    await week.getByLabel("Don't show opening hours").uncheck();
    await week.getByLabel("Monday open", { exact: true }).check();
    await week.getByLabel("Monday opens", { exact: true }).fill("08:00");
    await week.getByLabel("Monday closes", { exact: true }).fill("12:00");
    await press(week.getByRole("button", { name: "Save", exact: true }), touch);
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await expect(hours.getByText("8 am to 12 pm")).toBeVisible();
    await press(week.getByRole("button", { name: "Back", exact: true }), touch);
    const sound = await openScreen(page, sheet(page, "Business"), "How your site sounds", touch);
    await sound.getByLabel("How it sounds, in three words").fill("calm, plain, warm");
    await press(sound.getByRole("button", { name: "Save", exact: true }), touch);
    await expect(bar.getByText("2 changes", { exact: true })).toBeVisible();
    await expect(sound.locator(".savebar").getByText("Saved, not published.", { exact: true })).toBeVisible();
    await axeClean(page);
  });

  test("saving business details sends nothing to the Worker", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    const { bar, view } = await toBusiness(page, touch);
    const contact = await openScreen(page, view, "Phone, email and address", touch);
    await contact.getByLabel("Business name").fill("Acme Plumbing");
    await press(contact.getByRole("button", { name: "Save", exact: true }), touch);
    await expect(contact.locator(".savebar").getByText("Saved, not published.", { exact: true })).toBeVisible();
    await press(contact.getByRole("button", { name: "Back", exact: true }), touch);
    const social = await openScreen(page, sheet(page, "Business"), "Social media links", touch);
    await social.getByLabel("Instagram", { exact: true }).fill("instagram.com/acme");
    await press(social.getByRole("button", { name: "Save", exact: true }), touch);
    await expect(bar.getByText("2 changes", { exact: true })).toBeVisible();
    expect(seen.filter((r) => /\/(api|owner)\//.test(new URL(r.url()).pathname)).map((r) => r.url())).toEqual([]);
  });
});

import { expect, test, type Locator, type Page } from "@playwright/test";
import { item, YOUTUBE } from "./build9-tapping-support";
import { axeClean, DESIGNED, designName, isTouch, openSheet, ownerSession, press, SECOND_TEXT, sheet, tile } from "./edit-sheet-support";

// Edit mode build 9, PR 3 (T1, T2): add and take out collection items, a section's design and a video's address, by tapping.
// Owner and demo run the same checks at 390 wide. Nothing is published; the demo writes nothing anywhere.
export type Mode = { name: string; url: string; bar: string; ready: string; one: string; setup: (page: Page, context: Parameters<typeof ownerSession>[1], browserName: string) => Promise<void> };

export function registerCases(mode: Mode): void {
  test.describe(`Edit mode build 9: collections and designs, ${mode.name}, at 390 wide`, () => {
    test.beforeEach(async ({ page, context, browserName }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await mode.setup(page, context as never, browserName);
      await page.goto(mode.url);
      const bar = page.getByRole("region", { name: mode.bar });
      await expect(bar.getByText(mode.ready, { exact: true })).toBeVisible({ timeout: 15_000 });
    });
    const bar = (page: Page): Locator => page.getByRole("region", { name: mode.bar });
    const within = async (page: Page): Promise<void> => {
      const box = await page.locator("dialog.sheet").boundingBox();
      expect(box!.height).toBeLessThanOrEqual(844 * 0.56);
    };

    test("New offers Add a team member with a short form; the item is one change, in the list with Take back, and Undo", async ({ page }, testInfo) => {
      const touch = isTouch(testInfo);
      const dlg = await openSheet(page, item(page, "item:team/ann"), touch);
      await press(tile(dlg, "New"), touch);
      const news = sheet(page, "New");
      await expect(news).toBeVisible();
      await press(news.getByRole("button", { name: "Add a team member", exact: true }), touch);
      const form = sheet(page, "Add a team member");
      await expect(form).toBeVisible();
      await expect(form.getByLabel("Name")).toBeFocused();
      await within(page);
      await axeClean(page);
      await press(form.getByRole("button", { name: "Add this team member" }), touch);
      await expect(form.getByRole("alert")).toContainText('Fill in "Name"');
      await form.getByLabel("Name").fill("Bea Cole");
      await form.getByLabel("Role").fill("Glazer");
      await press(form.getByRole("button", { name: "Add this team member" }), touch);
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(bar(page).getByText(mode.one)).toBeVisible();
      await press(bar(page).getByRole("button", { name: mode.one }), touch);
      const list = sheet(page, "Your changes");
      await expect(list.getByRole("listitem").first()).toContainText("Added team member: Bea Cole");
      await axeClean(page);
      await press(list.getByRole("button", { name: /^Take back: Added team member: Bea Cole/ }), touch);
      await expect(bar(page).getByText(mode.ready, { exact: true })).toBeVisible();
      await page.keyboard.press("Escape");
      await press(bar(page).getByRole("button", { name: /^Undo: took out team member/ }), touch);
      await expect(bar(page).getByText(mode.one)).toBeVisible();
    });

    test("Take out this team member is one change, Take back puts it back, and a testimonial can be taken out but never added", async ({ page }, testInfo) => {
      const touch = isTouch(testInfo);
      let dlg = await openSheet(page, item(page, "item:team/ann"), touch);
      await press(tile(dlg, "Section"), touch);
      const section = sheet(page, "Section");
      await expect(section).toBeVisible();
      await expect(section.getByRole("button", { name: "Take out this team member" })).toBeVisible();
      await within(page);
      await press(section.getByRole("button", { name: "Take out this team member" }), touch);
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(bar(page).getByText(mode.one)).toBeVisible();
      await press(bar(page).getByRole("button", { name: mode.one }), touch);
      const list = sheet(page, "Your changes");
      await expect(list.getByRole("listitem").first()).toContainText("Took out team member: ");
      await press(list.getByRole("button", { name: /^Take back: Took out team member/ }), touch);
      await expect(bar(page).getByText(mode.ready, { exact: true })).toBeVisible();
      await page.keyboard.press("Escape");

      dlg = await openSheet(page, item(page, "item:testimonials/kim"), touch);
      await press(tile(dlg, "New"), touch);
      const news = sheet(page, "New");
      const add = news.getByRole("button", { name: "Add a testimonial", exact: true });
      await expect(add).toHaveAttribute("aria-disabled", "true");
      await expect(news.getByText("New reviews need the client's written OK first. Send this to Huston Logic.")).toBeVisible();
      await expect(news.getByRole("button", { name: "Send this to Huston Logic" })).toBeVisible();
      await axeClean(page);
    });

    test("a taken-out item is marked, offers Take back and not its words, and Take back brings its words back", async ({ page }, testInfo) => {
      const touch = isTouch(testInfo);
      let dlg = await openSheet(page, item(page, "item:team/ann"), touch);
      await press(tile(dlg, "Section"), touch);
      await press(sheet(page, "Section").getByRole("button", { name: "Take out this team member" }), touch);
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page.locator('[data-hl-doc="item:team/ann"]')).toHaveAttribute("data-hl-docout", "");
      await expect(page.locator("#hl-edit-host")).toBeAttached();
      dlg = await openSheet(page, item(page, "item:team/ann"), touch);
      await expect(dlg.getByRole("button", { name: "Take back this team member" })).toBeVisible();
      await expect(dlg.getByRole("button", { name: "Text", exact: true })).toHaveCount(0);
      await axeClean(page);
      await press(dlg.getByRole("button", { name: "Take back this team member" }), touch);
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page.locator('[data-hl-doc="item:team/ann"]')).not.toHaveAttribute("data-hl-docout", "");
      await expect(bar(page).getByText(mode.ready, { exact: true })).toBeVisible();
    });

    test("a section's design: the designs its block lists, one chosen, shown after publishing", async ({ page }, testInfo) => {
      const touch = isTouch(testInfo);
      // A section of this site's Home that lists two designs; a site whose Home has none must say its section has only one.
      const dlg = await openSheet(page, page.locator((DESIGNED?.text ?? SECOND_TEXT).selector).first(), touch);
      await press(tile(dlg, "Section"), touch);
      await press(sheet(page, "Section").getByRole("button", { name: "Design", exact: true }), touch);
      const design = sheet(page, "Design");
      await expect(design).toBeVisible();
      if (!DESIGNED) {
        await expect(design.getByText("This section has only one design here.")).toBeVisible();
        await axeClean(page);
        return;
      }
      await expect(design.getByRole("button", { name: new RegExp(designName(DESIGNED.now)) })).toHaveAttribute("aria-pressed", "true");
      await expect(design.getByText("The page shows the new design once you publish.")).toBeVisible();
      await within(page);
      await axeClean(page);
      await press(design.getByRole("button", { name: new RegExp(designName(DESIGNED.others[0])) }), touch);
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(bar(page).getByText(mode.one)).toBeVisible();
    });

    test("a video's address: a good one is kept, one off the allowlist is refused in plain words", async ({ page }, testInfo) => {
      const touch = isTouch(testInfo);
      const dlg = await openSheet(page, item(page, "item:videos/kiln"), touch);
      await press(tile(dlg, "Section"), touch);
      await press(sheet(page, "Section").getByRole("button", { name: "Change the video address" }), touch);
      const link = sheet(page, "Video address");
      await expect(link.getByLabel("Video address")).toHaveValue(YOUTUBE);
      await axeClean(page);
      await link.getByLabel("Video address").fill("https://example.com/watch?v=1");
      await press(link.getByRole("button", { name: "Use this address" }), touch);
      await expect(link.getByRole("alert")).toContainText("isn't one this site can play");
      await expect(link.getByLabel("Video address")).toHaveAttribute("aria-invalid", "true");
      await link.getByLabel("Video address").fill("https://vimeo.com/76979871");
      await press(link.getByRole("button", { name: "Use this address" }), touch);
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(bar(page).getByText(mode.one)).toBeVisible();
    });
  });
}

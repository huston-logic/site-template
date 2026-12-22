import { expect, test } from "@playwright/test";
import { registry } from "../../src/blocks/definitions";
import { activate, assets, axeClean, BLOG_BUILT, changeWords, expectNoWrites, isTouch, openSheet, OPTIONAL_LINE, OTHER_PAGE, ownerSession, pageFiles, startWords, support, watch, webkitHeaders } from "./edit-sheet-support";

// Edit mode's documents in a real browser (design E15), at phone width, as the sheet shows them since build 5: a post's title on the
// post's own page, the phone in the footer, an optional line emptied and typed back, and the same in try-it mode. /owner/** is
// answered by the real Worker route code over the editor's fakes, as in edit-mode.spec.ts.
const POST = "item:posts/example";
const EMPTY = "This line will be removed";

test.describe("documents in Edit mode, at 390 wide", () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    // The ask box is on, so the test can show that a post page, which has no page file, offers no ask in its sheet.
    await ownerSession(page, context, browserName, { ...pageFiles(), ...(await support()).blogFiles() }, { ai: {}, assets });
  });

  test("a post's title and the footer phone are edited where they show, and a required line refuses empty", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    // A site whose blog is off (its page file is archived) builds no post pages: say so, since there is no post to edit.
    if (!BLOG_BUILT) {
      expect((await page.goto("/blog/example"))?.status()).toBe(404);
      await expect(page.locator('[data-hl-doc^="item:posts/"]')).toHaveCount(0);
      return;
    }
    await page.goto("/blog/example");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar).toBeVisible();
    await expect(bar.getByText("No unpublished changes")).toBeVisible();

    const title = page.locator(`[data-hl-doc="${POST}"] h1[data-hl-f="/title"]`);
    const summary = page.locator(`[data-hl-doc="${POST}"] [data-hl-f="/description"]`);
    const phone = page.locator('footer [data-hl-doc="settings:business"] [data-hl-f="/phone"]');
    await expect(title).toHaveAttribute("tabindex", "0");
    await expect(summary).toHaveAttribute("tabindex", "0");
    await expect(phone).toHaveAttribute("tabindex", "0");
    await axeClean(page);

    // A post page has no page file, so its sheet offers no ask and no suggestions.
    const dlg = await openSheet(page, title, touch, "Title");
    await expect(dlg.getByRole("button", { name: "Text", exact: true })).toBeVisible();
    await expect(dlg.getByRole("group", { name: "Suggestions" })).toHaveCount(0);
    // The ask row has nothing to aim at, so it leads to the Send screen.
    await expect(dlg.getByRole("button", { name: "Rewrite it for me" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(dlg).toBeHidden();
    await expect(title).not.toHaveAttribute("data-hl-target", /.*/);

    const original = await title.innerText();
    const box = await startWords(page, title, touch);
    await axeClean(page);
    // A required line refuses to be emptied, in words.
    if (touch) {
      await box.fill("");
      await box.press("Enter");
      await expect(page.getByRole("dialog").getByRole("alert")).toContainText("This line can't be empty.");
      await box.fill("A post title I typed");
      await box.press("Enter");
    } else {
      await page.keyboard.press("Control+A");
      await page.keyboard.press("Delete");
      await page.keyboard.press("Enter");
      await expect(page.getByRole("region", { name: "Edit text" })).toContainText("This line can't be empty.");
      await page.keyboard.type("A post title I typed");
      await page.keyboard.press("Enter");
    }
    await expect(title).toHaveText("A post title I typed");
    await expect(title).toHaveAttribute("data-hl-changed", "draft");
    await expect(bar.getByText("1 unpublished change")).toBeVisible();

    await phone.scrollIntoViewIfNeeded();
    await changeWords(page, phone, touch, "555 0199");
    await expect(phone).toHaveText("555 0199");
    await expect(bar.getByText("2 unpublished changes")).toBeVisible();

    // The draft is the owner's, so it shows on another page too: the footer phone, not the post.
    await page.goto(OTHER_PAGE.path);
    await expect(page.locator('footer [data-hl-f="/phone"]')).toHaveText("555 0199");
    await expect(bar.getByText("2 unpublished changes")).toBeVisible();
    await page.goto("/blog/example");
    await expect(title).toHaveText("A post title I typed");

    const before = bar.getByRole("button", { name: "Show before" });
    await activate(page, before, touch);
    await expect(title).toHaveText(original);
    await activate(page, before, touch);

    await activate(page, bar.getByRole("button", { name: "Review and publish" }), touch);
    const dialog = page.getByRole("dialog", { name: "Review your changes" });
    await expect(dialog).toContainText("A post title I typed");
    await expect(dialog).toContainText("555 0199");
    await axeClean(page);
  });

  test("an optional line is emptied, shows that it will be removed, and can be typed back", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
    // A site whose Home shows no optional line has nothing to empty: its page file holds none.
    if (!OPTIONAL_LINE) return;
    const intro = page.locator(OPTIONAL_LINE.selector).first();
    const original = await intro.innerText();

    await changeWords(page, intro, touch, "");
    await expect(intro).toHaveText(EMPTY);
    await expect(intro).toHaveAttribute("data-hl-empty", "");
    await expect(intro).toHaveAttribute("tabindex", "0");
    await expect(bar.getByText("1 unpublished change")).toBeVisible();
    await axeClean(page);

    await page.reload();
    await expect(intro).toHaveText(EMPTY);
    const box = await intro.boundingBox();
    expect(box!.height).toBeGreaterThan(10);

    // The marker is tapped like the words were, and the words field starts empty.
    const field = await startWords(page, intro, touch);
    if (touch) await expect(field).toHaveText("");
    else await expect(field).toHaveText("");
    if (touch) {
      await field.fill("Back for good");
      await field.press("Enter");
    } else {
      await page.keyboard.type("Back for good");
      await page.keyboard.press("Enter");
    }
    await expect(intro).toHaveText("Back for good");
    await expect(intro).not.toHaveAttribute("data-hl-empty", /.*/);

    await changeWords(page, intro, touch, original);
    await expect(intro).toHaveText(original);
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
  });
});

test("the showcase marks a team member's photo as the document's, and shows the example business details unmarked", async ({ page }) => {
  await page.goto("/blocks");
  // The checks follow the blocks this site has: a site without a block has none of its marks on the showcase.
  const has = (type: string): boolean => registry.some((def) => def.type === type);
  const photo = page.locator('[data-hl-doc="item:team/example"] [data-hl-f="/photo"]');
  if (has("team")) await expect(photo.first()).toBeAttached();
  else await expect(photo).toHaveCount(0);
  await expect(page.locator('[data-block="business-details"] [data-hl-doc]')).toHaveCount(0);
  await expect(page.locator('[data-block="business-details"] [data-hl-f]:not([data-hl-f="/heading"])')).toHaveCount(0);
});

test.describe("documents in try-it mode, at 390 wide", () => {
  test("a post title and the footer phone change in the tab, the empty marker shows, and nothing is sent", async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.setViewportSize({ width: 390, height: 844 });
    await webkitHeaders(page, browserName);
    const seen = watch(page);
    if (!BLOG_BUILT) {
      expect((await page.goto("/blog/example?try-it"))?.status()).toBe(404);
      await expect(page.locator('[data-hl-doc^="item:posts/"]')).toHaveCount(0);
      return;
    }
    await page.goto("/blog/example?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar).toBeVisible();
    await expect(bar.getByText("No changes yet")).toBeVisible();

    const title = page.locator(`[data-hl-doc="${POST}"] h1[data-hl-f="/title"]`);
    await expect(title).toHaveAttribute("tabindex", "0");
    await axeClean(page);
    const box = await startWords(page, title, touch);
    // A required line refuses to be emptied, in words.
    if (touch) {
      await box.fill("");
      await box.press("Enter");
      await expect(page.getByRole("dialog").getByRole("alert")).toContainText("This line can't be empty.");
      await box.fill("A demo title");
      await box.press("Enter");
    } else {
      await page.keyboard.press("Control+A");
      await page.keyboard.press("Delete");
      await page.keyboard.press("Enter");
      await expect(page.getByRole("region", { name: "Edit text" })).toContainText("This line can't be empty.");
      await page.keyboard.type("A demo title");
      await page.keyboard.press("Enter");
    }
    await expect(title).toHaveText("A demo title");
    const phone = page.locator('footer [data-hl-f="/phone"]');
    await phone.scrollIntoViewIfNeeded();
    await changeWords(page, phone, touch, "555 0123");
    await expect(phone).toHaveText("555 0123");
    await expect(bar.getByText("2 changes, only in this tab")).toBeVisible();
    await axeClean(page);

    expect(seen.some((r) => new URL(r.url()).pathname === "/_try-it/docs.json")).toBe(true);
    expectNoWrites(seen);
  });

  test("an optional line on the page is emptied and typed back in the tab", async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.setViewportSize({ width: 390, height: 844 });
    await webkitHeaders(page, browserName);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    if (!OPTIONAL_LINE) return;
    const intro = page.locator(OPTIONAL_LINE.selector).first();
    await changeWords(page, intro, touch, "");
    await expect(intro).toHaveText(EMPTY);
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();
    await axeClean(page);
  });
});

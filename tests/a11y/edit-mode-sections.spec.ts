import { expect, test, type Locator, type Page } from "@playwright/test";
import { registry } from "../../src/blocks/definitions";
import { partHeading } from "../../src/edit-mode/owner-words";
import { activate, ADD, assets, axeClean, changeWords, HEADLINE, isTouch, NEW_PAGE_HEADLINE, openScreen, order, ownerSession, press, SECOND_INDEX, SECOND_LINKED, SECOND_TEXT, sheet, type OwnerRig, openMore, SECOND_PART, asText, fromChanges, toReview } from "./edit-sheet-support";

// Edit mode's sections and new pages in a real browser (docs/superpowers/specs/2026-12-10-edit-mode-build-4-design.md, S9), at
// phone width, as the sheet shows them since build 5: a tap on a section's words opens the sheet, whose "This section" and "This page"
// rows add, move and remove sections and make a new page. Every /owner/** request is answered by the real Worker route code over the
// editor's fakes, as in edit-mode.spec.ts. The rig's static assets serve the build's own out/_sections/pieces.json, as the Worker's
// ASSETS binding does.
const FAQ = ADD.title;
const FAQ_PART = ADD.part;

const secondOf = (page: Page): Locator => page.locator(SECOND_TEXT.selector).first();

/** Opens More on a thing: it starts with the part of the page the thing is in (Move up, Move down, Hide, Remove). */
const sectionRows = openMore;

/** Opens the sheet on a thing and its New screen (Section, Page). */
async function newRows(page: Page, thing: Locator, touch: boolean): Promise<Locator> {
  const dlg = await openMore(page, thing, touch);
  return openScreen(page, dlg, "New", touch);
}

/** Opens the sheet on a thing and its Page screen (your pages, this page's details). */
async function pageRows(page: Page, thing: Locator, touch: boolean): Promise<Locator> {
  const dlg = await openMore(page, thing, touch);
  return openScreen(page, dlg, "Switch page", touch);
}

test.describe("sections and new pages in Edit mode, at 390 wide", () => {
  let rig: OwnerRig;
  test.beforeEach(async ({ page, context, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    rig = await ownerSession(page, context, browserName, undefined, { assets });
  });

  test("add, edit, move, remove and take back, make a new page with two sections, review, publish, go live and undo", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const before = await order(page);
    expect(before[0]).toBe(HEADLINE.block);

    // The top section cannot move or go, and says why (in the sheet's rows, not on a bar over the section).
    const heroHeading = page.locator(HEADLINE.selector).first();
    let dlg = await sectionRows(page, heroHeading, touch);
    await expect(dlg.getByRole("button", { name: "Remove", exact: true })).toHaveAttribute("aria-disabled", "true");
    await expect(dlg.getByRole("button", { name: "Move up", exact: true })).toHaveAttribute("aria-disabled", "true");
    await expect(dlg.getByText("This is the top of the page.", { exact: false }).first()).toBeVisible();
    await axeClean(page);
    await page.keyboard.press("Escape");
    await expect(dlg).toBeHidden();

    // Add a section from the picker, below the second one.
    dlg = await newRows(page, secondOf(page), touch);
    await press(dlg.getByRole("button", { name: "Section", exact: true }), touch);
    const picker = sheet(page, "Add a section");
    await expect(picker).toBeVisible();
    await expect(picker.getByRole("button", { name: new RegExp(`^${FAQ}`) })).toBeVisible();
    await axeClean(page);
    await press(picker.getByRole("button", { name: new RegExp(`^${FAQ}`) }), touch);
    await expect(picker).toBeHidden();
    // The new section has no bar over it: its quiet mark says where it is and that it is new, and focus is on the mark.
    const faqMark = page.getByRole("button", { name: new RegExp(`^Section ${SECOND_INDEX + 2} of \\d+: ${asText(FAQ_PART)}, new, not published$`) });
    await expect(faqMark).toBeAttached();
    await expect(faqMark).toBeFocused();
    await expect(bar.getByText(`Added ${FAQ_PART}, not published`)).toBeAttached();
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await expect(page.locator('[data-hl-sect="new"]')).toHaveCount(1);
    await axeClean(page);

    // Change its headline: the new section's words are tapped like any other.
    const headline = page.locator('[data-hl-sect="new"] [data-hl-f="/heading"]').first();
    await expect(headline).toHaveAttribute("tabindex", "0");
    await headline.scrollIntoViewIfNeeded();
    await changeWords(page, headline, touch, "What people ask first");
    await expect(headline).toHaveText("What people ask first");
    await expect(bar.getByText("2 changes", { exact: true })).toBeVisible();

    // Move it up: the move is announced and focus stays on Move up in the sheet.
    dlg = await sectionRows(page, headline, touch);
    await press(dlg.getByRole("button", { name: "Move up", exact: true }), touch);
    await expect(bar.getByText(new RegExp(`^Moved “What people ask first” up, now section ${SECOND_INDEX + 1} of \\d+$`))).toBeAttached();
    await expect(dlg.getByRole("button", { name: "Move up", exact: true })).toBeFocused();
    expect(await order(page)).toEqual([...before.slice(0, SECOND_INDEX), ADD.type, ...before.slice(SECOND_INDEX)]);
    await axeClean(page);
    await page.keyboard.press("Escape");
    await expect(dlg).toBeHidden();

    // Remove another section and take it back.
    if (!SECOND_LINKED) {
      dlg = await sectionRows(page, secondOf(page), touch);
      await press(dlg.getByRole("button", { name: "Remove", exact: true }), touch);
      await expect(dlg).toBeHidden();
      const gone = page.getByRole("group", { name: `Section removed, not published: ${SECOND_PART}` });
      await expect(gone.getByRole("button", { name: `Take back: ${SECOND_PART}` })).toBeFocused();
      await expect(page.locator('[data-hl-sect="removed"]')).toHaveCount(1);
      // The new part clear of the site's own header, which stays at the top: a button that has half scrolled under it is not there to press.
      await page.locator('[data-hl-b^="@"]').evaluate((node) => window.scrollBy({ top: node.getBoundingClientRect().top - 90, behavior: "instant" }));
      await axeClean(page);
      await press(gone.getByRole("button", { name: `Take back: ${SECOND_PART}` }), touch);
      await expect(page.locator('[data-hl-sect="removed"]')).toHaveCount(0);
    }

    // The draft is the owner's: it is still there after a reload.
    await page.reload();
    await expect(bar.getByText("2 changes", { exact: true })).toBeVisible();
    await expect(page.locator('[data-hl-sect="new"] [data-hl-f="/heading"]').first()).toHaveText("What people ask first");

    // A new page with two sections: This page, then New page.
    dlg = await newRows(page, heroHeading, touch);
    await press(dlg.getByRole("button", { name: "Page", exact: true }), touch);
    const form = sheet(page, "New page");
    await form.getByLabel("What is the page about?").fill("Our process");
    await expect(form.getByText("Its address will be /our-process")).toBeVisible();
    await form.getByLabel("Title on Google").fill("Our process");
    await form.getByLabel("The line under the title").fill("How I work with you, from the first call to the finished job, with the steps in between.");
    // The page's name is its name in the menu too: there is no choice to make.
    await expect(form.getByLabel("Show it in the menu")).toHaveCount(0);
    await axeClean(page);
    await press(form.getByRole("button", { name: "Make the page" }), touch);
    await expect(page).toHaveURL(/\/our-process$/);
    const note = page.getByRole("group", { name: "New page, not published" });
    await expect(note).toBeVisible();
    await expect(note.getByRole("link", { name: "Back to the home page" })).toBeVisible();
    const newHero = page.locator(`[data-hl-page="/our-process"] ${NEW_PAGE_HEADLINE.selector}`).first();
    await expect(newHero).toHaveText("Our process");
    await axeClean(page);

    for (const [title, named] of [[FAQ, FAQ_PART], ["Numbered steps", asText(`“${partHeading(registry.find((d) => d.type === "steps")!.example)}”`)]] as const) {
      dlg = await newRows(page, newHero, touch);
      await press(dlg.getByRole("button", { name: "Section", exact: true }), touch);
      await press(sheet(page, "Add a section").getByRole("button", { name: new RegExp(`^${title}`) }), touch);
      await expect(page.getByRole("button", { name: new RegExp(`^Section \\d+ of \\d+: ${named}, new, not published$`) })).toBeAttached();
    }
    // Each section goes right after the one that was tapped (the top one), so the last added is second.
    expect(await order(page)).toEqual([NEW_PAGE_HEADLINE.block, "steps", "faq"]);
    await axeClean(page);

    // Back to the home page, where the sheet offers a way to the new page; then review, publish and watch it go live.
    await press(note.getByRole("link", { name: "Back to the home page" }), touch);
    await expect(page).toHaveURL(/\/$/);
    await expect(bar.getByText(/\d+ changes?$/)).toBeVisible();
    dlg = await pageRows(page, heroHeading, touch);
    await expect(dlg.getByRole("button", { name: /^Our process/ })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dlg).toBeHidden();

    // Some of the new parts' example words are still there: the check says so above the changes, and never blocks.
    const review = await toReview(page, touch);
    await expect(review).toContainText("Our process");
    await expect(review).toContainText("What people ask first");
    await axeClean(page);
    await page.clock.install();
    await activate(page, review.getByRole("button", { name: "Publish anyway" }), touch);
    await expect(bar.getByText("Going live. About five minutes. You can close this.")).toBeVisible();
    // While a change is being published the sections cannot change: the sheet's rows say so and do nothing.
    dlg = await sectionRows(page, heroHeading, touch);
    await expect(dlg.getByRole("button", { name: "Move down", exact: true })).toHaveAttribute("aria-disabled", "true");
    await expect(dlg.getByText("This change is being published, so sections can't change until it is live.").first()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dlg).toBeHidden();

    rig.t.github.merge(1);
    await page.clock.fastForward(16_000);
    await expect(bar.getByText("Going live. About five minutes. You can close this.")).toBeVisible();
    rig.t.assets.commit = rig.t.github.pulls[0].mergeCommitSha;
    await page.clock.fastForward(16_000);
    await expect(bar.getByText("It's live.")).toBeVisible();

    await fromChanges(page, "Undo last change", touch);
    const undo = page.getByRole("dialog", { name: "Ready to publish" });
    await expect(undo).toBeVisible();
    await activate(page, undo.getByRole("button", { name: "Publish" }), touch);
    await expect(bar.getByText("Going live. About five minutes. You can close this.")).toBeVisible();
  });

  test("a new part taken out again leaves nothing behind: a line says Undo brings it back, and the keyboard is on the part after it", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const before = await order(page);
    let dlg = await newRows(page, secondOf(page), touch);
    await press(dlg.getByRole("button", { name: "Section", exact: true }), touch);
    await press(sheet(page, "Add a section").getByRole("button", { name: new RegExp(`^${ADD.title}`) }), touch);
    const heading = page.locator('[data-hl-sect="new"] [data-hl-f="/heading"]').first();
    await expect(heading).toHaveAttribute("tabindex", "0");
    dlg = await sectionRows(page, heading, touch);
    await press(dlg.getByRole("button", { name: "Remove", exact: true }), touch);
    await expect(dlg).toBeHidden();
    await expect(bar.getByRole("status").filter({ hasText: "Taken out. Undo brings it back." })).toBeVisible();
    await expect(bar.getByText(`Removed ${ADD.part}, not published. Undo brings it back.`)).toBeAttached();
    await expect(page.getByRole("group", { name: /^Section removed/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: new RegExp(`^Section ${SECOND_INDEX + 2} of ${before.filter((type) => type !== "").length}: `) })).toBeFocused();
    expect(await order(page)).toEqual(before);
    await expect(bar.getByText("No changes yet")).toBeAttached();
    await axeClean(page);
    await press(bar.getByRole("button", { name: /^Undo: removed / }), touch);
    await expect(page.locator('[data-hl-sect="new"]')).toHaveCount(1);
    await expect(bar.getByText("1 change", { exact: true })).toBeAttached();
  });
});

import { expect, test, type Page } from "@playwright/test";
import { registry } from "../../src/blocks/definitions";
import { partHeading } from "../../src/edit-mode/owner-words";
import { axeClean, isTouch, openOwnerDemo, openSheet, press, showcaseBlocksOf } from "./edit-sheet-support";

// Edit mode build 10 (L3): a page whose file already hides a section and a list item, as the build leaves it for the editor (an empty
// stand-in where the section was; the hidden entries listed in data-hl-hid, the marks numbered by the page). The page is made from the
// template's library sections (a highlights section and a list of questions), cut by hand the way the renderer cuts it, so no site's own
// pages or words matter.
const SECTION_NAME = registry.find((def) => def.type === "highlights")?.title ?? "Highlights";
/** What an owner reads: the section's own heading, never the design's title. */
const SECTION_PART = `“${partHeading(showcaseBlocksOf(["highlights"])[1]?.content)}”`;
const FIRST_QUESTION = String(((showcaseBlocksOf(["faq"])[1]?.content.items as { question: string }[]) ?? [])[0]?.question ?? "");

async function cutAsBuilt(page: Page): Promise<void> {
  await page.evaluate(
    ([name, label]) => {
      // The highlights section becomes the stand-in, numbered as the page numbers it.
      const section = document.querySelector('[data-block="highlights"][data-hl-b]')!;
      const stand = document.createElement("div");
      stand.setAttribute("data-hl-b", "1");
      stand.setAttribute("data-hl-gone", name!);
      section.replaceWith(stand);
      // The first question is hidden: its wrapper goes, and the marks of the one left count from 0 (as the page numbers them).
      const faq = document.querySelector('[data-block="faq"][data-hl-b]')!;
      faq.setAttribute("data-hl-b", "2");
      faq.querySelector("details")!.parentElement!.remove();
      faq.querySelectorAll("[data-hl-f]").forEach((node) => node.setAttribute("data-hl-f", node.getAttribute("data-hl-f")!.replace(/\/items\/1\//, "/items/0/")));
      faq.setAttribute("data-hl-hid", JSON.stringify([{ p: "/items", h: [{ i: 0, l: label }] }]));
    },
    [SECTION_NAME, FIRST_QUESTION],
  );
}

test.describe("a page that hides a section and a list item already, signed in, at 390 wide", () => {
  test("each hidden thing is a thin bar with Show again; a shown question's words go to its place in the file", async ({ page, browserName }, testInfo) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 390, height: 844 });
    const touch = isTouch(testInfo);
    await openOwnerDemo(page, browserName, ["highlights", "faq"], {
      fileBlocks: (blocks) => blocks.map((b, i) => (i === 1 ? { ...b, hidden: true } : i === 2 ? { ...b, content: { ...b.content, items: (b.content.items as object[]).map((item, n) => (n === 0 ? { ...item, hidden: true } : item)) } } : b)),
      domTweak: cutAsBuilt,
    });
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No changes yet")).toBeVisible({ timeout: 20_000 });
    const section = page.getByRole("group", { name: `Hidden: ${SECTION_PART}` });
    await expect(section).toBeVisible();
    expect((await section.getByRole("button", { name: /^Show again/ }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const item = page.getByRole("group", { name: new RegExp(`^Hidden: Question 1: ${FIRST_QUESTION.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`) });
    await expect(item).toBeVisible();
    await axeClean(page);

    // The question on the page is the file's second one: a change to its words is a change at /items/1.
    const question = page.locator('[data-block="faq"] [data-hl-f$="/question"]');
    await expect(question).toHaveCount(1);
    await expect(question).toHaveAttribute("data-hl-f", "/items/1/question");
    await question.scrollIntoViewIfNeeded();
    await openSheet(page, question, touch, "Question");
    await page.keyboard.press("Escape");

    // Show again on the section: nothing shows until publish, so the bar says so and offers Hide again.
    await press(section.getByRole("button", { name: /^Show again/ }), touch);
    const willShow = page.getByRole("group", { name: `Will show when published: ${SECTION_PART}` });
    await expect(willShow).toBeVisible();
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await press(willShow.getByRole("button", { name: /^Hide again/ }), touch);
    await expect(page.getByRole("group", { name: `Hidden: ${SECTION_PART}` })).toBeVisible();
    await expect(bar.getByText("No changes yet")).toBeVisible();

    // Show again on the item.
    await press(item.getByRole("button", { name: /^Show again/ }), touch);
    await expect(page.getByRole("group", { name: /^Will show when published: Question 1/ })).toBeVisible();
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await press(bar.getByRole("button", { name: /^Undo/ }), touch);
    await expect(page.getByRole("group", { name: /^Hidden: Question 1/ })).toBeVisible();
  });
});

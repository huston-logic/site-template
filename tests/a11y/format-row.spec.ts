// The Format row stays one line on a phone, signed in and in the demo; Done never keeps marks a visitor would read as stars; the review
// says where each side's links go; and an offer's two long buttons leave its words their room.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { rowsShowcaseRoute } from "../../src/lib/routes";
import { activate, axeClean, isTouch, openOwnerDemo, openTryDemo, press, sheet } from "./edit-sheet-support";

const paragraph = (page: Page): Locator => page.locator('[data-block="prose"] [data-hl-f="/paragraphs/0/text"]').first();
const editing = (page: Page, touch: boolean): Locator => (touch ? page.getByRole("dialog") : page.getByRole("region", { name: "Edit text" }));

async function startWords(page: Page, touch: boolean): Promise<Locator> {
  await paragraph(page).scrollIntoViewIfNeeded();
  await press(paragraph(page), touch);
  const box = touch ? page.getByRole("dialog").getByRole("textbox").first() : page.locator("[data-hl-editing][contenteditable]");
  await expect(box).toBeFocused();
  return box;
}

for (const demo of [false, true]) {
  const where = demo ? "in the demo" : "signed in";
  test(`${where}: Format's longest row is one line at 390 and 320 wide, and every button can be reached`, async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.setViewportSize({ width: 390, height: 844 });
    if (demo) await openTryDemo(page, browserName, ["prose"]);
    else await openOwnerDemo(page, browserName, ["prose"], {});
    await startWords(page, touch);
    await press(editing(page, touch).getByRole("button", { name: "Format", exact: true }), touch);
    const row = page.getByRole("group", { name: "Format" });
    const buttons = row.getByRole("button");
    await expect(buttons).toHaveText(["Bold", "Italic", "Link", "List", "New line"]);
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      const boxes = await buttons.evaluateAll((all) => all.map((one) => one.getBoundingClientRect().toJSON() as DOMRect));
      expect(new Set(boxes.map((box) => Math.round(box.top))).size, `${width}: lines`).toBe(1);
      for (const box of boxes) {
        expect(box.height, `${width}: height`).toBeGreaterThanOrEqual(44);
        expect(box.width, `${width}: width`).toBeGreaterThanOrEqual(44);
      }
      // Even in the wide font of CI's machines the row needs no swipe; larger letters may, and then each button still comes whole into view.
      expect(await row.evaluate((node) => node.scrollWidth <= node.clientWidth), `${width}: no swipe needed`).toBe(true);
      for (const at of [0, 4]) {
        await buttons.nth(at).evaluate((node) => node.scrollIntoView({ inline: "nearest", block: "nearest" }));
        const [box, room] = [await buttons.nth(at).boundingBox(), await row.boundingBox()];
        expect(box!.x, `${width}: button ${at}`).toBeGreaterThanOrEqual(room!.x - 0.5);
        expect(box!.x + box!.width, `${width}: button ${at}`).toBeLessThanOrEqual(room!.x + room!.width + 0.5);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${width}: the page does not scroll sideways`).toBe(true);
      await axeClean(page);
      await row.evaluate((node) => { for (const one of node.querySelectorAll<HTMLElement>("button")) one.style.fontSize = "28px"; });
      expect(await row.evaluate((node) => { node.scrollLeft = 1e4; return node.lastElementChild!.getBoundingClientRect().right <= node.getBoundingClientRect().right + 0.5; }), `${width}: twice the size, the last button by a swipe`).toBe(true);
      await row.evaluate((node) => { node.scrollLeft = 0; for (const one of node.querySelectorAll<HTMLElement>("button")) one.style.fontSize = ""; });
      const shots = process.env.HL_SHOTS;
      if (shots) await page.screenshot({ path: `${shots}/row-${demo ? "demo" : "owner"}-${testInfo.project.name}-${width}.png` });
    }
  });
}

test("Done asks for a space when bold and italic words run together, and keeps the words once it is there", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await page.setViewportSize({ width: 390, height: 844 });
  await openTryDemo(page, browserName, ["prose"]);
  const box = await startWords(page, touch);
  // What the box holds once the space between a bold and an italic word is taken out.
  await box.evaluate((node) => {
    const strong = document.createElement("strong");
    strong.textContent = "Free";
    const em = document.createElement("em");
    em.textContent = "today";
    node.replaceChildren(strong, em);
    node.dispatchEvent(new InputEvent("input", { bubbles: true }));
  });
  const done = editing(page, touch).getByRole("button", { name: "Done", exact: true });
  await press(done, touch);
  await expect(editing(page, touch).getByRole("alert")).toHaveText("Put a space between the bold and italic words, or take the star out of them, then press Done.");
  await axeClean(page);
  await box.evaluate((node) => {
    node.insertBefore(document.createTextNode(" "), node.lastChild);
    node.dispatchEvent(new InputEvent("input", { bubbles: true }));
  });
  await press(done, touch);
  await expect(page.locator("[data-hl-editing]")).toHaveCount(0);
  await expect(paragraph(page).locator("strong")).toHaveText("Free");
  await expect(paragraph(page).locator("em")).toHaveText("today");
});

test("the old and new words say where their links go, even when they read the same", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const OLD = "Follow us on [Instagram](https://www.instagram.com/first).";
  await openOwnerDemo(page, browserName, ["prose"], {
    fileBlocks: (blocks) => blocks.map((block) => (block.type === "prose" ? { ...block, content: { ...block.content, paragraphs: [{ text: OLD }] } } : block)),
  });
  const box = await startWords(page, touch);
  await box.press("ControlOrMeta+a");
  await page.keyboard.type("Follow us on [Instagram](https://www.instagram.com/second).");
  await press(editing(page, touch).getByRole("button", { name: "Done", exact: true }), touch);
  await expect(page.locator("[data-hl-editing]")).toHaveCount(0);
  await activate(page, page.getByRole("region", { name: "Edit mode" }).getByRole("button", { name: "Publish", exact: true }), touch);
  const review = sheet(page, /ready|before/i);
  await review.getByText("See the old and new words").click();
  await expect(review.getByRole("definition")).toHaveText(["Follow us on Instagram.", "Link: https://www.instagram.com/first", "Follow us on Instagram.", "Link: https://www.instagram.com/second"]);
  await axeClean(page);
});

test("an offer's two long buttons leave its words their room at 1024 and 1280 wide", async ({ page }) => {
  for (const width of [1024, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(rowsShowcaseRoute);
    const words = await page.evaluate(() => {
      for (const offer of document.querySelectorAll('[data-block="offer"]')) {
        const labels = [...offer.querySelectorAll<HTMLElement>("a[href]")];
        const heading = offer.querySelector("h2");
        if (labels.length !== 2 || !heading || getComputedStyle(heading.parentElement!.parentElement!).display !== "flex") continue;
        // The longest labels the two may have: 32 letters, and 40 for the second.
        labels[0].textContent = "Book your spring package by 5 pm";
        labels[1].textContent = "See everything the spring package covers";
        return heading.parentElement!.getBoundingClientRect().width;
      }
      return null;
    });
    expect(words, `${width}: a panel with two buttons is on the page`).not.toBeNull();
    expect(words!, `${width}: the words' room`).toBeGreaterThanOrEqual(360);
  }
});

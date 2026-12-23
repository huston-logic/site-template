import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, assets, axeClean, headline, HEADLINE_LABEL, HEADLINE_RAW, OTHER_PAGE, isTouch, ownerSession, pageFiles, sheet, startWords, openAsk } from "./edit-sheet-support";

// Edit mode, build 10 (PR C) in a real browser at 390 wide, signed in as the owner, over the Worker's real routes and the editor's fakes:
// the same words elsewhere (E1, an offer after the save since build 12), a medium ask's reach (E2) and the optional note before a request goes (B1).
// The built Home headline: Contact's is made the same words in the rig, which is what the editor reads (the built page itself is not rewritten).
const SAME = HEADLINE_RAW;

/** The built pages, with Contact's headline the same words as Home's, so the words stand in two places. */
function twoPlaces(): Record<string, string> {
  const files = pageFiles();
  const other = JSON.parse(files[OTHER_PAGE.file]) as { blocks: { content: Record<string, unknown> }[] };
  other.blocks[0].content[OTHER_PAGE.text.pointer.slice(1)] = SAME;
  return { ...files, [OTHER_PAGE.file]: JSON.stringify(other, null, 2) + "\n" };
}

async function ready(page: Page): Promise<Locator> {
  await page.goto("/");
  const bar = page.getByRole("region", { name: "Edit mode" });
  await expect(bar.getByText("No changes yet")).toBeVisible();
  return bar;
}

/** Types the words into the open editing box (the top card on a touch screen, the headline itself with the keyboard) and presses Enter. */
async function typeWords(page: Page, box: Locator, touch: boolean, text: string): Promise<void> {
  if (touch) await box.fill(text);
  else {
    await page.keyboard.press("Control+A");
    await page.keyboard.type(text);
  }
  await page.keyboard.press("Enter");
}
const BAR = "Edit mode";
const also = (page: Page): Locator => page.getByRole("region", { name: BAR }).locator(".over").getByText("Also in 1 other place. Change that too?");
const changeToo = (page: Page): Locator => page.getByRole("button", { name: "Change it too", exact: true });

test.describe("the same words elsewhere, signed in, at 390 wide", () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await ownerSession(page, context, browserName, twoPlaces(), { assets });
  });

  test("the words are saved at once; one quiet line offers the other place, and changing it is one Undo step", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const bar = await ready(page);
    await expect(headline(page)).toHaveText(SAME);
    const box = await startWords(page, headline(page), touch);
    await typeWords(page, box, touch, "Welcome in");
    await expect(headline(page)).toHaveText("Welcome in");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(also(page)).toBeVisible();
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    expect((await changeToo(page).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await axeClean(page);
    await activate(page, changeToo(page), touch);
    await expect(also(page)).toHaveCount(0);
    await expect(bar.getByText("2 changes", { exact: true })).toBeVisible();
    await expect(bar.getByText("Changed in the other place too.")).toBeVisible();
    // Both places are rows of the change list; one Undo takes the second back and leaves the first.
    await activate(page, bar.getByRole("button", { name: "2 changes" }), touch);
    await expect(sheet(page, "Your changes").getByRole("listitem")).toHaveCount(2);
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog.sheet")).toBeHidden();
    await activate(page, bar.getByRole("button", { name: /^Undo: / }), touch);
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await expect(headline(page)).toHaveText("Welcome in");
  });

  for (const [line, good] of [["an offer", false], ["the line after it", true]] as const) {
    test(`at the very end of the page a tap lands on what is under the finger, with ${line} showing above the bar`, async ({ page }, testInfo) => {
      const touch = isTouch(testInfo);
      if (!touch) await page.setViewportSize({ width: 1280, height: 800 });
      const bar = await ready(page);
      const box = await startWords(page, headline(page), touch);
      await typeWords(page, box, touch, "Come on in");
      await expect(also(page)).toBeVisible();
      if (good) {
        await activate(page, changeToo(page), touch);
        await expect(bar.getByText("Changed in the other place too.")).toBeVisible();
      }
      // The bar is still taking its shape while the save is being read back: what is measured below is measured after that.
      await expect.poll(() => page.evaluate(async () => {
        const room = (): string => document.body.style.paddingBottom;
        const was = room();
        for (let n = 0; n < 5; n += 1) {
          await new Promise((done) => setTimeout(done, 80));
          if (room() !== was) return false;
        }
        return true;
      })).toBe(true);
      await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
      const thing = page.locator('footer [data-hl-f="/phone"]');
      if (!touch) await headline(page).evaluate((node: HTMLElement) => node.focus({ preventScroll: true }));
      // The line's own room is in the page, so there is something to lose.
      const at = (await thing.boundingBox())!;
      const [x, y] = [at.x + at.width / 2, at.y + at.height / 2];
      const under = (): Promise<boolean> => thing.evaluate((node, point) => node.contains(document.elementFromPoint(point.x, point.y)) || !!document.elementFromPoint(point.x, point.y)?.contains(node), { x, y });
      expect(await under()).toBe(true);
      if (touch) await page.touchscreen.tap(x, y);
      else {
        // Pressed, held a moment and let go, as a hand does.
        await page.mouse.move(x, y);
        await page.mouse.down();
        // Longer than the editor waits after a press: the headline had the focus, and losing it is not the window losing it.
        await page.waitForTimeout(600);
        expect((await thing.boundingBox())!.y).toBeCloseTo(at.y, 0);
        await page.mouse.up();
      }
      await expect(sheet(page, "Phone, email and address")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.locator("dialog[open]")).toHaveCount(0);
      // The room goes once the tap is over.
      await expect.poll(() => page.evaluate(() => {
        const root = document.getElementById("hl-edit-host")!.shadowRoot!;
        const over = root.querySelector<HTMLElement>(".over")!;
        return parseFloat(document.body.style.paddingBottom) - root.querySelector<HTMLElement>(".bar")!.offsetHeight - ([...over.children].some((n) => (n as HTMLElement).offsetHeight > 1) ? over.offsetHeight : 0);
      })).toBeLessThan(2);
    });
  }

  test("Escape sends the offer away, and its button says what it agrees to", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await ready(page);
    const box = await startWords(page, headline(page), touch);
    await typeWords(page, box, touch, "Come on in");
    await expect(also(page)).toBeVisible();
    await expect(changeToo(page)).toHaveAccessibleDescription("Also in 1 other place. Change that too?");
    await changeToo(page).focus();
    await page.keyboard.press("Escape");
    await expect(also(page)).toHaveCount(0);
    await expect(page.getByRole("region", { name: BAR }).getByRole("button", { name: "Quick changes", exact: true })).toBeFocused();
  });

  test("the other page has the new words too", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await ready(page);
    const box = await startWords(page, headline(page), touch);
    await typeWords(page, box, touch, "Come on in");
    await activate(page, changeToo(page), touch);
    const bar = page.getByRole("region", { name: BAR });
    await expect(bar.getByText("2 changes", { exact: true })).toBeVisible();
    await page.goto(OTHER_PAGE.path);
    await expect(bar.getByText("2 changes", { exact: true })).toBeVisible();
    await expect(page.locator(OTHER_PAGE.text.selector).first()).toHaveText("Come on in");
  });

  test("the line goes at the next tap and changes nothing; words that stand nowhere else are not asked about", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const bar = await ready(page);
    let box = await startWords(page, headline(page), touch);
    await typeWords(page, box, touch, "Welcome in");
    await expect(also(page)).toBeVisible();
    if (touch) await page.touchscreen.tap(195, 420);
    else await page.mouse.click(195, 420);
    await expect(also(page)).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.locator("[contenteditable]")).toHaveCount(0);
    await expect(page.locator("dialog.sheet")).toBeHidden();
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    const asked = page.waitForResponse((r) => new URL(r.url()).pathname === "/owner/edit/same");
    box = await startWords(page, headline(page), touch);
    await typeWords(page, box, touch, "Welcome back");
    await expect(headline(page)).toHaveText("Welcome back");
    await asked;
    await expect(also(page)).toHaveCount(0);
  });
});

test.describe("a medium ask's reach, signed in, at 390 wide", () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await ownerSession(page, context, browserName, undefined, { ai: {}, assets });
  });

  async function sayBack(page: Page, words: string, touch: boolean): Promise<Locator> {
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No changes yet")).toBeVisible();
    await openAsk(page, headline(page), touch, HEADLINE_LABEL);
    const view = sheet(page);
    await view.getByLabel("Ask for a change").fill(words);
    await activate(page, view.getByRole("button", { name: "Send", exact: true }), touch);
    await expect(view.getByText("Here is what I think you want:")).toBeVisible();
    return view;
  }

  test("the say-back states its reach and a switch changes it before Build; Build sends the choice", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const view = await sayBack(page, "make over the whole site", touch);
    await expect(view.getByText("Reach: the whole site")).toBeVisible();
    const toPage = view.getByRole("button", { name: "Switch to this page", exact: true });
    expect((await toPage.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect((await view.boundingBox())!.height).toBeLessThanOrEqual(844 * 0.6);
    await axeClean(page);
    await activate(page, toPage, touch);
    await expect(view.getByText("Reach: this page")).toBeVisible();
    await expect(view.getByRole("button", { name: "Switch to the whole site", exact: true })).toBeFocused();
    const sent = page.waitForRequest((request) => new URL(request.url()).pathname === "/owner/edit/ask/build");
    await activate(page, view.getByRole("button", { name: "Build", exact: true }), touch);
    expect((await sent).postDataJSON()).toEqual({ reach: "page" });
    await expect(page.locator("dialog.sheet")).toBeHidden();
    await expect(headline(page)).toHaveText("A fresh second line");
  });

  test("an ask about this page says so, can be switched to the whole site, and the choice goes with Build", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const view = await sayBack(page, "make over the home page", touch);
    await expect(view.getByText("Reach: this page")).toBeVisible();
    await activate(page, view.getByRole("button", { name: "Switch to the whole site", exact: true }), touch);
    await expect(view.getByText("Reach: the whole site")).toBeVisible();
    await axeClean(page);
    const sent = page.waitForRequest((request) => new URL(request.url()).pathname === "/owner/edit/ask/build");
    await activate(page, view.getByRole("button", { name: "Build", exact: true }), touch);
    expect((await sent).postDataJSON()).toEqual({ reach: "site" });
    await expect(page.locator("dialog.sheet")).toBeHidden();
  });
});

test.describe("the note before a request goes, signed in, at 390 wide", () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await ownerSession(page, context, browserName, undefined, { ai: {}, assets });
  });

  async function bigAsk(page: Page, touch: boolean): Promise<Locator> {
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No changes yet")).toBeVisible();
    await openAsk(page, headline(page), touch, HEADLINE_LABEL);
    const view = sheet(page);
    await view.getByLabel("Ask for a change").fill("add a calculator that works out my prices");
    await activate(page, view.getByRole("button", { name: "Send", exact: true }), touch);
    await expect(view.getByText("This needs Huston Logic to build.")).toBeVisible();
    return view;
  }

  test("Send opens one more step with an optional box, Send and Skip; the note goes with the write-up", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const view = await bigAsk(page, touch);
    await activate(page, view.getByRole("button", { name: "Send this to Huston Logic", exact: true }), touch);
    const note = view.getByLabel("Anything else you want Grant to know? (optional)");
    await expect(note).toBeVisible();
    await expect(note).toBeFocused();
    await expect(note).toHaveAttribute("maxlength", "500");
    for (const name of ["Send", "Skip"]) expect((await view.getByRole("button", { name, exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect((await view.boundingBox())!.height).toBeLessThanOrEqual(844 * 0.6);
    await axeClean(page);
    await note.fill("It is for my spring sale.");
    const sent = page.waitForRequest((request) => new URL(request.url()).pathname === "/owner/edit/ask/send");
    await activate(page, view.getByRole("button", { name: "Send", exact: true }), touch);
    expect((await sent).postDataJSON()).toEqual({ note: "It is for my spring sale." });
    await expect(view.getByText(/Recorded for Huston Logic as request 1/)).toBeVisible();
    await expect(note).toBeHidden();
  });

  test("Skip sends without a note", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const view = await bigAsk(page, touch);
    await activate(page, view.getByRole("button", { name: "Send this to Huston Logic", exact: true }), touch);
    await view.getByLabel("Anything else you want Grant to know? (optional)").fill("This is not sent.");
    const sent = page.waitForRequest((request) => new URL(request.url()).pathname === "/owner/edit/ask/send");
    await activate(page, view.getByRole("button", { name: "Skip", exact: true }), touch);
    expect((await sent).postDataJSON()).toEqual({});
    await expect(view.getByText(/Recorded for Huston Logic as request 1/)).toBeVisible();
  });
});

test.describe("the note on the sheet's own Send screen, signed in, at 390 wide", () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await ownerSession(page, context, browserName, undefined, { assets });
  });

  async function sendScreen(page: Page, touch: boolean): Promise<Locator> {
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No changes yet")).toBeVisible();
    const dlg = await openAsk(page, headline(page), touch, HEADLINE_LABEL);
    // The ask box is off: the words typed in the line are offered to Huston Logic, with the words filled in.
    await dlg.getByLabel("Ask for a change").fill("Please add a gallery.");
    await activate(page, dlg.getByRole("button", { name: "Send", exact: true }), touch);
    await expect(dlg.getByText("That needs the ask box, which isn't on for this site.")).toBeVisible();
    await activate(page, dlg.getByRole("button", { name: "Send this to Huston Logic", exact: true }), touch);
    const view = sheet(page, "Send this to Huston Logic");
    await expect(view).toBeVisible();
    await expect(view.getByLabel("What would you like Huston Logic to do?")).toHaveValue("Please add a gallery.");
    await view.getByLabel("What would you like Huston Logic to do?").fill("Please add a gallery.");
    await activate(page, view.getByRole("button", { name: "Send this to Huston Logic", exact: true }), touch);
    return view;
  }

  test("the words step aside for the note; Send carries it and a failed or sent request puts the screen back", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const view = await sendScreen(page, touch);
    const note = view.getByLabel("Anything else you want Grant to know? (optional)");
    await expect(note).toBeFocused();
    await expect(view.getByLabel("What would you like Huston Logic to do?")).toBeHidden();
    await note.fill("No rush.");
    const sent = page.waitForRequest((request) => new URL(request.url()).pathname === "/owner/edit/request");
    await activate(page, view.getByRole("button", { name: "Send", exact: true }), touch);
    expect((await sent).postDataJSON()).toEqual({ words: "Please add a gallery.", page: "/", what: expect.any(String), note: "No rush." });
    await expect(view.getByRole("status")).toContainText("Recorded for Huston Logic as request 1");
    await expect(view.getByLabel("What would you like Huston Logic to do?")).toBeVisible();
    await expect(view.getByLabel("What would you like Huston Logic to do?")).toHaveValue("");
  });

  test("Skip sends the request without a note", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const view = await sendScreen(page, touch);
    const sent = page.waitForRequest((request) => new URL(request.url()).pathname === "/owner/edit/request");
    await activate(page, view.getByRole("button", { name: "Skip", exact: true }), touch);
    const body = (await sent).postDataJSON() as Record<string, unknown>;
    expect(body.note).toBeUndefined();
    expect(body.words).toBe("Please add a gallery.");
    await expect(view.getByRole("status")).toContainText("Recorded for Huston Logic as request 1");
  });
});


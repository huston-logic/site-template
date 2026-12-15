import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, assets, axeClean, headline, HEADLINE_LABEL, HEADLINE_RAW, OTHER_PAGE, SECOND_TEXT, isTouch, openScreen, openSheet, ownerSession, pageFiles, sheet, startWords } from "./edit-sheet-support";

// Edit mode, build 10 (PR C) in a real browser at 390 wide, signed in as the owner, over the Worker's real routes and the editor's fakes:
// "Just this one, or everywhere" (E1), a medium ask's reach (E2) and the optional note before a request goes (B1).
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
  await expect(bar.getByText("No unpublished changes")).toBeVisible();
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
const question = (page: Page): Locator => page.getByRole("dialog", { name: "Change it everywhere?" });

test.describe("just this one, or everywhere, signed in, at 390 wide", () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await ownerSession(page, context, browserName, twoPlaces(), { assets });
  });

  test("the question lists the other places; Everywhere changes them all as one step, one row each, and one Undo takes them back", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const bar = await ready(page);
    await expect(headline(page)).toHaveText(SAME);
    const box = await startWords(page, headline(page), touch);
    await typeWords(page, box, touch, "Welcome in");

    const ask = question(page);
    await expect(ask).toBeVisible();
    await expect(ask.getByText("These words are in 1 other place:")).toBeVisible();
    await expect(ask.getByRole("listitem")).toHaveText([`${OTHER_PAGE.text.label} on ${OTHER_PAGE.name}`]);
    for (const name of ["Just this one", "Everywhere it appears (2 places)", "Keep editing"]) {
      const b = ask.getByRole("button", { name, exact: true });
      await expect(b).toBeVisible();
      expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await expect(ask.getByRole("button", { name: "Just this one", exact: true })).toBeFocused();
    await axeClean(page);

    await activate(page, ask.getByRole("button", { name: "Everywhere it appears (2 places)", exact: true }), touch);
    await expect(ask).toBeHidden();
    await expect(headline(page)).toHaveText("Welcome in");
    await expect(bar.getByText("2 unpublished changes")).toBeVisible();
    const undo = bar.getByRole("button", { name: /^Undo: everywhere: .+ \u2192 Welcome in/ });
    await expect(undo).toBeVisible();
    // Both places are rows of the change list.
    await activate(page, bar.getByRole("button", { name: "2 unpublished changes" }), touch);
    const list = sheet(page, "Your changes");
    await expect(list.getByRole("listitem")).toHaveCount(2);
    await expect(list.getByText(OTHER_PAGE.name, { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog.sheet")).toBeHidden();

    await activate(page, undo, touch);
    await expect(headline(page)).toHaveText(SAME);
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
    // The other page was put back too.
    await page.goto(OTHER_PAGE.path);
    await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No unpublished changes")).toBeVisible();
  });

  test("Everywhere is saved on the other page too, and shows there", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await ready(page);
    const box = await startWords(page, headline(page), touch);
    await typeWords(page, box, touch, "Come on in");
    await activate(page, question(page).getByRole("button", { name: /^Everywhere it appears/ }), touch);
    await expect(headline(page)).toHaveText("Come on in");
    await page.goto(OTHER_PAGE.path);
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("2 unpublished changes")).toBeVisible();
    await expect(page.locator(OTHER_PAGE.text.selector).first()).toHaveText("Come on in");
    await expect(bar.getByRole("button", { name: /^Undo: everywhere: / })).toBeVisible();
  });

  test("Just this one changes only this place, and Keep editing saves nothing and stays in the words", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const bar = await ready(page);
    let box = await startWords(page, headline(page), touch);
    await typeWords(page, box, touch, "Welcome in");
    await activate(page, question(page).getByRole("button", { name: "Keep editing", exact: true }), touch);
    await expect(question(page)).toBeHidden();
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
    // Still typing: the words are there, and Escape closes the editing without a change.
    if (touch) await expect(page.getByRole("dialog").locator("[contenteditable]")).toHaveText("Welcome in");
    else await expect(page.locator("[contenteditable]")).toHaveText("Welcome in");
    await page.keyboard.press("Enter");
    await expect(question(page)).toBeVisible();
    await activate(page, question(page).getByRole("button", { name: "Just this one", exact: true }), touch);
    await expect(headline(page)).toHaveText("Welcome in");
    await expect(bar.getByText("1 unpublished change")).toBeVisible();
    await expect(bar.getByRole("button", { name: /^Undo: headline on Home/ })).toBeVisible();

    // The old words now stand in one place only, so a second change is saved without asking.
    box = await startWords(page, headline(page), touch);
    await typeWords(page, box, touch, "Welcome back");
    await expect(question(page)).toHaveCount(0);
    await expect(headline(page)).toHaveText("Welcome back");
  });

  test("Escape on the question keeps editing, and words that stand nowhere else are saved without asking", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const bar = await ready(page);
    const box = await startWords(page, headline(page), touch);
    await typeWords(page, box, touch, "Welcome in");
    await expect(question(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(question(page)).toBeHidden();
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
  });

  test("a change on a page whose words stand nowhere else is not asked about", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const bar = await ready(page, );
    const other = page.locator(SECOND_TEXT.selector).first();
    await other.scrollIntoViewIfNeeded();
    const box = await startWords(page, other, touch);
    await typeWords(page, box, touch, "Things we do");
    await expect(question(page)).toHaveCount(0);
    await expect(bar.getByText("1 unpublished change")).toBeVisible();
  });
});

test.describe("a medium ask's reach, signed in, at 390 wide", () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await ownerSession(page, context, browserName, undefined, { ai: {}, assets });
  });

  async function sayBack(page: Page, words: string, touch: boolean): Promise<Locator> {
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No unpublished changes")).toBeVisible();
    const dlg = await openSheet(page, headline(page), touch, HEADLINE_LABEL);
    const text = await openScreen(page, dlg, "Text", touch);
    await activate(page, text.getByRole("button", { name: "Rewrite it for me", exact: true }), touch);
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
    await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No unpublished changes")).toBeVisible();
    const dlg = await openSheet(page, headline(page), touch, HEADLINE_LABEL);
    const text = await openScreen(page, dlg, "Text", touch);
    await activate(page, text.getByRole("button", { name: "Rewrite it for me", exact: true }), touch);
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
    await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No unpublished changes")).toBeVisible();
    const dlg = await openSheet(page, headline(page), touch, HEADLINE_LABEL);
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


import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, assets, axeClean, CARD_PARTS, HEADLINE, ownerSession, fromChanges, isTouch, JPEG, chooseFile, openMore, openOwnerDemo, openScreen, openTryDemo, openThing, press, sheet, tile, typingBox } from "./edit-sheet-support";
import { partHeading } from "../../src/edit-mode/owner-words";
import { openSample } from "./taps/driver";

// Edit mode build 12, PR 2, what the first-time owners and the review found: More starts with the part of the page itself, lines that
// wait for the sheet to close, a card and a sheet that never hold the owner back, and names a screen reader can use.
const open = async (page: Page, browserName: string, types: readonly string[]): Promise<Locator> => {
  await openOwnerDemo(page, browserName, types);
  const bar = page.getByRole("region", { name: "Edit mode" });
  await expect(bar.getByText("No changes yet")).toBeVisible();
  return bar;
};
const part = (page: Page): Locator => sheet(page, "More").getByRole("group", { name: "This part of the page" });
const heading = (page: Page, block: string): Locator => page.locator(`[data-block="${block}"] [data-hl-f="/heading"]`).first();
const barButton = (bar: Locator, name: string): Locator => bar.getByRole("button", { name, exact: true });
/** What the editor's own root has focus on. */
const focused = (page: Page): Promise<string> => page.evaluate(() => document.getElementById("hl-edit-host")?.shadowRoot?.activeElement?.textContent ?? "");

test.beforeEach(async ({ page }, testInfo) => {
  await page.setViewportSize(isTouch(testInfo) ? { width: 390, height: 844 } : { width: 1280, height: 800 });
});

test("More starts with Quick changes and the part of the page; from the bar there is no such group, and focus comes back to the button", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const bar = await open(page, browserName, ["highlights", "faq"]);
  const words = partHeading({ heading: (await heading(page, "faq").innerText()).trim() });
  const more = await openMore(page, heading(page, "faq"), touch);
  await expect(more.locator(".sbody > div > *").nth(1)).toHaveAttribute("aria-labelledby", "hl-part-label");
  await expect(part(page).locator(".partsub")).toHaveText(`\u201c${words}\u201d`);
  await expect(part(page).getByRole("button")).toHaveText(["Move up", "Move down", "Duplicate", "Hide", "Remove", "How this part looks"]);
  await expect(tile(more, "Section")).toHaveCount(0);
  await axeClean(page);
  await press(tile(more, "Hide"), touch);
  await expect(page.getByRole("group", { name: /^Hidden, not published: / })).toBeVisible();
  await expect(bar.getByText("1 change", { exact: true })).toBeVisible();

  await activate(page, barButton(bar, "Quick changes"), touch);
  await expect(sheet(page, "What do you want to do?")).toBeVisible();
  await expect(sheet(page, "What do you want to do?").getByRole("group", { name: "This part of the page" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sheet")).toBeHidden();
  await expect.poll(() => focused(page)).toBe("Quick changes");
});

test("what cannot change is named by where it is, and a form with its own Save has no Ask and More", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openSample(page, browserName);
  for (const [where, title] of [["body header", "Top of every page"], ["body footer", "Bottom of every page"]] as const) {
    const box = (await page.locator(where).first().boundingBox())!;
    await page.locator(where).first().scrollIntoViewIfNeeded();
    const at = { position: { x: Math.round(box.width / 2), y: where === "body footer" ? 60 : 4 } };
    await (touch ? page.locator(where).first().tap(at) : page.locator(where).first().click(at));
    await expect(sheet(page, title)).toBeVisible();
    await expect(sheet(page, title).getByText("This is part of every page. Huston Logic can change it for you.")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog.sheet")).toBeHidden();
  }
  const hours = page.locator('main [data-block="business-details"] [data-hl-f="/hours"]').first();
  await hours.scrollIntoViewIfNeeded();
  await (touch ? hours.tap() : hours.click());
  const form = sheet(page, "Hours");
  await expect(form.getByRole("button", { name: "Save", exact: true })).toBeVisible();
  await expect(tile(form, "Ask")).toHaveCount(0);
  await expect(tile(form, "More")).toHaveCount(0);
});

test("a phone number and an email address show no letter count until they are too long", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openSample(page, browserName);
  const count = page.locator("#hl-words-count");
  for (const [field, longest] of [["/phone", 20], ["/email", 120]] as const) {
    await activate(page, page.locator(`main [data-block="business-details"] [data-hl-f="${field}"]`).first(), touch);
    const box = await typingBox(page, touch);
    await expect(count).toBeHidden();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.insertText("5".repeat(longest + 2));
    await expect(count).toHaveText("2 letters too many");
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.insertText("555");
    await expect(count).toBeHidden();
    await page.keyboard.press("Escape");
    await expect(box).toBeHidden({ timeout: 3000 }).catch(() => {});
  }
});

test("after a pick the screen says what the description is for, and the photo's name on the page carries it", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await open(page, browserName, ["photo-text"]);
  const holder = page.locator('[data-block="photo-text"] [data-hl-f="/image"]');
  const alt = (await holder.locator("img").getAttribute("alt"))!;
  await expect(holder).toHaveAccessibleName(`Change photo. ${alt}`);
  const dlg = await openThing(page, holder, touch, "Photo");
  const chooser = page.waitForEvent("filechooser");
  await press(tile(dlg, "Choose a photo"), touch);
  await chooseFile(page, await chooser, { name: "team.jpg", mimeType: "image/jpeg", buffer: Buffer.from(JPEG) });
  await expect(dlg.getByText("It is read aloud to people who can't see the photo.")).toBeVisible();
  await expect(tile(dlg, "Describe it")).toHaveAccessibleDescription(/^Does the description still fit\? \u201c.+\u201d It is read aloud to people who can't see the photo\.$/);
  const words = await openScreen(page, dlg, "Describe it", touch);
  await words.getByLabel("Describe the photo").fill("The team on the shop steps");
  await press(words.getByRole("button", { name: "Save" }), touch);
  await expect(holder).toHaveAccessibleName("Change photo. The team on the shop steps");
});

test("while a photo goes in its smaller buttons are off, and an error after the owner has gone on is said in the bar", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const bar = await open(page, browserName, ["photo-text"]);
  let answer = (): void => {};
  const held = new Promise<void>((resolve) => { answer = resolve; });
  await page.route("**/owner/uploads", async (route) => {
    await held;
    await route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ ok: false, message: "That photo could not be read." }) });
  });
  const dlg = await openThing(page, page.locator('[data-block="photo-text"] [data-hl-f="/image"]'), touch, "Photo");
  const chooser = page.waitForEvent("filechooser");
  await press(tile(dlg, "Choose a photo"), touch);
  await chooseFile(page, await chooser, { name: "team.jpg", mimeType: "image/jpeg", buffer: Buffer.from(JPEG) });
  for (const name of ["Choose a photo", "Choose what shows", "Describe it"]) await expect(tile(dlg, name)).toHaveAttribute("aria-disabled", "true");
  await tile(dlg, "Describe it").click({ force: true });
  await expect(dlg).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sheet")).toBeHidden();
  answer();
  await expect(bar.getByRole("alert").filter({ hasText: /\S/ })).toBeVisible();
});

test("a title of two lines keeps clear of the handle", async ({ page, browserName }, testInfo) => {
  test.skip(!isTouch(testInfo), "a sheet from the bottom only");
  await open(page, browserName, ["highlights"]);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 700 });
    await activate(page, barButton(page.getByRole("region", { name: "Edit mode" }), "Quick changes"), true);
    const dlg = await openScreen(page, sheet(page, "What do you want to do?"), "Send to a person", true);
    const gap = await dlg.evaluate((d) => {
      const head = d.querySelector(".shead")!.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(d.querySelector("h2")!);
      const title = range.getBoundingClientRect();
      const back = d.querySelector(".backbtn")!.getBoundingClientRect();
      return { above: title.top - head.top, below: head.bottom - title.bottom, back: back.right <= title.left + 1 };
    });
    // The handle's bar ends 11 px down.
    expect(gap.above, String(width)).toBeGreaterThanOrEqual(13);
    expect(gap.below, String(width)).toBeGreaterThanOrEqual(0);
    expect(gap.back).toBe(true);
    await axeClean(page);
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog.sheet")).toBeHidden();
  }
});

test("a button's look: the offer for the others waits until the sheet closes, stays through taps in it, and keeps focus", async ({ page, context, browserName }, testInfo) => {
  test.skip(!CARD_PARTS, "this site's first section has no button of its own");
  const touch = isTouch(testInfo);
  await ownerSession(page, context, browserName, undefined, { assets });
  await page.goto("/");
  const bar = page.getByRole("region", { name: "Edit mode" });
  await expect(bar.getByText("No changes yet")).toBeVisible();
  let asked = 0;
  await page.route("**/owner/edit/same", (route) => {
    asked += 1;
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, total: 1, places: [{ page: "/nowhere", pointer: "/blocks/0/content/action/style", label: "Button look", where: "Nowhere" }] }) });
  });
  const offer = bar.locator(".over").getByText("Also in 1 other place. Change that too?");
  const change = async (): Promise<void> => {
    const dlg = await openMore(page, page.locator(`[data-block="${HEADLINE.block}"] [data-hl-f="/action/label"]`).first(), touch);
    const looks = await openScreen(page, dlg, "How it looks", touch);
    // The first look a button gets is its own; going on from one that was picked is what others may share.
    await press(looks.getByRole("button", { name: "Text link" }), touch);
    await expect(looks.getByRole("button", { name: "Text link" })).toHaveAttribute("aria-pressed", "true");
    await press(looks.getByRole("button", { name: "Button", exact: true }), touch);
  };
  await change();
  await expect.poll(() => asked).toBe(1);
  await page.waitForTimeout(200);
  await expect(offer).toHaveCount(0);
  // A press inside the sheet does not take away what nobody has seen yet.
  await page.locator("dialog.sheet h2").click();
  await page.keyboard.press("Escape");
  await expect(offer).toBeVisible();
  // Its button goes when it is pressed; focus does not go with it.
  await bar.getByRole("button", { name: "Change it too" }).focus();
  await page.keyboard.press("Enter");
  await expect(offer).toHaveCount(0);
  expect(await focused(page)).not.toBe("");
});

test("Show before says so in one line above the bar, with the way back", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const bar = await open(page, browserName, ["faq"]);
  const title = heading(page, "faq");
  const old = (await title.innerText()).trim();
  await activate(page, title, touch);
  await typingBox(page, touch);
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.insertText("What people ask");
  await page.keyboard.press("Enter");
  await expect(title).toHaveText("What people ask");
  await fromChanges(page, "Show before", touch);
  await expect(title).toHaveText(old);
  await expect(bar.getByText("Showing your site as it was.")).toBeVisible();
  await axeClean(page);
  await activate(page, bar.getByRole("button", { name: "Show my changes" }), touch);
  await expect(title).toHaveText("What people ask");
  await expect(bar.getByText("Showing your site as it was.")).toHaveCount(0);
  expect(await focused(page)).toBe("1 change");
});

test("a Redo pressed in Your changes says there what happened, and why when it did not", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const bar = await open(page, browserName, ["highlights", "faq"]);
  const more = await openMore(page, heading(page, "faq"), touch);
  await press(tile(more, "Hide"), touch);
  await press(bar.getByRole("button", { name: /^Undo: / }), touch);
  await expect(bar.getByText("No changes yet")).toBeVisible();
  const redo = async (): Promise<Locator> => {
    await press(bar.getByRole("button", { name: "No changes yet" }), touch);
    const list = sheet(page, "Your changes");
    await press(list.getByRole("button", { name: /^Redo: / }), touch);
    return list;
  };
  await page.route("**/owner/edit/history", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: false, message: "Something else changed first. Look again." }) }), { times: 1 });
  const list = await redo();
  await expect(list.getByRole("alert")).toHaveText("Something else changed first. Look again.");
  await axeClean(page);
  await press(list.getByRole("button", { name: /^Redo: / }), touch);
  await expect(list.getByRole("alert")).toHaveText(/^Redid: .+\.$/);
  await expect(list.getByRole("listitem")).toHaveCount(1);
});

test("the lines above the bar are in the page for a screen reader before they have anything to say", async ({ page, browserName }) => {
  const bar = await open(page, browserName, ["faq"]);
  const hidden = await bar.evaluate((node) => [...node.querySelectorAll('[role="status"],[role="alert"],[aria-live]')].filter((n) => !(n as HTMLElement).hidden && getComputedStyle(n).display === "none").length);
  expect(hidden).toBe(0);
});

test("the card is never taller than the screen the keyboard leaves, and its buttons can be reached", async ({ page, browserName }, testInfo) => {
  test.skip(!isTouch(testInfo), "the card is a phone's");
  await open(page, browserName, ["faq"]);
  await page.setViewportSize({ width: 390, height: 240 });
  await activate(page, page.locator('[data-block="faq"] summary [data-hl-f], [data-block="faq"] [data-hl-f$="/question"]').first(), true);
  await typingBox(page, true);
  await page.keyboard.insertText("A long question that goes on and on. ".repeat(8));
  const card = page.locator("dialog.card");
  await expect.poll(async () => (await card.boundingBox())!.height).toBeLessThanOrEqual(240 - 8);
  await tile(page.getByRole("dialog"), "Cancel").tap();
  await expect(card).toHaveCount(0);
});

test("two fingers on the sheet are never held back", async ({ page, browserName }, testInfo) => {
  test.skip(!isTouch(testInfo) || browserName !== "chromium", "a synthetic touch");
  await open(page, browserName, ["photo-text"]);
  const dlg = await openThing(page, page.locator('[data-block="photo-text"] [data-hl-f="/image"]'), true, "Photo");
  const heldBack = (fingers: number): Promise<boolean> =>
    dlg.locator(".shead").evaluate((target, n) => {
      const touches = Array.from({ length: n }, (_, i) => new Touch({ identifier: i, target, clientX: 100 + i * 60, clientY: 500 }));
      const move = new TouchEvent("touchmove", { touches, targetTouches: touches, changedTouches: touches, bubbles: true, cancelable: true, composed: true });
      target.dispatchEvent(move);
      return move.defaultPrevented;
    }, fingers);
  expect(await heldBack(1)).toBe(true);
  expect(await heldBack(2)).toBe(false);
});

test("the handle is a button: Enter makes the sheet taller and says so, and it is not offered when there is nothing more to show", async ({ page, browserName }, testInfo) => {
  test.skip(!isTouch(testInfo), "a wide screen has no handle");
  await open(page, browserName, ["photo-text"]);
  const more = await openMore(page, heading(page, "photo-text"), true);
  const handle = more.getByRole("button", { name: "Make this bigger" });
  await expect(handle).toHaveAttribute("aria-expanded", "false");
  const box = (await handle.boundingBox())!;
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  await handle.focus();
  await page.keyboard.press("Enter");
  await expect(handle).toHaveAttribute("aria-expanded", "true");
  await expect.poll(async () => (await more.boundingBox())!.height).toBeGreaterThan(844 * 0.6);
  await axeClean(page);
  await page.keyboard.press("Enter");
  await expect(handle).toHaveAttribute("aria-expanded", "false");
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 390, height: 1400 });
  const photo = await openThing(page, page.locator('[data-block="photo-text"] [data-hl-f="/image"]'), true, "Photo");
  await expect(photo.getByRole("button", { name: "Make this bigger" })).toHaveCount(0);
});

for (const mode of [{ name: "signed in", bar: "Edit mode", open: openOwnerDemo }, { name: "in the demo", bar: "Edit mode demo", open: openTryDemo }]) {
  test(`${mode.name}: a click no pointer made, as a typed Space makes in a question, never ends the words or opens the answer`, async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    await mode.open(page, browserName, ["faq"]);
    const bar = page.getByRole("region", { name: mode.bar });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const question = page.locator('[data-block="faq"] summary [data-hl-f$="/question"]').first();
    const details = page.locator('[data-block="faq"] details').first();
    const isOpen = (): Promise<boolean> => details.evaluate((d) => (d as HTMLDetailsElement).open);
    const before = await isOpen();
    await activate(page, question, touch);
    const box = await typingBox(page, touch);
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type("Do ");
    await details.locator("summary").evaluate((s) => (s as HTMLElement).click());
    await expect(box).toBeFocused();
    expect(await box.evaluate((n) => (n.textContent ?? "").replace(/\u00a0/g, " "))).toBe("Do ");
    expect(await isOpen()).toBe(before);
    // Letting go of Space and Enter is held back on the words, so a browser that presses the summary then never does.
    if (!touch) {
      expect(await question.evaluate((n) => [" ", "Enter"].map((key) => n.dispatchEvent(new KeyboardEvent("keyup", { key, bubbles: true, cancelable: true }))))).toEqual([false, false]);
    }
    await page.keyboard.type("you deliver?");
    await page.keyboard.press("Enter");
    await expect(page.locator("[contenteditable]")).toHaveCount(0);
    await expect(question).toHaveText("Do you deliver?");
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    expect(await isOpen()).toBe(before);
    if (touch) return;
    // A real click outside still saves and closes.
    await activate(page, question, false);
    await typingBox(page, false);
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type("Do you bake to order?");
    await page.locator('[data-block="faq"]').click({ position: { x: 4, y: 4 } });
    await expect(page.locator("[contenteditable]")).toHaveCount(0);
    await expect(question).toHaveText("Do you bake to order?");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
  });
}

test("the screen a tap opens shows all it holds, whatever the font", async ({ page, browserName }, testInfo) => {
  test.skip(!isTouch(testInfo), "a sheet from the bottom only");
  await openSample(page, browserName);
  const body = page.locator("dialog.sheet .sbody");
  const all = async (what: string): Promise<void> => {
    await expect(page.locator("dialog.sheet")).toBeVisible();
    expect(await body.evaluate((n) => n.scrollHeight - n.clientHeight), what).toBeLessThanOrEqual(1);
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog.sheet")).toBeHidden();
  };
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.locator("main [data-hl-photo]").first().tap();
    await all(`photo, ${width}`);
    await page.locator('main [data-block="highlights"]').tap({ position: { x: 3, y: 6 } });
    await all(`part, ${width}`);
    await page.locator('main [data-block="hero"]').tap({ position: { x: 3, y: 6 } });
    await all(`top part, with its reasons, ${width}`);
    await page.locator("body footer").tap({ position: { x: 150, y: 60 } });
    await all(`cannot change, ${width}`);
  }
});

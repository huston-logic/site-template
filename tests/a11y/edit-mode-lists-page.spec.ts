// Lists, on the page (Edit mode build 12, sections 7.1, 7.2, 7.5, 7.7 and 7.8), signed in as the owner over the Worker's real route
// code: a plain Add at the end of every list, a new item line by line, every item's handle and sheet, a price as a price, a day as a
// day, and reviews behind their switch. Phone (390 wide, touch) and 1280 by 800 by keyboard alone.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, axeClean, chooseFile, isTouch, openMore, openOwnerDemo, press, sheet, makePng } from "./edit-sheet-support";

const card = (page: Page): Locator => page.locator("dialog.card[open]");
const cardButton = (page: Page, name: string): Locator => card(page).getByRole("button", { name, exact: true });
const bar = (page: Page): Locator => page.getByRole("region", { name: "Edit mode" });
const block = (page: Page, type: string): Locator => page.locator(`[data-block="${type}"]`);
/** An Add is heard with the part it stands in ("Add a question to Common questions"); what it shows is the short name. */
const add = (page: Page, name: string): Locator => page.getByRole("button", { name: new RegExp(`^${name} to `) }).filter({ hasText: new RegExp(`^${name}$`) });
const closed = async (page: Page): Promise<void> => expect(page.locator("dialog[open]")).toHaveCount(0);
const ready = async (page: Page): Promise<void> => expect(bar(page).getByText("No changes yet")).toBeVisible();
/** The layout requests the page sends. */
function layouts(page: Page): { action: string; content?: unknown; consent?: unknown }[] {
  const seen: { action: string }[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/owner/edit/layout")) seen.push(JSON.parse(request.postData() ?? "{}") as { action: string });
  });
  return seen;
}

test.beforeEach(async ({ page }, testInfo) => {
  await page.setViewportSize(isTouch(testInfo) ? { width: 390, height: 844 } : { width: 1280, height: 800 });
});

test("a question and its answer: one Add, Next, Done, saved in one request and one step", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const sent = layouts(page);
  await openOwnerDemo(page, browserName, ["faq"]);
  await ready(page);
  const questions = block(page, "faq").locator('[data-hl-f$="/question"]');
  await activate(page, add(page, "Add a question"), touch);
  await expect(card(page).locator("#hl-card-label")).toHaveText("Question");
  await expect(card(page)).toHaveAccessibleName("New question, step 1 of 2: Question");
  await expect(card(page).getByRole("textbox").first()).toHaveAccessibleName("Question");
  await expect(card(page).getByRole("textbox").first()).toBeFocused();
  // The design's example words stand in until something is typed.
  await expect(page.locator("[data-hl-standin]")).toHaveCount(2);
  await axeClean(page);
  await press(cardButton(page, "Next"), touch);
  await expect(card(page).getByRole("alert")).toHaveText("This line can't be empty.");
  await page.keyboard.type("Do you deliver?");
  await activate(page, cardButton(page, "Next"), touch);
  await expect(card(page).locator("#hl-card-label")).toHaveText("Answer");
  await expect(card(page)).toHaveAccessibleName("New question, step 2 of 2: Answer");
  if (touch) {
    // The new item stands wholly below the card, its first line too.
    await expect.poll(() => page.evaluate(() => {
      const top = document.querySelector("[data-hl-item=new]")!.getBoundingClientRect().top;
      return top - document.getElementById("hl-edit-host")!.shadowRoot!.querySelector("dialog.card")!.getBoundingClientRect().bottom;
    })).toBeGreaterThanOrEqual(0);
  }
  await page.keyboard.type("Yes, within a day.");
  expect(sent).toEqual([]);
  await activate(page, cardButton(page, "Done"), touch);
  await closed(page);
  expect(sent).toEqual([{ page: "/edit-demo", action: "add-item", block: 1, list: "/items", content: { question: "Do you deliver?", answer: "Yes, within a day." } }]);
  await expect(questions).toHaveCount(3);
  await expect(questions.nth(2)).toHaveText("Do you deliver?");
  await expect(questions.nth(2)).toBeFocused();
  await expect(bar(page).getByText("1 change", { exact: true })).toBeVisible();
  await axeClean(page);
  await press(bar(page).getByRole("button", { name: /^Undo/ }), touch);
  await expect(questions).toHaveCount(2);
  await ready(page);
});

test("Cancel takes the drawn item away, and a tap outside keeps an unfinished one", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const sent = layouts(page);
  await openOwnerDemo(page, browserName, ["faq"]);
  await ready(page);
  await activate(page, add(page, "Add a question"), touch);
  await page.keyboard.type("Do you deliver?");
  if (touch) await page.touchscreen.tap(200, 700);
  else await page.mouse.click(200, 700);
  await expect(card(page).getByRole("alert")).toHaveText("Finish this question, or tap Cancel.");
  await expect(card(page).getByRole("textbox").first()).toHaveText("Do you deliver?");
  await activate(page, cardButton(page, "Cancel"), touch);
  await closed(page);
  await expect(page.locator('[data-hl-item="new"]')).toHaveCount(0);
  await expect(add(page, "Add a question")).toBeFocused();
  // With every needed line filled, a tap outside saves it whole.
  await activate(page, add(page, "Add a question"), touch);
  await page.keyboard.type("Do you deliver?");
  await press(cardButton(page, "Next"), touch);
  await page.keyboard.type("Yes.");
  if (touch) await page.touchscreen.tap(200, 700);
  else await page.mouse.click(200, 700);
  await closed(page);
  expect(sent.map((body) => body.action)).toEqual(["add-item"]);
  await expect(bar(page).getByText("1 change", { exact: true })).toBeVisible();
});

test("a list at its most says so, one at its fewest keeps its last, and a double press adds one", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const sent = layouts(page);
  await openOwnerDemo(page, browserName, ["highlights", "hiring"], {
    fileBlocks: (blocks) => blocks.map((b) => (b.type === "hiring" ? { ...b, content: { ...b.content, jobs: (b.content.jobs as unknown[]).slice(0, 1) } } : b)),
    domTweak: async (p) => {
      await p.evaluate(() => {
        document.querySelectorAll('[data-block="hiring"] li')[1]!.remove();
      });
    },
  });
  await ready(page);
  await activate(page, block(page, "hiring").getByRole("button", { name: /: options$/ }), touch);
  const one = sheet(page, "Job");
  for (const act of ["item-up", "item-down", "item-hide", "item-out"]) await expect(one.locator(`[data-act="${act}"]`)).toHaveAttribute("aria-disabled", "true");
  await expect(one.getByText("This part needs one job, so this one can't be taken out. Change it instead, add another first, or hide the whole part.")).toBeVisible();
  await page.keyboard.press("Escape");
  await closed(page);
  // Two presses at once open one card.
  await add(page, "Add a job").evaluate((b: HTMLElement) => {
    b.click();
    b.click();
  });
  await expect(page.locator("dialog.card[open]")).toHaveCount(1);
  await page.keyboard.type("Early baker");
  await press(cardButton(page, "Next"), touch);
  await cardButton(page, "Done").evaluate((b: HTMLElement) => {
    b.click();
    b.click();
  });
  await closed(page);
  expect(sent).toHaveLength(1);
  await expect(block(page, "hiring").getByRole("button", { name: /: options$/ })).toHaveCount(2);
});

test("a full list says so in place of its Add, with a way on", async ({ page, browserName }) => {
  await openOwnerDemo(page, browserName, ["before-after"], {
    fileBlocks: (blocks) => blocks.map((b) => (b.type === "before-after" ? { ...b, content: { ...b.content, pairs: Array.from({ length: 6 }, () => (b.content.pairs as unknown[])[0]) } } : b)),
    domTweak: async (p) => {
      await p.evaluate(() => {
        const first = document.querySelector('[data-block="before-after"] [data-hl-f="/pairs/0/before"]')!.closest("figure figure")!.parentElement!;
        const list = first.parentElement!;
        list.replaceChildren(
          ...Array.from({ length: 6 }, (_, i) => {
            const copy = first.cloneNode(true) as HTMLElement;
            copy.querySelectorAll("[data-hl-f]").forEach((n) => n.setAttribute("data-hl-f", n.getAttribute("data-hl-f")!.replace("/pairs/0/", `/pairs/${i}/`)));
            return copy;
          }),
        );
      });
    },
  });
  await expect(page.getByText("This part holds 6 pairs, and it is full.")).toBeVisible({ timeout: 20_000 });
  await expect(add(page, "Add a pair")).toHaveCount(0);
});

test("a pair takes two photos, each with its description, on one screen", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const sent = layouts(page);
  await openOwnerDemo(page, browserName, ["before-after"], {
    // The rig's own repo holds one photo.
    fileBlocks: (blocks) => blocks.map((b) => (b.type === "before-after" ? { ...b, content: { ...b.content, pairs: (b.content.pairs as { caption: string }[]).map((pair) => ({ caption: pair.caption, before: { src: "/images/team.png", alt: "The shop before the work" }, after: { src: "/images/team.png", alt: "The shop after the work" } })) } } : b)),
  });
  await ready(page);
  await activate(page, add(page, "Add a pair"), touch);
  await axeClean(page);
  await press(cardButton(page, "Done"), touch);
  await expect(card(page).getByRole("alert")).toHaveText("Choose a photo first.");
  for (const [i, name] of ["Before", "After"].entries()) {
    const chooser = page.waitForEvent("filechooser");
    await press(card(page).getByRole("group", { name }).getByRole("button", { name: "Choose a photo" }), touch);
    await chooseFile(page, await chooser, { name: `shop-${i}.png`, mimeType: "image/png", buffer: makePng(1200, 900) });
    await expect(card(page).getByRole("group", { name }).getByRole("textbox", { name: "Describe the photo" })).toBeFocused();
    if (i === 1) {
      await press(cardButton(page, "Done"), touch);
      await expect(card(page).getByRole("alert")).toHaveText("Describe the photo so people who can't see it know what it shows.");
    }
    await page.keyboard.type(`The shop counter, view ${i + 1}`);
  }
  await axeClean(page);
  await press(cardButton(page, "Done"), touch);
  await closed(page);
  expect(sent).toHaveLength(1);
  expect(sent[0]!.content).toEqual({ before: { src: expect.stringMatching(/^upload:/), alt: "The shop counter, view 1" }, after: { src: expect.stringMatching(/^upload:/), alt: "The shop counter, view 2" } });
  await expect(page.getByRole("button", { name: "Pair 3 of 3: options" })).toBeVisible();
});

test("an item's handle: Hide and Show again, Remove and Take back, and empty space inside the item opens the same sheet", async ({ page, browserName }, testInfo) => {
  test.slow();
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["highlights", "hiring"]);
  await ready(page);
  const handle = (n: number): Locator => block(page, "highlights").getByRole("button", { name: /: options$/ }).nth(n - 1);
  // Named by the item's own first words; its kind and place are read after them.
  const words = (await block(page, "highlights").locator('[data-hl-f="/items/0/title"], [data-hl-f="/items/0/lead"], [data-hl-f="/items/0/name"]').first().innerText()).trim();
  expect(words.length).toBeLessThan(40);
  await expect(handle(1)).toHaveAccessibleName(`${words}: options`);
  await expect(handle(1)).toHaveAccessibleDescription(/^Item 1 of \d, in \S/);
  const size = (await handle(1).boundingBox())!;
  expect([size.width, size.height]).toEqual([44, 44]);
  const count = await block(page, "highlights").getByRole("button", { name: /: options$/ }).count();
  await activate(page, handle(1), touch);
  const one = sheet(page, "Item");
  await expect(one.locator(".ssub")).toHaveText(/^\u201c.+\u201d$/);
  await expect(one.getByRole("button", { name: /^(Move up|Move down|Hide|Remove|More)$/ })).toHaveCount(5);
  await axeClean(page);
  // Moved twice without opening the sheet again.
  await activate(page, one.getByRole("button", { name: "Move down", exact: true }), touch);
  await expect(one.getByRole("button", { name: "Move up", exact: true })).not.toHaveAttribute("aria-disabled", "true");
  await expect(one.locator('[data-act="item-down"]')).toBeFocused();
  await activate(page, one.getByRole("button", { name: "Move up", exact: true }), touch);
  await expect(one.getByText("This item is already first.")).toBeVisible();
  await page.keyboard.press("Escape");
  await closed(page);
  await ready(page);
  if (count > 2) {
    await activate(page, handle(1), touch);
    await activate(page, one.getByRole("button", { name: "Hide", exact: true }), touch);
    await closed(page);
    await press(page.getByRole("button", { name: /^Show again/ }), touch);
    await ready(page);
    await activate(page, handle(1), touch);
    await activate(page, one.getByRole("button", { name: "Remove", exact: true }), touch);
    await closed(page);
    await press(page.getByRole("button", { name: /^Take back/ }), touch);
    await ready(page);
  }
  // The item's own space, between its lines, is the item; the part's space is still the part.
  const item = block(page, "hiring").locator("li").first();
  const box = (await item.boundingBox())!;
  const at = { x: 6, y: box.height - 6 };
  if (touch) await item.tap({ position: at });
  else await item.click({ position: at });
  await expect(sheet(page, "Job")).toBeVisible();
  await page.keyboard.press("Escape");
});

test("the furniture is met by Tab in page order, and Show before puts it away", async ({ page, browserName }, testInfo) => {
  test.skip(isTouch(testInfo), "keyboard");
  await openOwnerDemo(page, browserName, ["faq"]);
  await ready(page);
  const asked = await block(page, "faq").locator('[data-hl-f$="/question"]').allInnerTexts();
  await block(page, "faq").locator('[data-hl-f="/heading"]').focus();
  const met: string[] = [];
  for (let i = 0; i < 9; i++) {
    await page.keyboard.press("Tab");
    met.push(
      await page.evaluate(() => {
        let n: Element | null = document.activeElement;
        while (n?.shadowRoot?.activeElement) n = n.shadowRoot.activeElement;
        return n?.getAttribute("aria-label") ?? n?.getAttribute("data-hl-f") ?? n?.textContent?.trim() ?? "";
      }),
    );
  }
  const order = [`${asked[0]!.trim()}: options`, "/items/0/question", `${asked[1]!.trim()}: options`, "/items/1/question", "Add a question to "].map((name) => met.findIndex((said) => said.startsWith(name)));
  expect(order.every((at) => at >= 0), met.join(" | ")).toBe(true);
  expect([...order].sort((a, b) => a - b)).toEqual(order);
});

test("More, from words inside an item, starts with the item's own five, then the part's", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["faq"]);
  await ready(page);
  const more = await openMore(page, block(page, "faq").locator('[data-hl-f="/items/0/question"]'), touch, "Question");
  await expect(more.getByRole("heading", { level: 3 })).toHaveText(["Question", "This part of the page"]);
  const group = more.getByRole("group", { name: "Question", exact: true });
  await expect(group.getByRole("button")).toHaveText(["Move up", "Move down", "Duplicate", "Hide", "Remove"]);
  await axeClean(page);
  await press(group.getByRole("button", { name: "Remove" }), touch);
  await closed(page);
  await expect(page.getByRole("group", { name: /^Item taken out, not published/ })).toBeVisible();
});

test("a price: only its number is typed, a big change asks once, and words are refused", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["price-list"], {
    fileBlocks: (blocks) => blocks.map((b) => (b.type === "price-list" ? { ...b, content: { ...b.content, items: (b.content.items as Record<string, unknown>[]).map((item, i) => (i === 2 ? { ...item, price: "from $45" } : item)) } } : b)),
    domTweak: async (p) => {
      await p.evaluate(() => {
        document.querySelector('[data-block="price-list"] [data-hl-f="/items/2/price"]')!.textContent = "from $45";
      });
    },
  });
  await ready(page);
  const price = block(page, "price-list").locator('[data-hl-f="/items/2/price"]');
  await activate(page, price, touch);
  await expect(card(page).getByText("from $", { exact: true })).toBeVisible();
  const box = card(page).getByRole("textbox", { name: "Price", exact: true });
  await expect(box).toBeFocused();
  await expect(box).toHaveValue("45");
  await expect(box).toHaveAttribute("inputmode", "decimal");
  await expect(card(page).getByText(/letters/)).toHaveCount(0);
  await axeClean(page);
  await box.fill("a lot");
  await press(cardButton(page, "Done"), touch);
  await expect(card(page).getByRole("alert")).toHaveText("Type the price as a number, like 45 or 12.50.");
  await box.fill("450");
  await expect(price).toHaveText("from $450");
  await press(cardButton(page, "Done"), touch);
  await expect(card(page).getByText("That's a big change: $45 to $450. Is that right?")).toBeVisible();
  await expect(cardButton(page, "Yes, $450")).toBeFocused();
  await axeClean(page);
  await activate(page, cardButton(page, "Fix it"), touch);
  await expect(box).toBeFocused();
  await box.fill("48.5");
  await page.keyboard.press("Enter");
  await closed(page);
  await expect(price).toHaveText("from $48.50");
  await expect(bar(page).getByText("1 change", { exact: true })).toBeVisible();
  await activate(page, price, touch);
  await card(page).getByRole("textbox").first().fill("450");
  await press(cardButton(page, "Done"), touch);
  await activate(page, cardButton(page, "Yes, $450.00"), touch);
  await closed(page);
  await expect(price).toHaveText("from $450.00");
});

test("an offer with no last day is given one, changed where it shows, and taken back", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["offer"]);
  await ready(page);
  const more = await openMore(page, block(page, "offer").locator('[data-hl-f="/heading"]'), touch, "Headline");
  await activate(page, more.getByRole("button", { name: "Give it a last day" }), touch);
  const day = card(page).getByLabel("Day", { exact: true });
  await expect(day).toBeFocused();
  await axeClean(page);
  const year = new Date().getFullYear();
  await day.fill(`${year}-12-31`);
  await press(cardButton(page, "Done"), touch);
  await closed(page);
  const shown = page.getByRole("button", { name: "Date: Ends December 31", exact: true });
  await expect(shown).toBeFocused();
  await expect(bar(page).getByText("1 change", { exact: true })).toBeVisible();
  await axeClean(page);
  await activate(page, shown, touch);
  await day.fill(`${year + 1}-01-02`);
  await press(cardButton(page, "Done"), touch);
  await expect(page.getByRole("button", { name: `Date: Ends January 2, ${year + 1}`, exact: true })).toBeVisible();
  await press(bar(page).getByRole("button", { name: /^Undo/ }), touch);
  await expect(shown).toBeVisible();
  await press(bar(page).getByRole("button", { name: /^Undo/ }), touch);
  await ready(page);
  await expect(page.getByRole("button", { name: /^Date: / })).toHaveCount(0);
});

test("a list in a part that is not published yet has its Add and its dots like any other", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["steps"]);
  await ready(page);
  const more = await openMore(page, block(page, "steps").locator('[data-hl-f="/heading"]'), touch, "Headline");
  await press(more.getByRole("button", { name: "New", exact: true }), touch);
  await press(sheet(page, "New").getByRole("button", { name: "Section", exact: true }), touch);
  await press(sheet(page, "Add a section").getByRole("button", { name: /^Questions and answers/ }).first(), touch);
  const fresh = page.locator('[data-block="faq"][data-hl-sect="new"]');
  await expect(fresh.getByRole("button", { name: /^Add a question/ })).toBeVisible();
  await expect(fresh.getByRole("button", { name: /: options$/ })).toHaveCount(await fresh.locator('[data-hl-f$="/question"]').count());
});

for (const reviews of [false, true]) {
  test(`with the reviews switch ${reviews ? "on a review needs the tick" : "off there is no Add a review"}`, async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    const sent = layouts(page);
    await openOwnerDemo(page, browserName, ["testimonials", "team"], { site: { reviews } });
    await ready(page);
    await expect(add(page, "Add a team member")).toBeVisible();
    if (!reviews) {
      await expect(add(page, "Add a review")).toHaveCount(0);
      return;
    }
    await activate(page, add(page, "Add a review"), touch);
    const form = sheet(page, "Add a review");
    await expect(form.getByLabel("What they said")).toBeFocused();
    const save = form.getByRole("button", { name: "Save", exact: true });
    await expect(save).toHaveAttribute("aria-disabled", "true");
    await expect(form.getByText("Tick the box to say these are a real customer's words.")).toBeVisible();
    await axeClean(page);
    await page.keyboard.type("The best rye in town.");
    await form.getByLabel("Their name").fill("Jo Park");
    await save.evaluate((b: HTMLElement) => b.click());
    expect(sent).toEqual([]);
    const tick = form.getByRole("checkbox", { name: "These are a real customer's words and they said I can use them." });
    await tick.focus();
    await page.keyboard.press("Space");
    await activate(page, save, touch);
    await closed(page);
    expect(sent.at(-1)).toMatchObject({ action: "add-doc", kind: "testimonials", consent: true });
    const drawn = page.locator('[data-hl-newdoc="testimonials/jo-park"]');
    await expect(drawn).toContainText("The best rye in town.");
    await axeClean(page);
    // A tap opens its form again; the tick is asked for again, and sent again.
    await activate(page, touch ? drawn : drawn.getByRole("button", { name: /^Jo Park, new/ }), touch);
    const again = sheet(page, "Review");
    await expect(again.getByLabel("What they said")).toHaveValue("The best rye in town.");
    await expect(again.getByRole("button", { name: "Save", exact: true })).toHaveAttribute("aria-disabled", "true");
    await again.getByLabel("What they said").fill("The best rye anywhere.");
    await again.getByRole("checkbox").check();
    await activate(page, again.getByRole("button", { name: "Save", exact: true }), touch);
    await closed(page);
    expect(sent.at(-1)).toMatchObject({ action: "change-doc", key: "testimonials/jo-park", consent: true });
    await expect(drawn).toContainText("The best rye anywhere.");
    await expect(bar(page).getByText("1 change", { exact: true })).toBeVisible();
  });
}

test("a team member is drawn at once from its form, opens again, and is removed by its handle", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["team"]);
  await ready(page);
  await activate(page, add(page, "Add a team member"), touch);
  const form = sheet(page, "Add a team member");
  await expect(form.getByLabel("Name")).toBeFocused();
  await activate(page, form.getByRole("button", { name: "Save", exact: true }), touch);
  await expect(form.getByRole("alert")).toContainText('Fill in "Name"');
  await form.getByLabel("Name").fill("Bea Coles");
  await form.getByLabel("Role").fill("Glazer");
  await activate(page, form.getByRole("button", { name: "Save", exact: true }), touch);
  await closed(page);
  const drawn = page.locator('[data-hl-newdoc="team/bea-coles"]');
  await expect(drawn).toContainText("Glazer");
  await expect(drawn.getByRole("button", { name: /^Bea Coles, new, not published/ })).toBeFocused();
  await axeClean(page);
  await activate(page, drawn.getByRole("button", { name: /: options$/ }), touch);
  const options = sheet(page, "Team member");
  await expect(options.locator(".ssub")).toHaveText("\u201cBea Coles\u201d");
  await activate(page, options.getByRole("button", { name: "Remove", exact: true }), touch);
  await closed(page);
  await expect(drawn).toHaveCount(0);
  await ready(page);
});

// These buttons stand on the site's own page. On a dark one the editor's violet ring alone is lost (1.35:1 on Dylan's slate blue).
test("the ring of an Add and of an item's three dots stands on white, so it shows on a dark page", async ({ page, browserName }) => {
  await openOwnerDemo(page, browserName, ["faq"]);
  await ready(page);
  const halo = (b: Locator): Promise<string> => b.evaluate((n) => getComputedStyle(n).boxShadow);
  const dots = page.getByRole("button", { name: /: options$/ }).first();
  for (const b of [add(page, "Add a question"), dots]) {
    expect(await halo(b)).toBe("none");
    // A key first: a ring shows for the keyboard only.
    await page.keyboard.press("Shift");
    await b.focus();
    await expect.poll(() => halo(b)).toBe("rgb(255, 255, 255) 0px 0px 0px 7px");
  }
});

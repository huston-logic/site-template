import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, assets, axeClean, headline, HEADLINE_LABEL, isTouch, openScreen, openSheet, ownerSession, pageFiles, press, sheet, openAsk } from "./edit-sheet-support";

// Edit mode build 8, PR 2 (docs/superpowers/specs/2026-12-13-edit-mode-build-8-design.md, V1 to V4) as the owner sees it at 390 wide:
// the Business tile, its short screens, the Hours screen one tap from the list (drawn on the page at once; edit-mode-hours.spec.ts has the rest) and the voice, which the ask carries to the AI. Every /owner/**
// request is answered by the real Worker route code over the editor's fakes; the page's hours list is added to the built page here
// because the built site has no business hours of its own.
const week = { opens: "09:00", closes: "17:00" };
const BUSINESS = {
  name: "Ridgeline Inspections",
  phone: "555 0142",
  email: "hello@ridgeline.example",
  address: ["12 Main Street"],
  hours: { monday: week, tuesday: week, wednesday: week, thursday: week, friday: week, saturday: "closed", sunday: "closed" },
  social: [{ network: "instagram", url: "https://instagram.com/ridgeline" }],
  listings: [],
  staffedLocation: false,
};
const files = (): Record<string, string> => ({ ...pageFiles(), "src/content/business.json": JSON.stringify(BUSINESS, null, 2) + "\n" });

async function expectTargets(scope: Locator): Promise<void> {
  const boxes = await scope.locator("button:visible, input:not([type=checkbox]):visible, textarea:visible, label.opt:visible").evaluateAll((nodes) => nodes.map((n) => ({ name: (n.getAttribute("aria-label") ?? n.textContent ?? n.tagName).trim().slice(0, 40), h: n.getBoundingClientRect().height, w: n.getBoundingClientRect().width })));
  for (const box of boxes) {
    expect(box.h, `${box.name} is tall enough`).toBeGreaterThanOrEqual(44);
    expect(box.w, `${box.name} is wide enough`).toBeGreaterThanOrEqual(44);
  }
}

/** The business details section's hours list, as the built site would draw it with hours on (marked only in an Edit mode build). */
async function addHours(page: Page): Promise<Locator> {
  await page.evaluate(() => {
    const section = document.createElement("section");
    section.setAttribute("data-block", "business-details");
    section.innerHTML = '<div data-hl-doc="settings:business"><dl data-hl-f="/hours" id="test-hours"><div class="flex"><dt class="font-semibold">Monday to Friday</dt><dd>9 am to 5 pm</dd></div></dl></div>';
    document.querySelector("main")?.append(section);
  });
  return page.locator("#test-hours");
}

async function start(page: Page, context: Parameters<typeof ownerSession>[1], browserName: string, ai?: object): Promise<{ bar: Locator; requests: unknown[] }> {
  await page.setViewportSize({ width: 390, height: 844 });
  const rig = await ownerSession(page, context, browserName, files(), { assets, ...(ai ? { ai } : {}) });
  await page.goto("/");
  const bar = page.getByRole("region", { name: "Edit mode" });
  await expect(bar.getByText("No changes yet")).toBeVisible();
  return { bar, requests: (rig as unknown as { requests: unknown[] }).requests };
}

async function toBusiness(page: Page, touch: boolean): Promise<Locator> {
  const dlg = await openSheet(page, headline(page), touch, HEADLINE_LABEL);
  return openScreen(page, dlg, "Business", touch);
}

const NEXT = "Close this, then press Publish when you're ready.";
const PARTS = ["Hours", "Announcement", "Phone, email and address", "Social media links", "Towns and areas you serve", "How your site sounds"];

/** One of the short screens of Business, from the list. */
const toPart = async (page: Page, touch: boolean, name: string): Promise<Locator> => openScreen(page, await toBusiness(page, touch), name, touch);

test("Business is the last tile: a short list of what the business has, accessible, with big targets", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName);
  const dlg = await openSheet(page, headline(page), touch, HEADLINE_LABEL);
  await expect(dlg.locator(".tiles button").last()).toHaveAccessibleName("Business");
  const view = await openScreen(page, dlg, "Business", touch);
  await expect(view.locator(".sbody button")).toHaveText(PARTS);
  await axeClean(page);
  await expectTargets(view);
});

test("each short screen has its own boxes and one Save in view, says Saved inside the sheet, and Back returns to the list", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { bar } = await start(page, context, browserName);
  const list = await toBusiness(page, touch);
  const screens: [string, string, string][] = [
    ["Phone, email and address", "Phone", "555 0199"],
    ["Social media links", "Instagram", "instagram.com/examplebakery2"],
    ["Towns and areas you serve", "Towns and areas you serve", "The river towns"],
    ["How your site sounds", "One example sentence", "We find the problem before it finds you."],
  ];
  let count = 0;
  for (const [name, label, value] of screens) {
    const view = await openScreen(page, list, name, touch);
    await expect(view.getByRole("button", { name: /^Save/ })).toHaveText(["Save"]);
    const save = view.getByRole("button", { name: "Save", exact: true });
    await expect(save).toBeInViewport();
    await view.getByLabel(label, { exact: true }).fill(value);
    await press(save, touch);
    await expect(view.locator(".savebar").getByText("Saved, not published.", { exact: true })).toBeVisible();
    await expect(view.locator(".savebar").getByText(NEXT, { exact: true })).toBeVisible();
    count += 1;
    await expect(bar.getByText(count === 1 ? "1 change" : `${count} changes`, { exact: true })).toBeVisible();
    await axeClean(page);
    await press(view.getByRole("button", { name: "Back", exact: true }), touch);
    await expect(sheet(page, "Business").getByRole("button", { name, exact: true })).toBeFocused();
  }
  const social = await openScreen(page, list, "Social media links", touch);
  const saved = await social.getByLabel("Instagram", { exact: true }).inputValue();
  expect([new URL(saved).protocol, new URL(saved).host, new URL(saved).pathname]).toEqual(["https:", "instagram.com", "/examplebakery2"]);
});

test("a refused save says why right under its box and brings the box into view", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { bar } = await start(page, context, browserName);
  const view = await toPart(page, touch, "Social media links");
  const box = view.getByLabel("Instagram", { exact: true });
  await box.fill("examplebakery2");
  await press(view.getByRole("button", { name: "Save", exact: true }), touch);
  const why = view.getByRole("alert").filter({ hasText: "That is not an Instagram address. It looks like instagram.com/yourname." });
  await expect(why).toBeVisible();
  await expect(box).toBeFocused();
  await expect(box).toBeInViewport();
  await expect(box).toHaveAttribute("aria-invalid", "true");
  expect(await box.getAttribute("aria-describedby")).toContain((await why.getAttribute("id")) ?? "none");
  const [under, over] = [(await why.boundingBox())!.y, (await box.boundingBox())!];
  expect(under - (over.y + over.height)).toBeLessThan(48);
  await axeClean(page);
  await expect(bar.getByText("No changes yet")).toBeVisible();
});

test("a detail tapped in the footer opens its own screen; the rest of the footer keeps its name", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName);
  // The built site has no business details of its own, so the footer's list is filled as a site with them would draw it.
  await page.evaluate(() => {
    const list = document.querySelector('footer ul[data-hl-doc="settings:business"]')!;
    list.innerHTML = '<li><a href="tel:5550142" style="display:inline-block;padding:12px"><span data-hl-f="/phone">555 0142</span></a></li><li><a href="https://instagram.com/ridgeline" style="display:inline-block;padding:12px">Instagram</a></li>';
  });
  const footer = page.locator("footer");
  for (const [name, screen, field] of [["Instagram", "Social media links", "Instagram"], ["555 0142", "Phone, email and address", "Phone"]] as const) {
    const link = footer.getByRole("link", { name });
    await link.scrollIntoViewIfNeeded();
    await press(link, touch);
    const view = sheet(page, screen);
    await expect(view.getByLabel(field, { exact: true })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog.sheet")).toBeHidden();
  }
});

test("Hours, from Business, draws the new hours on the page, refuses a bad time next to its field and saves nothing then", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { bar } = await start(page, context, browserName);
  const hours = await addHours(page);
  const view = await openScreen(page, await toBusiness(page, touch), "Hours", touch);
  await expect(view.getByLabel("Monday opens", { exact: true })).toHaveValue("09:00");
  await expect(view.getByLabel("Saturday open", { exact: true })).not.toBeChecked();
  await view.getByLabel("Saturday open", { exact: true }).check();
  await view.getByLabel("Saturday opens", { exact: true }).fill("10:00");
  await view.getByLabel("Saturday closes", { exact: true }).fill("14:00");
  const save = view.getByRole("button", { name: "Save", exact: true });
  await press(save, touch);
  await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
  await expect(hours.getByText("Saturday", { exact: true })).toBeVisible();
  await expect(hours.getByText("10 am to 2 pm")).toBeVisible();
  await expect(save).toBeFocused();
  await axeClean(page);

  await view.getByLabel("Sunday open", { exact: true }).check();
  await view.getByLabel("Sunday opens", { exact: true }).fill("15:00");
  await view.getByLabel("Sunday closes", { exact: true }).fill("09:00");
  await press(save, touch);
  const refusal = view.getByRole("alert").filter({ hasText: /Sunday/ });
  await expect(refusal).toBeVisible();
  const closes = view.getByLabel("Sunday closes", { exact: true });
  await expect(closes).toBeFocused();
  await expect(closes).toHaveAttribute("aria-invalid", "true");
  const refusalId = await refusal.getAttribute("id");
  expect(await closes.getAttribute("aria-describedby")).toContain(refusalId ?? "none");
  await expect(view.getByLabel("Don't show opening hours")).not.toHaveAttribute("aria-invalid", "true");
  await axeClean(page);
  await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
  await expect(hours.getByText("Sunday")).toHaveCount(1);
  await expect(hours.getByText("15 pm")).toHaveCount(0);

  // Saying "don't show opening hours" hides the list; fixing nothing else is needed for that save.
  await view.getByLabel("Sunday open", { exact: true }).uncheck();
  await view.getByLabel("Don't show opening hours").check();
  await press(save, touch);
  await expect(hours).toBeHidden();
  await expect(closes).not.toHaveAttribute("aria-invalid", "true");
});

test("how the site sounds is saved, and the next ask carries the voice and the facts to the AI", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { bar, requests } = await start(page, context, browserName, {});
  const week = await openScreen(page, await toBusiness(page, touch), "Hours", touch);
  await week.getByLabel("Saturday open", { exact: true }).check();
  await week.getByLabel("Saturday opens", { exact: true }).fill("10:00");
  await week.getByLabel("Saturday closes", { exact: true }).fill("14:00");
  await press(week.getByRole("button", { name: "Save", exact: true }), touch);
  await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
  await press(week.getByRole("button", { name: "Back", exact: true }), touch);
  const view = await openScreen(page, sheet(page, "Business"), "How your site sounds", touch);
  await view.getByLabel("How it sounds, in three words").fill("calm, plain, warm");
  await view.getByLabel("One example sentence").fill("We find the problem before it finds you.");
  const save = view.getByRole("button", { name: "Save", exact: true });
  await press(save, touch);
  await expect(bar.getByText("3 changes", { exact: true })).toBeVisible();
  await expect(view.locator(".savebar").getByText("Saved, not published.", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeHidden();
  await openAsk(page, headline(page), touch);
  const ask = sheet(page);
  await ask.getByLabel("Ask for a change").fill("make the headline shorter");
  await activate(page, ask.getByRole("button", { name: "Ask AI", exact: true }), touch);
  await expect(headline(page)).toHaveText("A shorter headline");
  const body = JSON.stringify(requests[requests.length - 1]);
  expect(body).toContain("<owner_voice>");
  expect(body).toContain("calm, plain, warm");
  expect(body).toContain("<business_facts>");
  expect(body).toContain("Ridgeline Inspections");
  expect(body).toContain("Saturday: 10 am to 2 pm");
});


test("the note about hours is on the Hours screen, saved by its one Save, with or without new times", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { bar } = await start(page, context, browserName);
  const view = await openScreen(page, await toBusiness(page, touch), "Hours", touch);
  const note = view.getByLabel("Note about hours");
  const save = view.getByRole("button", { name: "Save", exact: true });
  await note.fill("Closed for lunch at noon.");
  await press(save, touch);
  await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
  await expect(view.locator(".savebar").getByText("Saved, not published.", { exact: true })).toBeVisible();
  await view.getByLabel("Monday closes", { exact: true }).fill("18:00");
  await view.getByLabel("Note about hours").fill("Late on Mondays.");
  await press(view.getByRole("button", { name: "Save", exact: true }), touch);
  await expect(bar.getByText("2 changes", { exact: true })).toBeVisible();
  await expect(view.getByLabel("Note about hours")).toHaveValue("Late on Mondays.");
  await axeClean(page);
});

test("Phone, email and address says only what it has, and ends with the way to the social links, saving first", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { bar } = await start(page, context, browserName);
  const view = await toPart(page, touch, "Phone, email and address");
  await expect(view.getByText("Name, phone and email show on every page. A change there changes them all.", { exact: true })).toBeVisible();
  await view.getByLabel("Phone", { exact: true }).fill("555 0177");
  await activate(page, view.getByRole("button", { name: "Social media links", exact: true }), touch);
  const social = sheet(page, "Social media links");
  await expect(social.getByLabel("Instagram", { exact: true })).toBeVisible();
  await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
  await activate(page, social.getByRole("button", { name: "Back", exact: true }), touch);
  await expect(sheet(page, "Phone, email and address").getByLabel("Phone", { exact: true })).toHaveValue("555 0177");
  await axeClean(page);
});

test("by keyboard, Enter and Space on a footer detail open its screen and never follow the link", async ({ page, context, browserName }, testInfo) => {
  test.skip(isTouch(testInfo), "a keyboard at 1280");
  await start(page, context, browserName);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.evaluate(() => {
    const list = document.querySelector('footer ul[data-hl-doc="settings:business"]')!;
    list.innerHTML = '<li><a href="tel:5550142"><span data-hl-f="/phone">555 0142</span></a></li><li><a href="mailto:hello@ridgeline.example"><span data-hl-f="/email">hello@ridgeline.example</span></a></li><li><a href="https://instagram.com/ridgeline">Instagram</a></li>';
  });
  const before = page.url();
  const left: string[] = [];
  page.on("request", (request) => { if (request.isNavigationRequest()) left.push(request.url()); });
  for (const [name, screen] of [["Instagram", "Social media links"], ["555 0142", "Phone, email and address"], ["hello@ridgeline.example", "Phone, email and address"]] as const) {
    for (const key of ["Enter", "Space"]) {
      const link = page.locator("footer").getByRole("link", { name });
      await link.focus();
      await page.keyboard.press(key);
      await expect(sheet(page, screen), `${key} on ${name}`).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.locator("dialog.sheet")).toBeHidden();
      await expect(link).toBeFocused();
    }
  }
  expect(page.url()).toBe(before);
  expect(left).toEqual([]);
});

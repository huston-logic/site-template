import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, assets, axeClean, headline, HEADLINE_LABEL, isTouch, openScreen, openSheet, ownerSession, pageFiles, press, sheet } from "./edit-sheet-support";

// Edit mode build 8, PR 2 (docs/superpowers/specs/2026-12-13-edit-mode-build-8-design.md, V1 to V4) as the owner sees it at 390 wide:
// the Business tile, the facts (opening hours drawn on the page at once) and the voice, which the ask carries to the AI. Every /owner/**
// request is answered by the real Worker route code over the editor's fakes; the page's hours list is added to the built page here
// because the built site has no business hours of its own.
const week = { opens: "09:00", closes: "17:00" };
const BUSINESS = {
  name: "Ridgeline Inspections",
  phone: "555 0142",
  email: "hello@ridgeline.example",
  address: ["12 Main Street"],
  hours: { monday: week, tuesday: week, wednesday: week, thursday: week, friday: week, saturday: "closed", sunday: "closed" },
  social: [],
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
  await expect(bar.getByText("No unpublished changes")).toBeVisible();
  return { bar, requests: (rig as unknown as { requests: unknown[] }).requests };
}

async function toBusiness(page: Page, touch: boolean): Promise<Locator> {
  const dlg = await openSheet(page, headline(page), touch, HEADLINE_LABEL);
  return openScreen(page, dlg, "Business", touch);
}

test("Business is the last tile; its screen has the facts and the voice, is accessible and has big targets", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName);
  const dlg = await openSheet(page, headline(page), touch, HEADLINE_LABEL);
  await expect(dlg.locator(".tiles button").last()).toHaveAccessibleName("Business");
  const view = await openScreen(page, dlg, "Business", touch);
  await expect(view.getByRole("group", { name: "Facts" })).toBeVisible();
  await expect(view.getByRole("group", { name: "Voice" })).toBeVisible();
  await expect(view.getByText("Name, phone, email and social links show on every page. A change there changes them all.")).toBeVisible();
  await expect(view.getByText("Suggestions will sound like this.")).toBeVisible();
  await expect(view.getByText("Social links show in the footer once you publish.")).toBeAttached();
  await expect(view.getByLabel("Business name")).toHaveValue("Ridgeline Inspections");
  await expect(view.getByLabel("Monday opens", { exact: true })).toHaveValue("09:00");
  await expect(view.getByLabel("Saturday open", { exact: true })).not.toBeChecked();
  await expect(view.getByRole("button", { name: "Save facts" })).toBeAttached();
  await expect(view.getByRole("button", { name: "Save voice" })).toBeAttached();
  await axeClean(page);
  await expectTargets(view);
  // The sheet keeps its half-screen cap and scrolls inside.
  const box = (await sheet(page).boundingBox())!;
  expect(box.height).toBeLessThanOrEqual(844 * 0.55);
});

test("Save facts draws the new hours on the page, refuses a bad time next to its field and saves nothing then", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { bar } = await start(page, context, browserName);
  const hours = await addHours(page);
  const view = await toBusiness(page, touch);
  await view.getByLabel("Saturday open", { exact: true }).check();
  await view.getByLabel("Saturday opens", { exact: true }).fill("10:00");
  await view.getByLabel("Saturday closes", { exact: true }).fill("14:00");
  const save = view.getByRole("button", { name: "Save facts" });
  await press(save, touch);
  await expect(bar.getByText("1 unpublished change")).toBeVisible();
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
  await expect(bar.getByText("1 unpublished change")).toBeVisible();
  await expect(hours.getByText("Sunday")).toHaveCount(1);
  await expect(hours.getByText("15 pm")).toHaveCount(0);

  // Saying "don't show opening hours" hides the list; fixing nothing else is needed for that save.
  await view.getByLabel("Sunday open", { exact: true }).uncheck();
  await view.getByLabel("Don't show opening hours").check();
  await press(save, touch);
  await expect(hours).toBeHidden();
  await expect(closes).not.toHaveAttribute("aria-invalid", "true");
});

test("Save voice keeps the words, and the next ask carries the voice and the facts to the AI", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { bar, requests } = await start(page, context, browserName, {});
  const view = await toBusiness(page, touch);
  await view.getByLabel("Saturday open", { exact: true }).check();
  await view.getByLabel("Saturday opens", { exact: true }).fill("10:00");
  await view.getByLabel("Saturday closes", { exact: true }).fill("14:00");
  await press(view.getByRole("button", { name: "Save facts" }), touch);
  await expect(bar.getByText("1 unpublished change")).toBeVisible();
  await view.getByLabel("How it sounds, in three words").fill("calm, plain, warm");
  await view.getByLabel("One example sentence").fill("We find the problem before it finds you.");
  const saveVoice = view.getByRole("button", { name: "Save voice" });
  await press(saveVoice, touch);
  await expect(bar.getByText("3 unpublished changes")).toBeVisible();
  await expect(saveVoice).toBeFocused();

  await press(view.getByRole("button", { name: "Back" }), touch);
  const again = await openScreen(page, sheet(page, HEADLINE_LABEL), "Business", touch);
  await expect(again.getByLabel("How it sounds, in three words")).toHaveValue("calm, plain, warm");
  await press(again.getByRole("button", { name: "Back" }), touch);
  const text = await openScreen(page, sheet(page, HEADLINE_LABEL), "Text", touch);
  await activate(page, text.getByRole("button", { name: "Rewrite it for me", exact: true }), touch);
  const ask = sheet(page, "Something else");
  await ask.getByLabel("What would you like to change?").fill("make the headline shorter");
  await activate(page, ask.getByRole("button", { name: "Send", exact: true }), touch);
  await expect(headline(page)).toHaveText("A shorter headline");
  const body = JSON.stringify(requests[requests.length - 1]);
  expect(body).toContain("<owner_voice>");
  expect(body).toContain("calm, plain, warm");
  expect(body).toContain("<business_facts>");
  expect(body).toContain("Ridgeline Inspections");
  expect(body).toContain("Saturday: 10 am to 2 pm");
});


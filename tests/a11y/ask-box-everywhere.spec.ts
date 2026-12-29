// The one ask box is on every screen of the editor (docs/superpowers/specs/2026-12-29-ask-conversation-design.md, section 3): at the foot
// of the sheet whatever it shows, forms included, in the card words are typed in, and in the bar. A walk presses what the screens offer,
// opens each screen it finds and looks for the box there, in the owner's editor and in the demo, on a small phone, where it is tightest.
import { expect, test, type Page } from "@playwright/test";
import { askBox, demoHeadline, editorHost, openMore, openOwnerDemo, openTryDemo, press, SITE } from "./edit-sheet-support";

test.use({ viewport: { width: 320, height: 568 }, hasTouch: true });
const TYPES = ["photo-text", "faq", "team", "closing-cta"];

interface Look { view: string; title: string; wrong: string; buttons: string[] }
/** The open sheet, what is wrong with the box on it, and what else can be pressed. */
const look = (page: Page): Promise<Look | null> => page.evaluate(() => {
  const root = document.getElementById("hl-edit-host")!.shadowRoot!;
  const dialog = root.querySelector("dialog.sheet[open]");
  if (!dialog) return null;
  const boxes = [...root.querySelectorAll("#hl-line-box")];
  const wrong: string[] = [];
  if (boxes.length !== 1) wrong.push(`${boxes.length} boxes`);
  const parts = [boxes[0]!, ...["Add photo", "Microphone", "Send"].map((name) => [...dialog.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name))];
  parts.forEach((part, i) => {
    const name = ["the box", "Add photo", "Microphone", "Send"][i]!;
    if (!part || !dialog.contains(part)) { wrong.push(`${name} is not on it`); return; }
    const r = part.getBoundingClientRect();
    if (r.height < 44 || r.width < 44) wrong.push(`${name} is ${Math.round(r.width)} by ${Math.round(r.height)}`);
    if (r.top < 0 || r.bottom > innerHeight + 0.5 || r.left < 0 || r.right > innerWidth + 0.5) wrong.push(`${name} is off the screen`);
    const top = root.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!top || !(part === top || part.contains(top))) wrong.push(`${name} is under something`);
  });
  const body = dialog.querySelector(".sbody")!.getBoundingClientRect();
  if (body.height < 90) wrong.push(`only ${Math.round(body.height)}px of the screen's own part show`);
  const line = dialog.querySelector(".askline")!;
  const buttons = [...dialog.querySelectorAll("button")].filter((b) => !line.contains(b) && b.getClientRects().length > 0 && b.getAttribute("aria-disabled") !== "true" && !(b as HTMLButtonElement).disabled).map((b) => (b.getAttribute("aria-label") ?? b.textContent ?? "").replace(/\s+/g, " ").trim());
  return { view: dialog.getAttribute("data-view") ?? "", title: dialog.querySelector("h2")!.textContent ?? "", wrong: wrong.join(", "), buttons };
});
const pressIn = (page: Page, name: string): Promise<boolean> => page.evaluate((wanted) => {
  const dialog = document.getElementById("hl-edit-host")!.shadowRoot!.querySelector("dialog.sheet[open]");
  const found = [...(dialog?.querySelectorAll("button") ?? [])].find((b) => b.getClientRects().length > 0 && (b.getAttribute("aria-label") ?? b.textContent ?? "").replace(/\s+/g, " ").trim() === wanted) as HTMLButtonElement | undefined;
  found?.click();
  return !!found;
}, name);
/** What changes the page, sends something, leaves the page or only goes back: the walk is after screens. */
const LEFT_ALONE = /^(Save|Done|Remove|Hide|Show|Duplicate|Move|Take|Undo|Redo|Publish|Exit|Reset|Discard|Close|Back|Send$|Start over|Put|Make|Go to|Open|Bold|Italic|Accent|Add a photo or file|Choose|Change$|Closed|Switch to|Use |Set |#|Look:|Keep|Speak|Remove|More things|Owner home|Drop|Set aside|Pull)/;
const kind = (view: string, name: string): string => `${view}:${name.replace(/[“"].*[”"]/g, "“”").replace(/\d+/g, "0")}`;

async function shut(page: Page): Promise<void> {
  for (let n = 0; n < 4 && (await page.locator("#hl-edit-host dialog[open]").count()) > 0; n += 1) { await page.keyboard.press("Escape"); await page.waitForTimeout(60); }
  await expect(page.locator("#hl-edit-host dialog[open]")).toHaveCount(0);
}
type Door = readonly [name: string, open: () => Promise<unknown>];
async function walk(page: Page, doors: readonly Door[]): Promise<{ views: string[]; wrong: string[] }> {
  const seen = new Map<string, Look>();
  const tried = new Set<string>();
  const wrong: string[] = [];
  for (const [name, open] of doors) {
    const paths: string[][] = [[]];
    while (paths.length > 0) {
      const path = paths.shift()!;
      await shut(page);
      await open();
      await expect(page.locator("#hl-edit-host dialog.sheet[open]")).toBeVisible();
      let there = true;
      for (const step of path) {
        there = await pressIn(page, step);
        if (!there) break;
        await page.waitForTimeout(120);
      }
      // The keyboard of the box is not up, and the sheet's own motion is over.
      await page.waitForTimeout(260);
      const now = there ? await look(page) : null;
      if (!now) continue;
      const id = `${now.view} (${now.title.replace(/[“"].*[”"]/g, "“”")})`;
      if (seen.has(id)) continue;
      seen.set(id, now);
      if (now.wrong !== "") wrong.push(`${id}, from ${name}${path.map((step) => ` > ${step}`).join("")}: ${now.wrong}`);
      if (path.length >= 4) continue;
      for (const button of now.buttons) {
        const key = kind(now.view, button);
        if (LEFT_ALONE.test(button) || tried.has(key)) continue;
        tried.add(key);
        paths.push([...path, button]);
      }
    }
  }
  await shut(page);
  return { views: [...new Set([...seen.values()].map((one) => one.view))].sort(), wrong };
}
/** The screens the walk must have been on, so that a walk that found no way in never passes. */
const MUST = ["ask", "business", "design", "files", "focus", "main", "more", "new", "newpage", "page", "pick", "picker", "quick", "send", "style"];

const doorsOf = (page: Page): readonly Door[] => {
  const thing = (selector: string) => () => press(page.locator(selector).first(), true);
  return [
    ["Quick changes", () => press(editorHost(page).getByRole("button", { name: "Quick changes", exact: true }), true)],
    ["the headline's More", () => openMore(page, demoHeadline(page), true)],
    ["a photo", thing('[data-block="photo-text"] [data-hl-f="/image"]')],
    ["a question's More", () => openMore(page, page.locator('[data-block="faq"] [data-hl-f$="/question"]').first(), true)],
    ["a person's options", () => press(page.locator('[data-block="team"]').getByRole("button", { name: /: options$/ }).first(), true)],
    ["the button's More", () => openMore(page, page.locator('[data-block="closing-cta"] [data-hl-f$="/label"]').first(), true)],
  ];
};
async function inTheBarAndTheCard(page: Page): Promise<void> {
  await shut(page);
  await expect(page.locator(".bar #hl-line-box")).toBeInViewport({ ratio: 1 });
  await press(demoHeadline(page), true);
  await expect(page.locator("dialog.card[open] #hl-line-box")).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Escape");
  await expect(page.locator(".bar #hl-line-box")).toBeVisible();
}

test("the box is there on every screen of the owner's editor", async ({ page, browserName }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "one phone project: the walk sets its own size");
  test.setTimeout(240_000);
  await openOwnerDemo(page, browserName, TYPES, { ai: {}, site: SITE });
  await expect(askBox(page)).toBeVisible();
  const { views, wrong } = await walk(page, doorsOf(page));
  expect(wrong).toEqual([]);
  expect(MUST.filter((view) => !views.includes(view)), views.join(" ")).toEqual([]);
  await inTheBarAndTheCard(page);
});

test("the box is there on every screen of the demo", async ({ page, browserName }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "one phone project: the walk sets its own size");
  test.setTimeout(240_000);
  await openTryDemo(page, browserName, TYPES);
  await expect(askBox(page)).toBeVisible();
  const { views, wrong } = await walk(page, doorsOf(page));
  expect(wrong).toEqual([]);
  expect(MUST.filter((view) => !views.includes(view)), views.join(" ")).toEqual([]);
  await inTheBarAndTheCard(page);
});

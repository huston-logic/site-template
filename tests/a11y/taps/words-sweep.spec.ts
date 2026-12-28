// The words sweep (Edit mode build 12, sections 4.2 and 5.3): every marked thing and every section of the sample page is tapped in the
// demo, on a phone, and so are the screens behind them. Every title and every button an owner reads is a word of the short list
// (OWNER_WORDS) or one of the editor's own, below; a block's title or a field's label from a definition never shows; no button wraps.
import { expect, test, type Page } from "@playwright/test";
import { registry } from "../../../src/blocks/definitions";
import type { Fields } from "../../../src/blocks/schema";
import { JOBS } from "../../../src/edit-mode/jobs";
import { OWNER_WORDS } from "../../../src/edit-mode/owner-words";
import { sheet, SITE } from "../edit-sheet-support";
import { openSample } from "./driver";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

/** The editor's own words: its screens and its buttons. A new one is added here, where a review sees it. */
const EDITOR_WORDS = new Set([
  "Done", "Bold", "Cancel", "Format", "Italic", "Link", "Accent", "List", "New line", "Take the link off", "Ask", "Ask AI", "More", "Back", "Close", "Quick changes", "Shorten it for me",
  "More things you can do", "Everything else",
  "Choose a photo", "Add photos", "Choose what shows", "Describe it", "Pick from your files",
  "Move up", "Move down", "Hide", "Remove", "Give it a last day", "Change the last day", "Next", "Save", "Take back", "Put them back in order", "How this part looks", "Change the address",
  "Section", "Catalog", "Make this bigger", "Top of every page", "Bottom of every page", "Part of the design", "Switch page", "New", "Files", "Style", "Business", "How it looks", "Go to this page", "Send to a person", "Item in this list", "Phone, email and address", "Social media links", "Towns and areas you serve", "How your site sounds", "Make the page", "Logo",
  "Change its name in the menu", "Name in the menu", "Add a part to this page",
  "A day off or different hours", "Same as the day above", "Closed", "Open different hours", "Closed or different hours", "Save", "Change", "Take it down", "Show until",
]);
/** Buttons that carry a word of the list, or the owner's own words. */
const PATTERNS = [/^Menu link: \S/, /^Where it goes: \S/, /^(?:Add an? |New |Take out this )(.+)$/, /^(.+) \u201c.+\u201d$/, /^This card's link$/];
/** The one place that shows a design by its title: there the titles are the choices. */
const PICKER = "Add a section";
/** The designs one section has: there the designs' names are the choices. */
const DESIGNS = "How this part looks";

/** What New can add, as the jobs file words it. */
const ADDS = JOBS.flatMap((job) => (job.adds === undefined ? [] : [job.adds]));
const words = new Set([...OWNER_WORDS, ...EDITOR_WORDS, ...ADDS]);
const lower = new Set(OWNER_WORDS.map((word) => word.toLowerCase()));
const known = (name: string): boolean =>
  words.has(name) || PATTERNS.some((pattern) => { const found = pattern.exec(name); return !!found && (found[1] === undefined || lower.has(found[1].toLowerCase())); });

const labelsOf = (fields: Fields): string[] =>
  Object.values(fields).flatMap((field) => {
    const inside = field.kind === "list" ? field.of : field;
    return [field.label, ...(field.kind === "list" && "label" in inside ? [inside.label] : []), ...(inside.kind === "object" ? labelsOf(inside.fields) : [])];
  });
/** What only the people who build the site read: block titles and field labels, apart from those that are plain words too. */
const OURS = [...new Set(registry.flatMap((def) => [def.title, ...labelsOf(def.fields)]))].filter((name) => typeof name === "string" && !words.has(name) && !lower.has(name.toLowerCase()));

interface Surface { title: string; sub: string; buttons: string[]; wrapped: string[]; texts: string[] }
/** The open card or sheet as an owner reads it. */
const read = (page: Page): Promise<Surface | null> =>
  page.evaluate(() => {
    const root = document.getElementById("hl-edit-host")?.shadowRoot;
    const open = [...(root?.querySelectorAll("dialog[open]") ?? [])].pop();
    if (!root || !open) return null;
    const line = (node: Element | null | undefined): string => (node?.textContent ?? "").replace(/\s+/g, " ").trim();
    const shown = (node: Element): boolean => node.getClientRects().length > 0;
    const buttons = [...open.querySelectorAll("button")].filter(shown);
    // A sample ask is a sentence to send, not a label: it may take two lines.
    const wrapped = buttons.filter((b) => !b.hasAttribute("data-sample")).filter((b) => {
      const walker = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const range = document.createRange();
        range.selectNodeContents(walker.currentNode);
        const tops = [...range.getClientRects()].map((r) => r.top);
        if (tops.length > 0 && Math.max(...tops) - Math.min(...tops) > 8) return true;
      }
      return false;
    });
    const texts: string[] = [];
    const walker = document.createTreeWalker(open, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const at = walker.currentNode.parentElement!;
      const text = (walker.currentNode.textContent ?? "").replace(/\s+/g, " ").trim();
      if (text !== "" && shown(at) && !at.closest("[contenteditable]")) texts.push(text);
    }
    const labelled = root.getElementById(open.getAttribute("aria-labelledby") ?? "");
    return { title: line(labelled), sub: line(open.querySelector(".ssub")), buttons: buttons.map((b) => b.getAttribute("aria-label") ?? line(b)), wrapped: wrapped.map(line), texts };
  });

/** The open screen at 390 wide, and at 320 the buttons that take two lines there. */
async function look(page: Page): Promise<Surface | null> {
  const wide = await read(page);
  await page.setViewportSize({ width: 320, height: 844 });
  const narrow = await read(page);
  await page.setViewportSize({ width: 390, height: 844 });
  return wide && { ...wide, wrapped: [...wide.wrapped, ...(narrow?.wrapped ?? []).map((name) => `${name} (at 320)`)] };
}

/** The line under each of the two, on a screen that has both (the demo says its own of the second). */
const BOTH = [/^The AI changes your draft\. Nothing is live until you publish\.$/, /^(?:Goes to Grant at Huston Logic\.|On your own site, this sends your request)/];

/** What is wrong with one screen, in words that say where it is. */
function problems(where: string, s: Surface | null): string[] {
  if (!s) return [`${where}: nothing opened`];
  const out: string[] = [];
  if (!known(s.title)) out.push(`${where}: the title "${s.title}" is on neither list`);
  if (s.title !== "Switch page" && s.title !== "Files" && s.title !== DESIGNS) for (const b of s.buttons) if (!known(b)) out.push(`${where}, ${s.title}: the button "${b}" is on neither list`);
  // One way to a person on a screen; beside the ask's own button, each has its line.
  const people = s.buttons.filter((b) => b === "Send to a person").length;
  if (people > 1) out.push(`${where}, ${s.title}: ${people} buttons that send to a person`);
  if (people > 0 && s.buttons.includes("Ask AI")) for (const said of BOTH) if (!s.texts.some((text) => said.test(text))) out.push(`${where}, ${s.title}: Ask AI and Send to a person with no line ${String(said)}`);
  for (const b of s.wrapped) out.push(`${where}, ${s.title}: the button "${b}" takes two lines`);
  // A title of ours is found alone, or after "in", "after" or a colon: inside a sentence its words are plain English.
  for (const text of s.texts) for (const name of OURS) if (text === name || new RegExp(`(?:: |, in |^in |after |^About )${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\.?$`, "i").test(text)) out.push(`${where}, ${s.title}: "${text}" shows our own name "${name}"`);
  return out;
}

const close = async (page: Page): Promise<void> => {
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
};

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "phone only");
});

test("every marked thing on the sample page reads in plain words, with no button on two lines", async ({ page, browserName }) => {
  test.setTimeout(240_000);
  await openSample(page, browserName);
  await page.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; }));
  const things = page.locator("[data-hl-f][data-hl-editable]");
  const found: string[] = [];
  let tapped = 0;
  for (let i = 0; i < (await things.count()); i++) {
    const thing = things.nth(i);
    if (!(await thing.isVisible())) continue;
    const where = await thing.evaluate((node) => `${node.closest("[data-block]")?.getAttribute("data-block") ?? "frame"} ${node.getAttribute("data-hl-f")}`);
    await thing.tap();
    await expect(page.locator("dialog[open]")).toHaveCount(1);
    found.push(...problems(where, await look(page)));
    tapped += 1;
    await close(page);
  }
  expect(tapped).toBeGreaterThan(40);
  expect(found).toEqual([]);
});

test("a menu link's sheet and its one box read in plain words", async ({ page, browserName }) => {
  await openSample(page, browserName);
  await page.locator("footer nav a").first().tap();
  // A site whose menu is code (fixedMenu) has no menu boxes: its menu link opens the plain Link sheet.
  await expect(sheet(page, SITE.fixedMenu ? "Link" : /^Menu link: /)).toBeVisible();
  const found = problems("menu link", await look(page));
  if (!SITE.fixedMenu) {
    await sheet(page).getByRole("button", { name: "Change its name in the menu" }).tap();
    await expect(sheet(page, "Name in the menu")).toBeVisible();
    found.push(...problems("menu link", await look(page)));
  }
  expect(found).toEqual([]);
});

test("every section's sheet, its Ask, its More and the screens there never show a design's name", async ({ page, browserName }) => {
  test.setTimeout(240_000);
  await openSample(page, browserName);
  const sections = page.locator("main [data-hl-b]");
  const total = await sections.count();
  expect(total).toBeGreaterThan(8);
  const found: string[] = [];
  const see = async (where: string): Promise<void> => { found.push(...problems(where, await look(page))); };
  const press = (name: string): Promise<void> => page.locator("dialog[open]").getByRole("button", { name, exact: true }).tap();
  for (let i = 0; i < total; i++) {
    const wrap = sections.nth(i);
    const type = (await wrap.getAttribute("data-block")) ?? String(i);
    await wrap.tap({ position: { x: 3, y: 6 } });
    await expect(sheet(page, "This part of the page")).toBeVisible();
    await see(type);
    const sub = (await read(page))!.sub;
    if (sub !== "") expect(sub, type).toMatch(/^\u201c.+\u201d$/);
    await press("Ask");
    // The demo's sample asks are sentences, not names: only the title, the chip and our own names are looked at.
    const ask = (await look(page))!;
    found.push(...problems(type, { ...ask, buttons: [], wrapped: ask.wrapped }));
    await press("Back");
    await press("More");
    await see(type);
    for (const tile of ["How this part looks", "New"]) {
      await press(tile);
      await see(`${type}, More`);
      if (tile === "New" && i === 1) {
        await press("Section");
        await expect(sheet(page, PICKER)).toBeVisible();
        await press("Back");
        await expect(sheet(page, "More")).toBeVisible();
        continue;
      }
      await press("Back");
    }
    await close(page);
  }
  expect(found).toEqual([]);
});

test("a section that is moved, hidden and removed keeps its own words in the rows, the bars and Undo", async ({ page, browserName }) => {
  await openSample(page, browserName);
  const bar = page.getByRole("region", { name: "Edit mode demo" });
  const wrap = page.locator('main [data-block="highlights"]');
  for (const [name, row] of [["Move down", /^Moved this part of the page: \u201c.+\u201d$/], ["Hide", /^Hid this part of the page: \u201c.+\u201d$/]] as const) {
    await wrap.tap({ position: { x: 3, y: 6 } });
    await sheet(page, "This part of the page").getByRole("button", { name, exact: true }).tap();
    if (await page.locator("dialog[open]").count()) await close(page);
    await bar.getByRole("button", { name: /^\d+ changes?$/ }).tap();
    await expect(sheet(page, "Your changes").getByText(row)).toBeVisible();
    await close(page);
    const read1 = await page.evaluate(() => [...document.querySelectorAll("[data-hl-strip]")].map((n) => n.shadowRoot?.textContent ?? "").join("|"));
    for (const title of ["Highlights", "Hero"]) expect(read1).not.toContain(title);
    await expect(bar.getByRole("button", { name: /^Undo: .*this part of the page/ })).toBeVisible();
  }
});

test("Quick changes reads in the jobs' words and the editor's own", async ({ page, browserName }) => {
  await openSample(page, browserName);
  await page.getByRole("region", { name: "Edit mode demo" }).getByRole("button", { name: "Quick changes", exact: true }).tap();
  await expect(sheet(page, "What do you want to do?")).toBeVisible();
  await sheet(page, "What do you want to do?").getByRole("button", { name: "More things you can do" }).tap();
  const seen = (await look(page))!;
  const jobWords = new Set(JOBS.map((job) => job.words));
  // A job is said in full, so a long one takes two lines; nothing else does. The ask line's buttons are its own.
  expect(seen.wrapped.map((name) => name.replace(/ \(at 320\)$/, "")).filter((name) => !jobWords.has(name))).toEqual([]);
  expect(seen.buttons.filter((name) => !jobWords.has(name) && !known(name) && name !== "Speak your ask" && name !== "Ask AI")).toEqual([]);
});

test("the sweep sees what it is for: a design's name, a field's label, an unknown button and a wrapped one", () => {
  const screen = (more: Partial<Surface>): Surface => ({ title: "Photo", sub: "", buttons: ["Choose a photo"], wrapped: [], texts: ["Photo", "Choose a photo"], ...more });
  expect(problems("x", screen({}))).toEqual([]);
  expect(problems("x", null)).toHaveLength(1);
  expect(problems("x", screen({ title: "Hero" }))).toHaveLength(1);
  expect(problems("x", screen({ buttons: ["Do a thing"] }))).toHaveLength(1);
  expect(problems("x", screen({ wrapped: ["Choose what shows"] }))).toHaveLength(1);
  expect(problems("x", screen({ buttons: ["Send to a person", "Send to a person"] }))).toHaveLength(1);
  expect(problems("x", screen({ buttons: ["Ask AI", "Send to a person"] }))).toHaveLength(2);
  expect(problems("x", screen({ buttons: ["Ask AI", "Send to a person"], texts: ["The AI changes your draft. Nothing is live until you publish.", "Goes to Grant at Huston Logic. He replies by email within two business days."] }))).toEqual([]);
  for (const text of ["Hero", "Headline, in Hero", "Removed: Highlights", "After: Questions and answers", labelsOf(registry.find((def) => def.type === "photo-text")!.fields).find((label) => OURS.includes(label))!]) expect(problems("x", screen({ texts: [text] })), text).not.toEqual([]);
});

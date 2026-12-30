// The words sweep (Edit mode build 12, sections 4.2 and 5.3): every marked thing and every section of the sample page is tapped in the
// demo, on a phone, and so are the screens behind them. Every title and every button an owner reads is a word of the short list
// (OWNER_WORDS) or one of the editor's own, below; a block's title or a field's label from a definition never shows; no button wraps.
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { registry } from "../../../src/blocks/definitions";
import type { Fields } from "../../../src/blocks/schema";
import { JOBS } from "../../../src/edit-mode/jobs";
import { OWNER_WORDS } from "../../../src/edit-mode/owner-words";
import { headline, openAsk, openLiveDemo, ownerSession, pageFiles, sheet, SITE, editorHost, askBox, newestTurn } from "../edit-sheet-support";
import { openSample } from "./driver";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

/** The editor's own words: its screens and its buttons. A new one is added here, where a review sees it. */
const EDITOR_WORDS = new Set([
  "Done", "Bold", "Cancel", "Format", "Italic", "Link", "Accent", "List", "New line", "Take the link off", "Ask", "Add photo", "Microphone", "Send", "See chat", "Start over", "Try again", "Undo", "See what changed", "Do it", "Build", "Change my ask", "More", "Back", "Close", "Quick changes", "What do you want to do?", "Change this page", "Ask about the whole page", "Shorten it for me",
  "More things you can do", "Everything else",
  "Choose a photo", "Add photos", "Choose what shows", "Describe it", "Pick from your files",
  "Move up", "Move down", "Duplicate", "Duplicate this part", "Room for more", "Hide", "Remove", "Remove this button", "See sample asks", "Try a sample ask", "Hide this part", "Give it a last day", "Change the last day", "Next", "Save", "Take back", "Put them back in order", "How this part looks", "Change the address",
  "Section", "Catalog", "Make this bigger", "Top of every page", "Bottom of every page", "Part of the design", "Switch page", "New", "Files", "Style", "Business", "How it looks", "Go to this page", "Send to a person", "Item in this list", "Phone, email and address", "Social media links", "Towns and areas you serve", "How your site sounds", "Make the page", "Logo",
  "Change its name in the menu", "Name in the menu", "Add a part to this page",
  "A day off or different hours", "Same as the day above", "Closed", "Open different hours", "Closed or different hours", "Save", "Change", "Take it down", "Show until",
  "See it as visitors will", "Back to editing",
]);
/** Buttons that carry a word of the list, or the owner's own words. */
const PATTERNS = [/^Menu link: \S/, /^Where it goes: \S/, /^(?:Add an? |New |Take out this )(.+)$/, /^(.+) \u201c.+\u201d$/, /^This card's link$/, /^Need more \S.*\?$/];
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
    // A sample ask is a sentence to send, not a label: it may take two lines.
    const buttons = [...open.querySelectorAll("button:not([data-sample])")].filter(shown);
    const wrapped = buttons.filter((b) => {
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

const QUICK = "What do you want to do?";
const PEOPLE = "Send to a person";
/** The line under it where the ask box could be taken for it: Quick changes and the conversation (the demo says its own). */
const WHO = /^(?:Goes to Grant at Huston Logic\.|On your own site, this sends your request)/;

/** What is wrong with one screen, in words that say where it is. */
function problems(where: string, s: Surface | null): string[] {
  if (!s) return [`${where}: nothing opened`];
  const out: string[] = [];
  if (!known(s.title)) out.push(`${where}: the title "${s.title}" is on neither list`);
  if (s.title !== "Switch page" && s.title !== "Files" && s.title !== DESIGNS) for (const b of s.buttons) if (!known(b)) out.push(`${where}, ${s.title}: the button "${b}" is on neither list`);
  // One way to a person on a screen; where asks are sent and answered, its line says who that is.
  const people = s.buttons.filter((b) => b === "Send to a person").length;
  if (people > 1) out.push(`${where}, ${s.title}: ${people} buttons that send to a person`);
  const saidWho = s.texts.filter((text) => WHO.test(text)).length;
  if (saidWho > 1 || (saidWho === 0 && (s.title === PEOPLE || (people > 0 && (s.title === QUICK || s.title === "Ask"))))) out.push(`${where}, ${s.title}: where a request to a person goes is said ${saidWho} times`);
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

test("every section's sheet, what the box is about, its More and the screens there never show a design's name", async ({ page, browserName }) => {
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
    // The box says what it is about, to whoever hears it too.
    await expect(askBox(page)).toHaveAccessibleName(/^Ask about this /);
    await askBox(page).focus();
    await see(type);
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

test("See it as visitors will reads in the owner's words, on one line, on both screens that have it and in the view", async ({ page, browserName }) => {
  await openSample(page, browserName);
  const bar = page.getByRole("region", { name: "Edit mode demo" });
  const wrap = page.locator('main [data-block="highlights"]');
  await wrap.tap({ position: { x: 3, y: 6 } });
  await sheet(page, "This part of the page").getByRole("button", { name: "Hide", exact: true }).tap();
  if (await page.locator("dialog[open]").count()) await close(page);
  for (const door of [/^\d+ changes?$/, /^Publish$/]) {
    await bar.getByRole("button", { name: door }).tap();
    const see = page.locator("dialog[open]").getByRole("button", { name: "See it as visitors will", exact: true });
    await expect(see).toBeVisible();
    const screen = (await look(page))!;
    expect(screen.buttons.filter((name) => name === "See it as visitors will" && known(name))).toHaveLength(1);
    expect(screen.wrapped.filter((name) => name.startsWith("See it as"))).toEqual([]);
    await see.tap();
    const view = page.getByRole("region", { name: "As visitors will see it" });
    await expect(view.getByRole("button")).toHaveText(["Back to editing"]);
    expect(known("Back to editing")).toBe(true);
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      const [words, back] = [(await view.getByText("As visitors will see it", { exact: true }).boundingBox())!, (await view.getByRole("button").boundingBox())!];
      expect(words.x + words.width, `${width}: words and button side by side`).toBeLessThanOrEqual(back.x);
      expect(back.x + back.width, `${width}: on the screen`).toBeLessThanOrEqual(width);
      expect(back.height, `${width}: on one line`).toBeLessThan(60);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await view.getByRole("button").tap();
    await expect(see).toBeVisible();
    await close(page);
  }
});

const jobWords = new Set(JOBS.map((job) => job.words));
/** Quick changes, by the rules of every other screen. A job is said in full, so a long one may take two lines; nothing else may. */
const quickProblems = (where: string, s: Surface | null): string[] =>
  problems(where, s && { ...s, buttons: s.buttons.filter((name) => !jobWords.has(name)), wrapped: s.wrapped.filter((name) => !jobWords.has(name.replace(/ \(at 320\)$/, ""))) });

/** Opens Quick changes from the bar, all of it. */
async function openQuick(page: Page): Promise<void> {
  await page.getByRole("region", { name: /^Edit mode/ }).getByRole("button", { name: "Quick changes", exact: true }).tap();
  await expect(sheet(page, QUICK)).toBeVisible();
  const more = sheet(page, QUICK).getByRole("button", { name: "More things you can do" });
  if (await more.count()) await more.tap();
}
/** Types into the ask box of the open sheet and presses Send. */
async function say(page: Page, words: string): Promise<void> {
  await page.locator("dialog[open] #hl-line-box").fill(words);
  await editorHost(page).getByRole("button", { name: "Send", exact: true }).tap();
}

/** Every door into Quick changes: the owner's editor and the demo, each with the ask box off and on. */
const DOORS: readonly { name: string; asks: boolean; open: (page: Page, context: BrowserContext, browserName: string) => Promise<void> }[] = [
  { name: "the demo, ask box off", asks: false, open: (page, _context, browserName) => openSample(page, browserName) },
  { name: "the demo, ask box on", asks: true, open: (page, _context, browserName) => openLiveDemo(page, browserName, { outcome: "cannot", reason: "That needs a new kind of section." }) },
  { name: "the owner's editor, ask box off", asks: false, open: (page, context, browserName) => openOwner(page, context, browserName, {}) },
  { name: "the owner's editor, ask box on", asks: true, open: (page, context, browserName) => openOwner(page, context, browserName, { ai: {} }) },
];
async function openOwner(page: Page, context: BrowserContext, browserName: string, options: { ai?: Record<string, never> }): Promise<void> {
  await ownerSession(page, context, browserName, pageFiles(), options);
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No changes yet")).toBeVisible();
}

for (const door of DOORS) {
  test(`Quick changes: plain words, one way to a person, and a line under it, before and after asking: ${door.name}`, async ({ page, context, browserName }) => {
    test.slow();
    await door.open(page, context, browserName);
    await openQuick(page);
    const found = quickProblems("Quick changes", await look(page));
    const opened = (await read(page))!;
    expect(opened.buttons).toContain("Send");
    expect(opened.buttons).toContain(PEOPLE);
    // Nothing typed, then something a tap cannot do: whatever the line says, the rules hold.
    await say(page, "");
    found.push(...quickProblems("Quick changes, nothing typed", await look(page)));
    await say(page, "let people book online");
    if (door.asks) {
      const person = page.locator("dialog[open]").getByRole("button", { name: PEOPLE, exact: true });
      await expect(person).toHaveCount(1);
      found.push(...problems("the answer", await look(page)));
      // The line speaks again, with the way to a person still there.
      await say(page, "");
      found.push(...problems("the answer, nothing typed", await look(page)));
      await person.tap();
      await expect(sheet(page, PEOPLE)).toBeVisible();
      found.push(...problems("the request", await look(page)));
    } else if (door.name.startsWith("the demo")) {
      // Its answer is a message of the conversation, with the samples under it.
      await expect(newestTurn(page).getByText(/^On your own site, this asks the AI\./)).toBeVisible();
      found.push(...problems("the answer", await look(page)));
      // Words that name a job of the list are answered with that job, and the samples one tap away.
      await say(page, "hide the trampoline part");
      await expect(newestTurn(page).getByText(/You can also do it yourself:$/)).toBeVisible();
      found.push(...quickProblems("the answer that names a job", await look(page)));
    } else {
      await expect(page.locator("dialog[open] #hl-line-status")).not.toBeEmpty();
      const now = (await look(page))!;
      found.push(...quickProblems("Quick changes, asked", now));
      expect(now.buttons).toContain(PEOPLE);
      // The one that is there takes along what was typed.
      await page.locator("dialog[open]").getByRole("button", { name: PEOPLE, exact: true }).tap();
      await expect(sheet(page, PEOPLE).getByLabel("What do you need? Say it in your own words.")).toHaveValue("let people book online");
      found.push(...problems("the request", await look(page)));
      await sheet(page, PEOPLE).getByRole("button", { name: "Back", exact: true }).tap();
      await expect(sheet(page, QUICK)).toBeVisible();
      found.push(...quickProblems("Quick changes, back again", await look(page)));
    }
    expect(found).toEqual([]);
  });
}

test("asked from the words card with the ask box off: the box says why, with one way to a person and the line under it, and what was typed goes along", async ({ page, context, browserName }) => {
  await openOwner(page, context, browserName, {});
  await openAsk(page, headline(page), true);
  await askBox(page).fill("let people book online");
  await editorHost(page).getByRole("button", { name: "Send", exact: true }).tap();
  await expect(editorHost(page).getByText("That needs the ask box, which isn't on for this site.").filter({ visible: true })).toBeVisible();
  const person = editorHost(page).getByRole("button", { name: PEOPLE, exact: true });
  await expect(person).toHaveCount(1);
  await expect(editorHost(page).getByText(/^Goes to Grant at Huston Logic\./).filter({ visible: true })).toHaveCount(1);
  await person.tap();
  await expect(sheet(page, PEOPLE).getByLabel("What do you need? Say it in your own words.")).toHaveValue("let people book online");
  expect(problems("the request", await look(page))).toEqual([]);
});

test("a \"can't\" in the demo never says a request goes to Grant or that he replies", async ({ page, browserName }) => {
  await openLiveDemo(page, browserName, { outcome: "cannot", reason: "That needs a new kind of section." });
  await openQuick(page);
  expect((await read(page))!.texts.join("\n")).not.toMatch(/Grant|replies/);
  await say(page, "add a pricing calculator");
  await expect(page.locator("dialog[open]").getByText("That needs a new kind of section.")).toBeVisible();
  const { texts } = (await read(page))!;
  expect(texts).toContain("On your own site, this sends your request to Huston Logic.");
  expect(texts.join("\n")).not.toMatch(/Grant|replies/);
});

test("the sweep sees what it is for: a design's name, a field's label, an unknown button and a wrapped one", () => {
  const screen = (more: Partial<Surface>): Surface => ({ title: "Photo", sub: "", buttons: ["Choose a photo"], wrapped: [], texts: ["Photo", "Choose a photo"], ...more });
  expect(problems("x", screen({}))).toEqual([]);
  expect(problems("x", null)).toHaveLength(1);
  expect(problems("x", screen({ title: "Hero" }))).toHaveLength(1);
  expect(problems("x", screen({ buttons: ["Do a thing"] }))).toHaveLength(1);
  expect(problems("x", screen({ wrapped: ["Choose what shows"] }))).toHaveLength(1);
  expect(problems("x", screen({ buttons: ["Send to a person", "Send to a person"] }))).toHaveLength(1);
  expect(problems("x", screen({ title: QUICK, buttons: ["Send", "Send to a person"] }))).toHaveLength(1);
  expect(problems("x", screen({ title: QUICK, buttons: ["Send", "Send to a person"], texts: ["Goes to Grant at Huston Logic. He replies by email within two business days."] }))).toEqual([]);
  expect(problems("x", screen({ title: PEOPLE, buttons: [PEOPLE], texts: ["On your own site, this sends your request to Huston Logic."] }))).toEqual([]);
  expect(problems("x", screen({ title: PEOPLE, buttons: [PEOPLE] }))).toHaveLength(1);
  expect(problems("x", screen({ title: PEOPLE, buttons: [PEOPLE], texts: ["On your own site, this sends your request to Huston Logic.", "On your own site, this sends your request to Huston Logic."] }))).toHaveLength(1);
  for (const text of ["Hero", "Headline, in Hero", "Removed: Highlights", "After: Questions and answers", labelsOf(registry.find((def) => def.type === "photo-text")!.fields).find((label) => OURS.includes(label))!]) expect(problems("x", screen({ texts: [text] })), text).not.toEqual([]);
});

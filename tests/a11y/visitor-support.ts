import { readdirSync } from "node:fs";
import { expect, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { sampleBlocks, sampleEvents, sampleSite } from "../../src/content/sample-site";
import { assets, brandColors, JPEG, ownerSession, pageFiles, SITE, support, type OwnerRig, type RigOptions } from "./edit-sheet-support";

// "See it as visitors will" (docs/EDITING.md): what its specs share. The sample bakery stands in for a page of the owner's own, because it
// has one of every kind of thing; the rig has a file for it, and its draft holds one of every kind of change.

/** As long as the sample's own address: the page's data counts its letters. */
export const BAKERY = "/bakery-sample";
const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;
export const TODAY = (): string => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver" }).format(new Date());
export const dayFrom = (today: string, days: number): string => new Date(Date.parse(`${today}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** The bakery as the files of a site: its page, its people, posts and events, its details and its announcement. */
export function bakeryFiles(today: string, notice: unknown = sampleSite.notice): Record<string, string> {
  const items = [...Object.values(sampleSite.items).flat().filter((item) => item.kind !== "events"), ...sampleEvents(today)];
  return {
    // Only that a picture is there counts.
    ...Object.fromEntries(readdirSync("public/images/examples").map((name) => [`public/images/examples/${name}`, "a picture"])),
    ...Object.fromEntries(items.map((item) => [`src/content/collections/${item.kind}/${item.slug}.json`, json({ status: "live", ...item.data })])),
    "src/content/business.json": json({ ...sampleSite.business, listings: [], staffedLocation: false }),
    "src/content/notice.json": json(notice),
    "src/content/pages/bakery-sample.json": json({ path: BAKERY, title: "Example Bakery", description: "Fresh bread, pastries and birthday cakes, baked every morning on Example Street.", status: "live", blocks: sampleBlocks(today) }),
  };
}

export const OWNER = { email: "owner@example.test" };
interface Answer { isError?: boolean; text: string }
export interface Methods {
  editSave(owner: typeof OWNER, input: Record<string, unknown>): Promise<Answer>;
  layoutSave(owner: typeof OWNER, input: Record<string, unknown>): Promise<Answer>;
  itemSave(owner: typeof OWNER, input: Record<string, unknown>): Promise<Answer>;
  /** One of the owner's uploads, as a draft names it. */
  photo(): Promise<string>;
  saveClosure(owner: typeof OWNER, input: Record<string, unknown>): Promise<Answer>;
}
export function methods(rig: OwnerRig): Methods {
  const { editor, store } = rig.t as unknown as { editor: Methods; store: { add(bytes: Uint8Array, name: string): Promise<{ upload: { id: string } }> } };
  return { ...editor, photo: async () => `upload:${(await store.add(JPEG, "coffee.jpg")).upload.id}` };
}

/** Where a section stands in the page's file. */
export const at = (type: string): number => sampleSite.blocks.findIndex((block) => block.type === type);

/** One of every kind of change an owner can make on a page, each through the method a tap uses. */
export async function changeEverything(editor: Methods, today: string): Promise<void> {
  const ok = async (what: string, answer: Promise<Answer>): Promise<void> => {
    const { isError, text } = await answer;
    expect(isError, `${what}: ${text}`).toBeUndefined();
  };
  const set = (pointer: string, value: unknown, page: string = BAKERY): Promise<void> => ok(pointer, editor.editSave(OWNER, { page, pointer, value }));
  const layout = (action: string, more: Record<string, unknown>): Promise<void> => ok(`${action} ${JSON.stringify(more)}`, editor.layoutSave(OWNER, { page: BAKERY, action, ...more }));
  const block = (type: string, rest: string): string => `/blocks/${at(type)}/content${rest}`;
  // Words, a line taken away, a photo.
  await set(block("hero", "/title"), "Warm bread before eight");
  await set(block("hero", "/eyebrow"), "");
  await set(block("photo-text", "/image"), { src: await editor.photo(), alt: "Coffee for two on the counter" });
  // List items: a new one, one moved, one hidden, one taken out.
  await layout("add-item", { block: at("faq"), list: "/items", content: { question: "Do you deliver?", answer: "Yes, within Sample City." } });
  await layout("move-item", { block: at("faq"), list: "/items", index: 2, direction: "up" });
  await set(block("highlights", "/items/0/hidden"), true);
  await layout("remove-item", { block: at("price-list"), list: "/items", index: 1 });
  await layout("remove-item", { block: at("gallery"), list: "/photos", index: 0 });
  // Parts: a new one, one taken out, one hidden, one moved.
  await layout("add", { after: String(at("photo-text")), type: "steps" });
  await layout("remove", { block: String(at("before-after")) });
  await set(`/blocks/${at("video-list")}/hidden`, true);
  await layout("move", { block: String(at("hiring")), direction: "up" });
  // A button under a part's words, and one beside a part's own.
  await layout("add-item", { block: at("faq"), list: "/buttons", content: { action: { label: "Call the shop", href: "tel:+15550100143" } } });
  await layout("add-item", { block: at("closing-cta"), list: "/buttons", content: { action: { label: "See the hours", href: BAKERY } } });
  // The site's own items: a new one, one taken out.
  await ok("add-doc", editor.itemSave(OWNER, { action: "add-doc", kind: "team", values: { name: "Robin Rye", role: "Night baker", bio: "Robin mixes the dough while the town sleeps." } }));
  await ok("remove-doc", editor.itemSave(OWNER, { action: "remove-doc", item: "team/sam-sample" }));
  // Hours with a day off, an announcement, the business's name and a color of the brand.
  await ok("closure", editor.saveClosure(OWNER, { entry: { from: dayFrom(today, 9), to: dayFrom(today, 9), closed: true, label: "Baking day" }, announce: null }));
  await ok("notice", editor.editSave(OWNER, { page: "settings:notice", pointer: "/text", value: "The oven is new. Come and see it.", endsOn: dayFrom(today, 20) }));
  await set("/phone", "(555) 010-0199", "settings:business");
  if (!SITE.fixedBrand) await set("/colors/brand", brandColors("owner").other, "settings:brand");
}

/** The bakery as one of the site's pages, signed in, with `change` made before it opens. */
export async function openBakery(page: Page, context: BrowserContext, browserName: string, options: RigOptions & { change?: (editor: Methods, today: string) => Promise<void>; notice?: unknown; open?: boolean } = {}): Promise<OwnerRig> {
  const { change, notice, open, ...rigOptions } = options;
  const today = TODAY();
  const rig = await ownerSession(page, context, browserName, { ...pageFiles(), ...(await support()).blogFiles(), ...bakeryFiles(today, notice) }, { assets, ...rigOptions });
  await page.route(`**${BAKERY}`, async (route) => {
    const response = await route.fetch({ url: route.request().url().replace(BAKERY, sampleSite.path) });
    let html = (await response.text()).replaceAll(sampleSite.path, BAKERY);
    // A page built with no announcement, for one that is new.
    if (notice !== undefined) html = html.replace(/<section aria-label="Notice"[\s\S]*?<\/section>/, "");
    await route.fulfill({ response, body: html });
  });
  if (change) await change(methods(rig), today);
  if (open !== false) {
    await page.goto(BAKERY);
    await expect(bar(page).getByText(change ? /^\d+ changes?$/ : "No changes yet")).toBeVisible();
  }
  return rig;
}

export const bar = (page: Page): Locator => page.getByRole("region", { name: /^Edit mode/ });
/** The one thing of the editor's that stays. */
export const view = (page: Page): Locator => page.getByRole("region", { name: "As visitors will see it" });
export const back = (page: Page): Locator => view(page).getByRole("button", { name: "Back to editing", exact: true });

/**
 * Everything of the editor's that a visitor would not have, on the page or in the keyboard's way: every box of the editor's own, every
 * outline and every word drawn from a style, every stop for the keyboard on a thing that is no control, every name about changing it.
 * It asks what there is and never which mark made it, so a mark added later is found.
 */
export const editorSeen = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const found: string[] = [];
    const name = (n: Element): string => `${n.tagName.toLowerCase()}${n.id ? `#${n.id}` : ""}${[...n.attributes].filter((a) => a.name.startsWith("data-hl-")).map((a) => `[${a.name}="${a.value}"]`).join("")}`;
    const mine = document.getElementById("hl-visit-host");
    const shows = (n: Element): boolean => n.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && n.getClientRects().length > 0;
    for (const n of document.querySelectorAll("body, body *")) {
      if (n === mine) continue;
      if (n.shadowRoot && n.tagName !== "NEXT-ROUTE-ANNOUNCER") {
        if ([...n.shadowRoot.querySelectorAll("*")].some(shows)) found.push(`a box of the editor's: ${name(n)}`);
        continue;
      }
      if (n.hasAttribute("contenteditable")) found.push(`words that can be typed in: ${name(n)}`);
      if (!shows(n)) continue;
      const style = getComputedStyle(n);
      if (n !== document.activeElement && style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0) found.push(`an outline: ${name(n)}`);
      for (const part of ["::before", "::after"]) {
        const words = getComputedStyle(n, part).content;
        if (/^".*[a-z]{2}/i.test(words)) found.push(`words from a style: ${name(n)}${part} ${words}`);
      }
      if (/not published|taken out|tap to |press enter|to change/i.test(`${n.getAttribute("aria-label") ?? ""} ${n.getAttribute("title") ?? ""}`)) found.push(`a name of the editor's: ${name(n)} ${n.getAttribute("aria-label")}`);
      if (n.getAttribute("aria-describedby")?.includes("hl-edit")) found.push(`a hint of the editor's: ${name(n)}`);
      const control = n.matches("a[href], button, input, select, textarea, summary, iframe, video, audio, [data-visitor-stop]");
      if (!control && (n.getAttribute("tabindex") === "0" || n.getAttribute("role") === "button")) found.push(`a stop for the keyboard: ${name(n)}`);
      if (n.matches("a[href], button, summary") && style.cursor === "text") found.push(`a cursor of the editor's: ${name(n)}`);
    }
    if (/not published|Taken out|Nothing here now/i.test(document.body.innerText)) found.push("words of the editor's in the page");
    return [...new Set(found)];
  });

/** The page's own part of the document, to tell whether it came back exactly as it was. The order an element's attributes were set in is no part of it. */
export const pageHtml = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const write = (n: Node): string[] => {
      if (!(n instanceof Element)) return n.nodeType === 3 ? [n.nodeValue ?? ""] : [];
      if (["hl-edit-host", "hl-visit-host"].includes(n.id) || n.tagName === "SCRIPT" || n.tagName === "NEXT-ROUTE-ANNOUNCER") return [];
      const attrs = [...n.attributes].filter((a) => !(a.name === "style" && a.value === "")).map((a) => `${a.name}="${a.value}"`).sort();
      return [`<${n.tagName.toLowerCase()} ${attrs.join(" ")}>`, ...[...n.childNodes].flatMap(write)];
    };
    return write(document.body);
  });

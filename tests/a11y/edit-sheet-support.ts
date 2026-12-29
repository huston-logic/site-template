import { existsSync, readFileSync, readdirSync } from "node:fs";
import { partHeading } from "../../src/edit-mode/owner-words";
import { deflateSync } from "node:zlib";
import { siteConfig } from "../../site.config";
import { registry } from "../../src/blocks/definitions";
import { exampleFor as heldExample, looksOf, type AnyBlockDefinition } from "../../src/blocks/schema";
import { CONTACT_PATH } from "../../src/blocks/schema";
import { showcase } from "../../src/content/showcase";
import { ownerWord } from "../../src/edit-mode/owner-words";
import { tryItLists, tryItPage } from "../../src/edit-mode/try-it-pages";
import { addJobPages, ownPages, type PageFile } from "./page-picks";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type FileChooser, type Locator, type Page, type Request as PwRequest, type TestInfo } from "@playwright/test";

/**
 * True once React has hydrated every block on the page. A spec that rebuilds the showcase in the browser (replaceChildren) must
 * wait for this: surgery before hydration makes React re-render the root on the mismatch and put the removed blocks back.
 */
export const blocksHydrated = (): boolean => {
  const blocks = [...document.querySelectorAll("[data-hl-b]")];
  return blocks.length > 0 && blocks.every((el) => Object.keys(el).some((key) => key.startsWith("__reactFiber")));
};


// Shared by the Edit mode browser specs (docs/superpowers/specs/2026-12-11-edit-mode-build-5-design.md): the owner rig's routing,
// the axe check, and the few moves every spec makes through the sheet (tap or press Enter on a thing, then a row of the sheet).
export const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];
export const BASE = "http://localhost:4822";
export const RIG_SITE = "https://example.test";
export const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
// A real 1 by 1 PNG, so a browser can decode it (try-it reads a photo in the browser and checks that it decodes).
export const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

// The Worker's fakes are loaded by a variable path, so the site's type check (which leaves worker/ to its own tsconfig) does not read them.
export interface OwnerRig {
  t: { now: { value: Date }; github: { merge(change: number): void; pulls: readonly { mergeCommitSha: string | null }[]; issues: readonly { body: string }[] }; assets: { commit: string | null; fetch(request: Request | globalThis.Request): Promise<Response> } };
  handle(request: Request | globalThis.Request): Promise<Response>;
}
export interface RigOptions {
  ai?: { monthlyCredits?: number; dailyCredits?: number; bigAsks?: { perMonth: number; selfServe?: boolean } };
  site?: { fixedBrand?: boolean; fixedMenu?: boolean; catalog?: boolean; reviews?: boolean; tryIt?: boolean };
  /** A scripted mock big build runner (worker/editor/edit-mode/ask/big-build.ts). */
  bigRunner?: unknown;
  assets?: { fetch(request: Request | globalThis.Request): Promise<Response> };
  /** Turns the site's questions on, for this country's holidays (US when it names none). */
  nudges?: { country?: string };
  /** The Worker's clock (ISO); it stands still. */
  now?: string;
  /** The site's sections, when they are not the registry's own (`holding`). */
  registry?: readonly AnyBlockDefinition[];
}
interface Rigs {
  makeOwnerRig(pages: Record<string, string>, options?: RigOptions): Promise<OwnerRig>;
  accessToken(): Promise<string>;
}
const RIG_PATH = "../../worker/editor/edit-mode-rig";
const SUPPORT_PATH = "../../worker/editor/test-support";
export const rigs = (): Promise<Rigs> => import(RIG_PATH) as Promise<Rigs>;
export const support = (): Promise<{ blogFiles(): Record<string, string> }> => import(SUPPORT_PATH) as Promise<{ blogFiles(): Record<string, string> }>;

export const pageFiles = (): Record<string, string> =>
  Object.fromEntries(
    readdirSync("src/content/pages")
      .filter((name) => name.endsWith(".json") && name !== "blog.json")
      .map((name) => [`src/content/pages/${name}`, readFileSync(`src/content/pages/${name}`, "utf8")]),
  );

/** The Worker's ASSETS binding for the one file the section route reads. */
export const assets = {
  fetch: async (request: Request | globalThis.Request): Promise<Response> =>
    new URL(request.url).pathname === "/_sections/pieces.json" ? new Response(readFileSync("out/_sections/pieces.json"), { headers: { "content-type": "application/json" } }) : new Response("not found", { status: 404 }),
};

/**
 * WebKit applies the site's `upgrade-insecure-requests` and HSTS headers to http://localhost (Chromium exempts localhost), so the
 * editor script would load over https and fail. The test server is plain http; production is https, where both are right. So in
 * WebKit only, the headers are taken off here. Call it BEFORE routeOwner: the last route registered wins, so /owner/** still goes
 * to the rig.
 */
export async function webkitHeaders(page: Page, browserName: string): Promise<void> {
  if (browserName !== "webkit") return;
  await page.route("**/*", async (route) => {
    const response = await route.fetch();
    const headers = { ...response.headers() };
    delete headers["strict-transport-security"];
    if (headers["content-security-policy"]) headers["content-security-policy"] = headers["content-security-policy"].replace(/upgrade-insecure-requests;?\s*/g, "");
    await route.fulfill({ response, headers });
  });
}

interface ChosenFile {
  name: string;
  mimeType: string;
  buffer: Buffer;
}
const chosen = new WeakMap<Page, ChosenFile>();

/**
 * Hands a file to the file chooser and remembers it. WebKit hands a route the upload's multipart text without the file's bytes, so the
 * upload to the rig is rebuilt from the remembered file in every browser (the rig then sees the same upload everywhere).
 */
export async function chooseFile(page: Page, chooser: FileChooser, file: ChosenFile): Promise<void> {
  chosen.set(page, file);
  await chooser.setFiles(file);
}

export async function routeOwner(page: Page, rig: OwnerRig): Promise<void> {
  const { accessToken } = await rigs();
  await page.route("**/owner/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const headers: Record<string, string> = { ...req.headers() };
    const sentOrigin = req.headers()["origin"];
    const sentSite = req.headers()["sec-fetch-site"];
    for (const name of ["host", "content-length", "origin", "referer", "sec-fetch-site"]) delete headers[name];
    headers["cf-access-jwt-assertion"] = await accessToken();
    const method = req.method();
    if (method !== "GET" && method !== "HEAD") {
      // The test server's own origin, or none, stands for the rig's site; `null` and any foreign origin go through unchanged.
      // Playwright may not show a route the browser's Sec-Fetch-Site, so it is filled in when missing (owner-page.spec.ts
      // checks the real one with a real server).
      headers.origin = sentOrigin === undefined || sentOrigin === url.origin ? RIG_SITE : sentOrigin;
      headers["sec-fetch-site"] = sentSite ?? "same-origin";
    }
    let body = method === "GET" || method === "HEAD" ? undefined : (req.postDataBuffer() ?? undefined);
    const file = chosen.get(page);
    const boundary = /boundary=(.+)$/.exec(headers["content-type"] ?? "")?.[1];
    if (file && boundary && method === "POST" && url.pathname === "/owner/uploads") {
      const head = `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${file.name}"\r\nContent-Type: ${file.mimeType}\r\n\r\n`;
      body = Buffer.concat([Buffer.from(head), file.buffer, Buffer.from(`\r\n--${boundary}--\r\n`)]);
    }
    const response = await rig.handle(new globalThis.Request(`${RIG_SITE}${url.pathname}${url.search}`, { method, headers, ...(body ? { body: new Uint8Array(body) } : {}) }));
    const out: Record<string, string> = {};
    response.headers.forEach((value, name) => {
      if (name !== "set-cookie" && name !== "content-length") out[name] = value;
    });
    await route.fulfill({ status: response.status, headers: out, body: Buffer.from(await response.arrayBuffer()) });
  });
}

/** An owner rig that behaves as this site's editor: its own fixedBrand and fixedMenu settings. */
export const makeRig = async (pages: Record<string, string>, options: RigOptions = {}): Promise<OwnerRig> => (await rigs()).makeOwnerRig(pages, { site: SITE, ...options });

/** A signed-in owner with a rig, on a page that is routed to it. */
export async function ownerSession(page: Page, context: BrowserContext, browserName: string, pages: Record<string, string> = pageFiles(), options: RigOptions = {}): Promise<OwnerRig> {
  const rig = await makeRig(pages, options);
  await context.addCookies([{ name: "hl_edit", value: "1", url: test.info().project.use.baseURL ?? BASE }]);
  await webkitHeaders(page, browserName);
  await routeOwner(page, rig);
  return rig;
}

/**
 * The page scrolls under the editor's bar, and is inert behind an open sheet, but axe measures a control there that the edge of either cuts in two, or that has
 * scrolled under a control of the site's own top bar, as a small target. The page is scrolled until there is none; how far it went, to put it back.
 */
async function clearEdge(page: Page): Promise<number> {
  return page.evaluate(() => {
    const open = [...(document.getElementById("hl-edit-host")?.shadowRoot?.querySelectorAll("dialog[open]") ?? [])].pop()?.getBoundingClientRect();
    // With nothing open it is the bar's edge, which the page scrolls under.
    const edge = open ? (open.width < window.innerWidth ? 0 : open.top) : (document.getElementById("hl-edit-host")?.shadowRoot?.querySelector(".bar")?.getBoundingClientRect().top ?? 0);
    if (edge < 1) return 0;
    // The editor's own buttons on the page (an item's three dots, Add) stand in hosts of their own.
    const controls = [document, ...[...document.querySelectorAll("[data-hl-strip]")].map((n) => n.shadowRoot!)].flatMap((root) => [...(root?.querySelectorAll("a, button, input, select, textarea, [role=button]") ?? [])]);
    // The links of a closed menu have a box and are not there to press.
    const boxes = (all: Element[]): DOMRect[] => all.filter((n) => n.checkVisibility({ visibilityProperty: true, opacityProperty: true })).map((n) => n.getBoundingClientRect()).filter((r) => r.height > 0 && r.height < 200);
    const held = boxes(controls.filter((n) => n.closest("header")));
    const spans = boxes(controls.filter((n) => !n.closest("header")));
    const cut = (by: number): boolean => spans.some((r) => (r.top - by < edge + 1 && r.bottom - by > edge - 1) || held.some((h) => h.top >= 0 && r.top - by < h.bottom + 13 && r.bottom - by > h.top - 13));
    for (let by = 0; by < 400; by += 4) for (const way of [by, -by]) {
      if (cut(way)) continue;
      const from = window.scrollY;
      window.scrollBy({ top: way, behavior: "instant" });
      if (Math.abs(window.scrollY - from - way) < 1) return way;
      window.scrollTo({ top: from, behavior: "instant" });
    }
    return 0;
  });
}
export async function axeClean(page: Page): Promise<void> {
  const by = await clearEdge(page);
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  if (by !== 0) await page.evaluate((top) => window.scrollBy({ top: -top, behavior: "instant" }), by);
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

/** A phone project (or WebKit) uses touch; the desktop project uses the mouse and keyboard. */
export const isTouch = (testInfo: TestInfo): boolean => testInfo.project.name !== "desktop";

/** A tap on a touch screen, a click with the mouse. */
export async function press(target: Locator, touch: boolean): Promise<void> {
  if (touch) await target.tap();
  else await target.click();
}

/** The way the project opens a control: by tap on a touch screen, by keyboard (focus, then Enter) on desktop. */
export async function activate(page: Page, target: Locator, touch: boolean): Promise<void> {
  if (touch) await target.tap();
  else {
    await target.focus();
    await page.keyboard.press("Enter");
  }
}

/** The sheet (and every view in it) is one dialog whose name follows its view. */
/** The outline of the thing with the keyboard, in a sheet, shows whole: the part of the sheet that scrolls cuts none of its four sides. */
export async function ringWhole(target: Locator): Promise<void> {
  await expect(target).toBeFocused();
  const cut = (): Promise<string> => target.evaluate((node) => {
    const style = getComputedStyle(node);
    const out = style.outlineStyle === "none" ? 0 : parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
    const [ring, room] = [node.getBoundingClientRect(), node.closest(".sbody")!.getBoundingClientRect()];
    const sides = { outline: out > 0, top: ring.top - out >= room.top, left: ring.left - out >= room.left, right: ring.right + out <= room.right, bottom: ring.bottom + out <= room.bottom };
    return Object.entries(sides).filter(([, whole]) => !whole).map(([side]) => side).join(", ");
  });
  await expect.poll(cut, { message: "the sides of the outline that are cut off" }).toBe("");
}

/** The least of an answer the sheet shows at once, on the smallest phone: about five lines. An answer shorter than that is shown whole. */
const ANSWER_ROOM = 120;
/**
 * An answer to an ask has real room (build 13): the part of the sheet that scrolls shows five lines or all of it, `target` (its
 * heading, or its first words) is whole inside that part, and nothing above it was pushed off: the title still stands at the sheet's top.
 */
export async function answerRoom(view: Locator, target: Locator): Promise<void> {
  await expect(target).toBeVisible();
  const wrong = (): Promise<string> => target.evaluate((node, least) => {
    const body = node.closest(".sbody")!;
    const dialog = node.closest("dialog")!;
    const [box, room, top, title] = [node, body, dialog, dialog.querySelector("h2")!].map((each) => each.getBoundingClientRect()) as [DOMRect, DOMRect, DOMRect, DOMRect];
    const said: string[] = [];
    if (body.clientHeight < Math.min(least, body.scrollHeight)) said.push(`${body.clientHeight} px for an answer of ${body.scrollHeight} px`);
    if (room.bottom > top.bottom + 1 || room.bottom > innerHeight + 1) said.push("the answer runs past the end of the sheet");
    if (box.top < room.top || box.bottom > room.bottom) said.push("its first words are cut");
    if (dialog.scrollTop !== 0 || title.top < top.top) said.push("the title is pushed off the sheet");
    return said.join("; ");
  }, ANSWER_ROOM);
  await expect.poll(wrong, { message: "what is wrong with the room the answer has" }).toBe("");
  await expect(view.page().getByRole("dialog").getByRole("button", { name: "Close", exact: true })).toBeInViewport({ ratio: 1 });
}

export const sheet = (page: Page, name?: string | RegExp): Locator => (name === undefined ? page.getByRole("dialog") : page.getByRole("dialog", { name }));
/**
 * What this site's settings and its own page files make of the things the specs tap. The specs never hard-code the template's
 * words, blocks or fields: they read the site's Home page file for its first section and that section's definition for the
 * words the owner taps first (the headline), so a port to a site with other sections passes with no edit.
 */
export const SITE = { fixedBrand: siteConfig.fixedBrand === true, fixedMenu: siteConfig.fixedMenu === true };

export interface TappableText {
  /** The block type that holds it (the `data-block` of its section). */
  block: string;
  /** The field's pointer inside the block, such as "/title". */
  pointer: string;
  /** The plain word the editor shows for it (src/edit-mode/owner-words.ts), never the block definition's own label. */
  label: string;
  /** Finds it on the page that has the block (the first one). */
  selector: string;
  /** The most letters it holds. */
  max?: number;
}

type TextField = { label: string; required?: boolean; max?: number; word?: string };
const textFieldsOf = (block: string): [string, TextField][] => {
  const def = registry.find((d) => d.type === block);
  if (!def) throw new Error(`The block "${block}" is not in this site's registry (src/blocks/definitions.ts).`);
  return Object.entries(def.fields).flatMap(([name, field]) => (field.kind === "text" ? [[name, field as TextField] as [string, TextField]] : []));
};

const tappable = (block: string, pointer: string, field: TextField): TappableText => ({ block, pointer, label: ownerWord({ kind: "text", pointer, ...field }), selector: `[data-block="${block}"] [data-hl-f="${pointer}"]`, max: field.max });

/** The first text field of `block` that is required (a headline), or optional when `optional` (an introduction). */
export function firstTextOf(block: string, optional = false): TappableText {
  const found = textFieldsOf(block).find(([, field]) => (field.required === false) === optional);
  if (!found) throw new Error(`The block "${block}" has no ${optional ? "optional" : "required"} text field for the specs to tap.`);
  return tappable(block, `/${found[0]}`, found[1]);
}

const homeFile: { blocks?: { type?: unknown; hidden?: boolean; content?: Record<string, unknown> }[] } = JSON.parse(readFileSync("src/content/pages/home.json", "utf8"));
const homeFirst = homeFile.blocks?.[0]?.type;
if (typeof homeFirst !== "string") throw new Error("src/content/pages/home.json has no first block.");
/** The words the owner taps first: the first required text field of the Home page's first section (the template's hero headline). */
export const HEADLINE: TappableText = firstTextOf(homeFirst);
export const HEADLINE_LABEL = HEADLINE.label;
/** The headline's words exactly as the Home page file holds them (a template's placeholder keeps its brackets). */
export const HEADLINE_RAW: string = String(homeFile.blocks?.[0]?.content?.[HEADLINE.pointer.slice(1)] ?? "");
/** The headline's words in the Home page file, without placeholder brackets. */
export const HEADLINE_WORDS: string = String(homeFile.blocks?.[0]?.content?.[HEADLINE.pointer.slice(1)] ?? "").replace(/\[\[|\]\]/g, "");
/** Home's page file with its headline set to `words`: the Worker's copy of the page when a spec needs real words where the template has a [[placeholder]]. */
export function withHeadline(files: Record<string, string>, words: string): Record<string, string> {
  const home = JSON.parse(files["src/content/pages/home.json"]!) as { blocks: { content: Record<string, unknown> }[] };
  home.blocks[0]!.content[HEADLINE.pointer.slice(1)] = words;
  return { ...files, "src/content/pages/home.json": `${JSON.stringify(home, null, 2)}\n` };
}
/**
 * Whether the Home page's first section has the parts the tap-what-I-meant specs build their cards from: a headline at /title, an
 * introduction at /intro and a button at /action (the template's hero). A site whose first section has other fields is tested for the
 * plain behaviour instead (build10-tap-cases.ts).
 */
export const CARD_PARTS: boolean = (() => {
  const def = registry.find((d) => d.type === homeFirst);
  return !!def && def.fields.title?.kind === "text" && def.fields.intro?.kind === "text" && def.fields.action?.kind === "action";
})();
/** The section type's title, as the ask view names it ("This headline, in Hero"). */
export const HEADLINE_BLOCK_TITLE: string = registry.find((d) => d.type === homeFirst)?.title ?? homeFirst;
/** An optional line the Home page actually shows (the template's hero introduction): the first optional text field that has words in home.json; null when Home has none. */
export const OPTIONAL_LINE: TappableText | null = (() => {
  for (const block of homeFile.blocks ?? []) {
    if (typeof block.type !== "string" || block.hidden === true) continue;
    const field = textFieldsOf(block.type).find(([name, f]) => f.required === false && typeof block.content?.[name] === "string" && block.content[name] !== "");
    if (field) return tappable(block.type, `/${field[0]}`, field[1]);
  }
  return null;
})();

/** The next thing on Home with words of its own: the first later section's first required text field (the template's highlights heading). One that is hidden is passed over, and one a link leads to is the last choice: the specs take it out, which the editor refuses while a link needs it. */
const homeBlocks = (homeFile.blocks ?? []) as { type: string; variant?: string; anchor?: string; hidden?: boolean; content?: unknown }[];
const pagesText = readdirSync("src/content/pages").filter((name) => name.endsWith(".json")).map((name) => readFileSync(`src/content/pages/${name}`, "utf8")).join("\n");
const seconds = homeBlocks.slice(1).filter((b) => b.hidden !== true && textFieldsOf(b.type).some(([, f]) => f.required !== false));
const linkedTo = (b: { anchor?: string }): boolean => b.anchor !== undefined && pagesText.includes(`"/#${b.anchor}"`);
const secondBlock = seconds.find((b) => !linkedTo(b)) ?? seconds[0];
if (!secondBlock) throw new Error("src/content/pages/home.json needs a second section with a required text field for the specs to tap.");
export const SECOND_TEXT: TappableText = firstTextOf(secondBlock.type);
export const SECOND_LABEL = SECOND_TEXT.label;
/** How Undo and Your changes name it: the headline is the one at the top of a page, the heading of a part below it is a section heading. */
export const SECOND_SAID = SECOND_LABEL === "Headline" ? "Section heading" : SECOND_LABEL;
/** A link leads to it, so the signed-in editor refuses to take it out: there is then no part to take out in the specs that do. */
export const SECOND_LINKED: boolean = linkedTo(secondBlock);
/** The type of the last section Home shows (the template's closing call to action). */
export const HOME_LAST: string = String(homeBlocks.filter((b) => b.hidden !== true).at(-1)?.type);
/** The words of the section just above that one: the last that can still be moved up, or not at all. */
export const ABOVE_LAST: TappableText = firstTextOf(String(homeBlocks.filter((b) => b.hidden !== true).at(-2)?.type));
/** Where that section sits on Home (0 is the top one), and its title as the sheet names it. */
export const SECOND_INDEX = homeBlocks.indexOf(secondBlock);
/** How the editor names a Home section: its own heading in quotes, cut at 40 letters. */
const partName = (content: unknown): string => { const words = partHeading(content); return words === "" ? "this part of the page" : `\u201c${words}\u201d`; };
export const SECOND_PART: string = partName(secondBlock.content);
export const SECOND_TITLE: string = registry.find((d) => d.type === secondBlock.type)?.title ?? secondBlock.type;
/** A section the specs add to Home: the first of these library sections that the picker still offers there (not on Home already, or allowed more than once). */
const homeTypes = homeBlocks.map((b) => b.type);
const addType = ["faq", "prose", "highlights", "steps"].find((type) => {
  const def = registry.find((d) => d.type === type);
  return !!def && (!homeTypes.includes(type) || def.placement.maxPerPage > 1);
});
if (!addType) throw new Error("Every library section the specs add is already on Home at its limit.");
export const ADD = { type: addType, title: registry.find((d) => d.type === addType)!.title, part: partName(registry.find((d) => d.type === addType)!.example) };
/** Words for a RegExp, taken as they are. */
export const asText = (words: string): string => words.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

/** How the sheet names a design of a section: as a person sees it (the Design screen's own rule). */
const designName = (type: string | undefined, name: string): string => {
  const looks = looksOf(registry.find((d) => d.type === type)?.variants.find((v) => v.name === name) ?? { name });
  return looks.charAt(0).toUpperCase() + looks.slice(1);
};
/** A Home section (after the first) that lists two or more designs and has words to tap; null when this site's Home has none. */
const variedBlock = homeBlocks.slice(1).find((b) => b.hidden !== true && (registry.find((d) => d.type === b.type)?.variants.length ?? 0) >= 2 && textFieldsOf(b.type).some(([, f]) => f.required !== false));
export const DESIGNED: { text: TappableText; now: string; others: string[] } | null = variedBlock
  ? (() => {
      const names = (registry.find((d) => d.type === variedBlock.type)?.variants ?? []).map((v) => v.name);
      const now = variedBlock.variant ?? names[0];
      return { text: firstTextOf(variedBlock.type), now: designName(variedBlock.type, now), others: names.filter((n) => n !== now).map((n) => designName(variedBlock.type, n)) };
    })()
  : null;

/** Another live page of this site: the first page file that is not Home or the blog (the editor's rig leaves the blog out) and has a section with words. `name` is what the editor calls it (its menu name, else its title). */
const liveFiles = ownPages(readdirSync("src/content/pages").filter((file) => file.endsWith(".json")).map((file) => ({ ...(JSON.parse(readFileSync(`src/content/pages/${file}`, "utf8")) as PageFile), file })));
const otherFile = liveFiles.find((file) => file.path !== "/" && file.path !== "/blog" && typeof file.blocks?.[0]?.type === "string" && textFieldsOf(file.blocks[0].type as string).some(([, f]) => f.required !== false));
if (!otherFile) throw new Error("The specs need a second live page with a section that has words, besides Home.");
export const OTHER_PAGE = { file: `src/content/pages/${otherFile.file}`, path: otherFile.path as string, name: otherFile.menu?.label ?? otherFile.title ?? (otherFile.path as string), text: firstTextOf(otherFile.blocks?.[0]?.type as string) };
/** Whether any of this site's pages holds a picture under /images/ (the template's pages hold none), so "Change a photo" is among its jobs. */
export const HAS_PHOTOS: boolean = /"(?:src|image)":\s*"\/images\//.test(pagesText);

/**
 * A job that adds to a list on a page: a question where a live page has a list of questions (the template's /services), else a
 * service. `page` matches the address of the page with that list; `from` is a live page without it, to start on.
 */
export const ADD_JOB: { id: string; page: RegExp; from: string; button: RegExp } = (() => {
  const { need, on, from } = addJobPages(liveFiles, (type, wanted) => type === wanted || registry.find((d) => d.type === type)?.serves?.includes(wanted) === true);
  const at = on === "/" ? "/" : `${asText(on)}/?`;
  return { id: need === "faq" ? "question-answer" : "services", page: new RegExp(`^https?://[^/]+${at}(?:[?#].*)?$`), from, button: need === "faq" ? /^Add a question/ : /^Add a service/ };
})();
/** The address pattern of OTHER_PAGE, as a RegExp that allows a trailing slash. */
export const otherPageUrl = (suffix = ""): RegExp => new RegExp(`${OTHER_PAGE.path.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}/?${suffix}$`);

/** A live page other than Home that both the header's menu and the footer's link to; null on a site with none, or whose menu is code. */
const menuFile = SITE.fixedMenu ? undefined : liveFiles.find((file) => file.path !== "/" && ["header", "footer"].every((place) => file.menu?.places?.includes(place)));
export const MENU_PAGE: { path: string; label: string } | null = menuFile ? { path: menuFile.path as string, label: String(menuFile.menu?.label) } : null;

/** This site's blog: whether the build has the template's example post page. A site whose blog is off (its page file is archived) has none, and says so. */
export const BLOG_BUILT = existsSync("out/blog/example.html");

/**
 * The brand colors as the Style screen offers them: the live one, and another to change to. The demo ("site") reads this site's
 * brand.json, whose colors are its owner's to change; the signed-in owner's editor in these specs ("owner") reads the test rig's
 * (worker/editor/fixtures). A fixed-brand site has none and never reaches a color pick: it shows the refusal instead.
 */
export function brandColors(from: "site" | "owner" = "site"): { current: string; other: string; currentName: RegExp; otherName: RegExp; otherApproved: boolean } {
  const file = `${from === "owner" ? "worker/editor/fixtures/" : ""}src/content/brand.json`;
  const brand = JSON.parse(readFileSync(file, "utf8")) as { colors: { green: string }; approved?: { brand?: string[] } };
  const current = brand.colors.green.toLowerCase();
  const approvedOther = (brand.approved?.brand ?? []).map((c) => c.toLowerCase()).find((c) => c !== current);
  // With nothing else approved, the Style screen still offers its other swatches; slate reads well on every site, and picking it warns.
  const other = approvedOther ?? "#334155";
  if (other === current) throw new Error("The Style screen offers no other brand color for the specs to pick.");
  const named = (hex: string, end: string): RegExp => new RegExp(`^Brand color: .*\\(${hex}\\)${end}$`);
  return { current, other, currentName: named(current, "(, approved)?"), otherName: named(other, approvedOther ? ", approved" : ""), otherApproved: approvedOther !== undefined };
}

/** A headings font to change to in the demo: never the one the site has now, which its owner may change. */
export const OTHER_FONT: string = (JSON.parse(readFileSync("src/content/brand.json", "utf8")) as { fonts: { display: string } }).fonts.display === "manrope" ? "Sora" : "Manrope";

/** The business name the built pages show, as a pattern: its owner may change it, so no spec writes it out. */
export const SITE_NAME: string = asText((JSON.parse(readFileSync("src/content/business.json", "utf8")) as { name: string }).name);

/** The first section of a page the editor makes (a block placed "first" in the registry) and its headline. */
const newPageFirst = registry.find((d) => d.placement.position === "first");
export const NEW_PAGE_HEADLINE: TappableText = firstTextOf(newPageFirst ? newPageFirst.type : homeFirst);

/** The Home page's first section is the first thing on the page: the headline the specs tap, wherever the site puts it. */
export const headline = (page: Page): Locator => page.locator(HEADLINE.selector).first();
/** The headline of a page the specs make, or of the sample page: their top section is the library's hero, whatever this site's Home opens with. */
export const demoHeadline = (page: Page): Locator => page.locator(firstTextOf("hero").selector).first();

/**
 * The demo's "Make this headline shorter" sample: a placeholder headline gets the prepared words; real words are cut at a word to
 * their first clause or first words (the demo's own rule), which is never a different wording.
 */
export async function expectShortened(hero: Locator, original: string): Promise<void> {
  if (original.includes("[[")) {
    await expect(hero).toHaveText("Short and clear");
    return;
  }
  await expect(hero).not.toHaveText(original);
  const shorter = (await hero.innerText()).trim();
  expect(shorter.length).toBeLessThan(original.length);
  expect(original.startsWith(shorter.replace(/[.,;:]$/, ""))).toBe(true);
}

/** What the Style screen of a fixed-brand site says, and shows nothing else: the refusal. Returns true when this site's brand is fixed (the caller ends its test there). */
export async function brandFixedRefusal(style: Locator): Promise<boolean> {
  if (!SITE.fixedBrand) return false;
  await expect(style.getByText("Your brand is set by Huston Logic.")).toBeVisible();
  await expect(style.getByRole("button", { name: /^(Logo:|Headings:|Body:|Accent:)/ })).toHaveCount(0);
  await expect(style.getByRole("group", { name: /Brand color|Accent color|Fonts|Your style now/ })).toHaveCount(0);
  return true;
}

/** The words being typed: the box of the top card on a touch screen, the words themselves with a mouse. */
export async function typingBox(page: Page, touch: boolean): Promise<Locator> {
  if (touch) {
    const card = page.getByRole("dialog").filter({ has: page.locator("[contenteditable]") });
    await expect(card).toBeVisible();
    const box = card.locator("[contenteditable]");
    await expect(box).toBeFocused();
    return box;
  }
  const field = page.locator("[contenteditable]");
  await expect(field).toBeFocused();
  return field;
}

/** Taps (or presses Enter on) a thing that has a screen of its own (a photo, a section, a link, something fixed) and waits for that screen. */
export async function openThing(page: Page, thing: Locator, touch: boolean, name?: string | RegExp): Promise<Locator> {
  await thing.scrollIntoViewIfNeeded();
  await activate(page, thing, touch);
  const dlg = sheet(page, name);
  await expect(dlg).toBeVisible();
  // The screen puts focus on its first button a moment after it is up; a move made before that would be undone by it.
  await expect(dlg.locator(":focus:not(.sclose)")).toHaveCount(1);
  return dlg;
}

/** The tiles, from a tap on `thing` and its quiet button More: under the words being typed, or at the end of the thing's own screen. `name` is the thing's own word, checked on the way. */
export async function openMore(page: Page, thing: Locator, touch: boolean, name?: string): Promise<Locator> {
  await tapThing(page, thing, touch, name);
  const quiet = page.getByRole("button", { name: "More", exact: true }).and(page.locator('[data-act="more"]'));
  await expect(quiet).toBeVisible();
  await activate(page, quiet, touch);
  const dlg = sheet(page, "More");
  await expect(dlg).toBeVisible();
  await expect(dlg.locator(":focus:not(.sclose)")).toHaveCount(1);
  return dlg;
}
export async function tapThing(page: Page, thing: Locator, touch: boolean, name?: string): Promise<void> {
  await thing.scrollIntoViewIfNeeded();
  await activate(page, thing, touch);
  // What was tapped, by its word: the card's or the sheet's name, or the name of the words typed in place.
  if (name !== undefined) await expect(page.getByRole("dialog", { name, exact: true }).or(page.locator(`[contenteditable][aria-label="${name}"]`)).first()).toBeVisible();
  await expect(page.locator(":focus:not(#hl-edit-host)")).toHaveCount(1);
}

/* ---------- the ask box and its conversation (build 13) ---------- */

/** The editor's own part of the page: its bar, its sheets and its card. */
export const editorHost = (page: Page): Locator => page.locator("#hl-edit-host");
/** The one ask box, wherever it stands now: the bar, the foot of a sheet, or the words card. */
export const askBox = (page: Page): Locator => page.locator("#hl-line-box");
/** The conversation, while it is open. */
export const chat = (page: Page): Locator => sheet(page, "Ask");
/** Where the answer to plain words stands: the line over the bar when nothing is open, else the newest message of the conversation. */
export const answered = (page: Page): Locator => editorHost(page).locator('.chatline, [data-turn]').filter({ visible: true }).last();
/** What a screen's own part offers, without the box under it. */
export const actions = (dlg: Locator): Locator => dlg.locator(".sbody [data-act]").filter({ visible: true });
/** The tallest a phone's sheet may be: half the screen (the share), and the box's own 60 px under it. */
export const halfSheet = (height: number, share = 0.52): number => height * share + 60 + 1;
/** The newest message with its answer. */
export const newestTurn = (page: Page): Locator => chat(page).locator("[data-turn]").last();
/** Types `words` in the ask box and sends them: the Send button on a touch screen, Enter with a keyboard. */
export async function say(page: Page, words: string, touch: boolean): Promise<void> {
  await askBox(page).fill(words);
  if (touch) await editorHost(page).getByRole("button", { name: "Send", exact: true }).tap();
  else await askBox(page).press("Enter");
}
/** Taps `thing` and asks about it: the box is aimed at what was tapped. */
export async function askAbout(page: Page, thing: Locator, touch: boolean, words: string, name?: string): Promise<void> {
  await tapThing(page, thing, touch, name);
  await say(page, words, touch);
}
/** Beside the page on a computer the conversation stays open over the bar; Escape closes it. On a phone it closed by itself when the change landed. */
export async function leaveChat(page: Page, touch: boolean): Promise<void> {
  if (!touch) await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sheet")).toBeHidden();
}
/** Taps `thing`, so that the ask box is about it, and gives back the editor: its box, its card and its sheets. */
export async function openAsk(page: Page, thing: Locator, touch: boolean, name?: string): Promise<Locator> {
  await tapThing(page, thing, touch, name);
  await expect(askBox(page)).toBeVisible();
  return editorHost(page);
}
/** The demo's sample asks about `thing`: Send with nothing typed opens the conversation with them. */
export async function openSamples(page: Page, thing: Locator, touch: boolean): Promise<Locator> {
  const editor = await openAsk(page, thing, touch);
  await press(editor.getByRole("button", { name: /^(Send|See chat)$/ }).filter({ visible: true }).first(), touch);
  await expect(chat(page)).toBeVisible();
  // Once something was said, the samples are one tap under it.
  const more = chat(page).locator('[data-act="samples"]');
  if (await more.count()) await press(more, touch);
  await expect(chat(page).getByText("These are prepared answers, not a live AI. Nothing is sent or saved.")).toBeAttached();
  return chat(page);
}
/** The bar's own buttons (Quick changes, the count, Undo, Publish or Exit), without the ask box's. */
export const ownButtons = (bar: Locator): Locator => bar.locator(".row").getByRole("button");
/** The buttons of a screen or a card without the ask box's. */
export const screenButtons = (scope: Locator): Locator => scope.locator(":not(.askline *)").and(scope.page().getByRole("button"));
/** Opens the conversation from the line over the bar. */
export async function seeChat(page: Page, touch: boolean): Promise<Locator> {
  await press(editorHost(page).getByRole("button", { name: "See chat", exact: true }), touch);
  await expect(chat(page)).toBeVisible();
  return chat(page);
}
/** Reaches the tiles from a tap on `thing`: what most specs start from. */
export const openSheet = openMore;

/** What the bar keeps in Your changes (Show before, Redo, Discard all changes, Undo last change, Take back the AI's last change, Reset, Exit): the count, then the button. */
export async function fromChanges(page: Page, name: string | RegExp, touch: boolean): Promise<void> {
  const bar = page.getByRole("region", { name: /^Edit mode/ });
  await activate(page, bar.getByRole("button", { name: /^(\d+ changes?|No changes yet)$/ }), touch);
  const dlg = sheet(page, "Your changes");
  await expect(dlg).toBeVisible();
  await expect(dlg.locator(":focus:not(.sclose)")).toHaveCount(1);
  await press(typeof name === "string" ? dlg.getByRole("button", { name, exact: true }) : dlg.getByRole("button", { name }), touch);
}
/** Closes Your changes when it is still open (Redo leaves it open), so the page is there to look at. */
export async function closeChanges(page: Page): Promise<void> {
  await expect(sheet(page, "Your changes")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sheet")).toBeHidden();
}

/** The screen Publish ends on when nothing is worth a line. */
export const READY = "Ready to publish";
/** Publish in the bar, to the one screen before publishing: "Ready to publish", or "Before you publish" where the check has something to say about the site's own words (an example's placeholder, say). */
export async function toReview(page: Page, touch: boolean): Promise<Locator> {
  await activate(page, page.getByRole("region", { name: /^Edit mode/ }).getByRole("button", { name: "Publish" }), touch);
  const next = page.getByRole("dialog", { name: /^(Before you publish|Ready to publish)$/ });
  await expect(next).toBeVisible({ timeout: 15_000 });
  return next;
}

/** On a photo's screen, Choose a photo and the file picked in the chooser it opens. */
export async function openChooser(page: Page, dlg: Locator, touch: boolean, file: { name: string; mimeType: string; buffer: Buffer }): Promise<void> {
  const chooser = page.waitForEvent("filechooser");
  await press(dlg.getByRole("button", { name: "Choose a photo", exact: true }), touch);
  await chooseFile(page, await chooser, file);
}

/** A tile (or a row) of the sheet, by its word. */
export const tile = (dlg: Locator, name: string): Locator => dlg.getByRole("button", { name, exact: true });

/** Taps a tile of the sheet and waits for its screen, which the sheet names after the tile (or `screen`), with focus inside it. */
export async function openScreen(page: Page, dlg: Locator, name: string, touch: boolean, screen: string = name): Promise<Locator> {
  // The sheet focuses its first tile a moment after it opens (the dialog itself first focuses Close); a tile focused for Enter
  // before that would lose the focus to it.
  await expect(dlg.locator(":focus:not(.sclose)")).toHaveCount(1);
  await activate(page, tile(dlg, name), touch);
  const view = sheet(page, screen);
  await expect(view).toBeVisible();
  await expect(view.locator(":focus")).toHaveCount(1);
  return view;
}

/** Taps words (or a button): they are ready to type at once, with no sheet in between. */
export async function startWords(page: Page, thing: Locator, touch: boolean): Promise<Locator> {
  await thing.scrollIntoViewIfNeeded();
  await activate(page, thing, touch);
  await expect(page.locator("dialog.sheet")).toBeHidden();
  return typingBox(page, touch);
}

/** Changes a thing's words. `text` null leaves the words as typed so far. */
export async function changeWords(page: Page, thing: Locator, touch: boolean, text: string): Promise<void> {
  const box = await startWords(page, thing, touch);
  if (touch) {
    await box.fill(text);
    await box.press("Enter");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  } else {
    await page.keyboard.press("Control+A");
    if (text === "") await page.keyboard.press("Delete");
    else await page.keyboard.type(text);
    await page.keyboard.press("Enter");
  }
}

/** Every request the page makes, to prove a demo reads and writes nothing on the site. */
export function watch(page: Page): PwRequest[] {
  const seen: PwRequest[] = [];
  page.on("request", (request) => seen.push(request));
  return seen;
}
export function expectNoWrites(seen: PwRequest[]): void {
  expect(seen.filter((r) => new URL(r.url()).pathname.startsWith("/owner/")).map((r) => r.url())).toEqual([]);
  expect(seen.filter((r) => r.method() !== "GET" && r.method() !== "HEAD").map((r) => `${r.method()} ${r.url()}`)).toEqual([]);
}

/**
 * Opens `address`, which ends in a job's fragment, and once its screen (`title`) is up writes the fragment back into the address, as the
 * page's own start-up does when it is late (the framework writes the address it was loaded with once more). The address must end clean
 * and the job must not run again: not now, not after a reload (even one that is faster than the clean-up), not on Back.
 */
export async function comesBack(page: Page, address: string, title: string): Promise<void> {
  const screen = sheet(page, title);
  const bar = page.getByRole("region", { name: /^Edit mode/ });
  const clean = (): Promise<void> => expect.poll(() => page.evaluate(() => location.hash)).toBe("");
  const back = (reload: boolean): Promise<void> => page.evaluate(([to, again]) => { history.replaceState(history.state, "", to as string); if (again) location.reload(); }, [address, reload] as const);
  const plain = async (): Promise<void> => {
    await expect(bar).toBeVisible();
    await clean();
    // Longer than the editor takes to open a job.
    await page.waitForTimeout(600);
    await expect(page.locator("dialog.sheet")).toBeHidden();
  };
  await page.goto(address);
  await expect(screen).toBeVisible();
  await clean();
  await back(false);
  await clean();
  await expect(screen).toBeVisible();
  await page.keyboard.press("Escape");
  await plain();
  await page.reload();
  await plain();
  const loaded = page.waitForEvent("load");
  await back(true);
  await loaded;
  await plain();
  await page.goto("/contact");
  await page.goBack();
  await plain();
}

/** The page's visible sections, by block type, in the order they show. */
export const order = (page: Page): Promise<string[]> =>
  page.locator("[data-hl-page] > [data-hl-b]").evaluateAll((nodes) => nodes.filter((n) => getComputedStyle(n).display !== "none").map((n) => n.getAttribute("data-block") ?? ""));

/** A tiny valid PDF, for the Files screen. */
export const PDF = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>\nendobj\ntrailer\n<< /Root 1 0 R /Size 4 >>\n%%EOF\n");

/** What /blocks shows at each position: its own hero, then every registered block in every variant (the first block to use a heading keeps it). */
export function showcaseContents(): { type: string; content: Record<string, unknown> }[] {
  const seen = new Set<string>();
  const exampleFor = (def: AnyBlockDefinition, variantName: string): Record<string, unknown> => {
    const content = heldExample(def, variantName) as Record<string, unknown>;
    if (typeof content.heading !== "string") return content;
    const heading = seen.has(content.heading) ? `${content.heading} (${def.type}, ${variantName})` : content.heading;
    seen.add(content.heading);
    return { ...content, heading };
  };
  const list: { type: string; content: Record<string, unknown> }[] = [{ type: "hero", content: { title: showcase.title, intro: showcase.intro } }];
  for (const def of registry) for (const variant of def.variants) list.push({ type: def.type, content: exampleFor(def, variant.name) });
  return list;
}

/** A page of a hero, a photo with text and a closing call to action, drawn from /blocks and made to look like the page at `path`. */
export function photoPage(path: string, title: string): { file: { path: string; title: string; description: string; status: string; blocks: unknown[] }; src: string } {
  const contents = showcaseContents();
  const photo = contents.find((entry) => entry.type === "photo-text")!;
  const cta = contents.find((entry) => entry.type === "closing-cta")!;
  return { file: { path, title, description: "A page made to try Edit mode, with a photo and a button.", status: "live", blocks: [contents[0], photo, cta] }, src: (photo.content.image as { src: string }).src };
}
export async function drawPhotoPage(page: Page, path: string): Promise<void> {
  await page.goto("/blocks");
  await page.waitForLoadState("networkidle");
  await page.waitForFunction(blocksHydrated);
  await page.evaluate((to) => {
    const heroWrap = document.querySelector('[data-block="hero"][data-hl-b]')!;
    const root = heroWrap.parentElement!;
    const wraps = [heroWrap, document.querySelector('[data-block="photo-text"][data-hl-b]')!, document.querySelector('[data-block="closing-cta"][data-hl-b]')!];
    root.replaceChildren(...wraps);
    wraps.forEach((wrap, i) => wrap.setAttribute("data-hl-b", String(i)));
    root.setAttribute("data-hl-page", to);
  }, path);
}

/** A solid PNG of the given size (a see-through logo-sized rectangle with a dark bar), made here so no file needs to be kept. */
export const makePng = (width: number, height: number): Buffer => drawPng(width, height, (_, y) => (y > height / 3 && y < (2 * height) / 3 ? [0x1e, 0x4f, 0xa3, 0xff] : [0, 0, 0, 0]));

/** A flat photo whose one busy part, its subject, is a checked band across the top. */
export const subjectAtTop = (width: number, height: number): Buffer => drawPng(width, height, (x, y) => (y < height / 5 && ((x >> 3) + (y >> 3)) % 2 === 0 ? [0x20, 0x20, 0x20, 0xff] : [0xd8, 0xd0, 0xc4, 0xff]));

/** A PNG with the color `at` gives each of its pixels. */
export function drawPng(width: number, height: number, at: (x: number, y: number) => readonly number[]): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf: Buffer): number => {
    let c = 0xffffffff;
    for (const byte of buf) c = crcTable[(c ^ byte) & 0xff]! ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer): Buffer => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([length, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  const rows: Buffer[] = [];
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(1 + width * 4);
    for (let x = 0; x < width; x++) row.set(at(x, y), 1 + x * 4);
    rows.push(row);
  }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", header), chunk("IDAT", deflateSync(Buffer.concat(rows))), chunk("IEND", Buffer.alloc(0))]);
}
export const SVG = Buffer.from('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="600" height="200"><rect width="600" height="200" fill="#1e4fa3"/></svg>');

// ---- demo pages: sections of the template's block library on a page the specs make, so they never depend on a site's own pages ----

function exampleOf(def: AnyBlockDefinition, variantName: string, seen: Set<string>): Record<string, unknown> {
  const content = heldExample(def, variantName) as Record<string, unknown>;
  if (typeof content.heading !== "string") return content;
  const heading = seen.has(content.heading) ? `${content.heading} (${def.type}, ${variantName})` : content.heading;
  seen.add(content.heading);
  return { ...content, heading };
}

/** The showcase's own top section, then each of `types` as /blocks draws it first (its example content). */
export function showcaseBlocksOf(types: readonly string[]): { type: string; content: Record<string, unknown> }[] {
  const seen = new Set<string>();
  const all: { type: string; content: Record<string, unknown> }[] = [{ type: "hero", content: { title: showcase.title, intro: showcase.intro } }];
  for (const def of registry) for (const variant of def.variants) all.push({ type: def.type, content: exampleOf(def, variant.name, seen) });
  return ["hero", ...types].map((type) => {
    const found = all.find((entry) => entry.type === type);
    if (!found) throw new Error(`The block "${type}" is not in this site's registry.`);
    return found;
  });
}

/** How many items the block's example list holds (the demo page's list has that many). */
export function exampleItems(type: string, list: string): number {
  const content = registry.find((d) => d.type === type)?.example as Record<string, unknown> | undefined;
  const items = content?.[list];
  if (!Array.isArray(items)) throw new Error(`The block "${type}" has no example list "${list}".`);
  return items.length;
}

/** Pulls the demo's sections out of /blocks into one page the editor sees as `path`. */
async function rearrangeDemo(page: Page, types: readonly string[], path: string): Promise<void> {
  await page.goto("/blocks");
  await page.waitForLoadState("networkidle");
  await page.waitForFunction(blocksHydrated);
  await page.evaluate(([list, to]) => {
    const wraps = (list as string[]).map((type) => document.querySelector(`[data-block="${type}"][data-hl-b]`)!);
    const root = wraps[0]!.parentElement!;
    root.replaceChildren(...wraps);
    wraps.forEach((wrap, i) => wrap.setAttribute("data-hl-b", String(i)));
    root.setAttribute("data-hl-page", to as string);
  }, [["hero", ...types], path] as [string[], string]);
}

/** The registry with what each design of one section holds: the library's own designs all hold as much as their list. */
export const holding = (type: string, holds: Record<string, Record<string, { min?: number; max?: number }>>): AnyBlockDefinition[] =>
  registry.map((def) => (def.type !== type ? def : { ...def, variants: def.variants.map((variant) => ({ ...variant, ...(holds[variant.name] ? { holds: holds[variant.name] } : {}) })) }) as AnyBlockDefinition);

/** The owner's editor on a made-up page of `types` (after a hero), over the rig, with nothing of the site's own pages involved. */
export async function openOwnerDemo(page: Page, browserName: string, types: readonly string[], options: RigOptions & { /** Changes the Worker's copy of the sections (not the page's HTML). */ fileBlocks?: (blocks: { type: string; content: Record<string, unknown> }[]) => unknown[]; /** Changes the page's DOM after the sections are gathered and before the editor starts. */ domTweak?: (page: Page, rig: OwnerRig) => Promise<void>; /** More files of the site's repo (a blog's). */ files?: Record<string, string> } = {}): Promise<OwnerRig> {
  const { fileBlocks, domTweak, files, ...rigOptions } = options;
  const blocks = showcaseBlocksOf(types);
  const demo = { path: "/edit-demo", title: "Edit demo", description: "A page made to try Edit mode.", status: "live", blocks: fileBlocks ? fileBlocks(blocks) : blocks };
  const rig = await makeRig({ ...pageFiles(), ...files, "src/content/pages/edit-demo.json": `${JSON.stringify(demo, null, 2)}\n` }, { assets, ...rigOptions });
  await webkitHeaders(page, browserName);
  await routeOwner(page, rig);
  await rearrangeDemo(page, types, "/edit-demo");
  if (domTweak) await domTweak(page, rig);
  await page.addScriptTag({ url: "/owner/edit/editor.js" });
  return rig;
}

/** The same page in try-it mode: no sign-in, the page's data comes from the tab's own copy. */
export async function openTryDemo(page: Page, browserName: string, types: readonly string[], sections: readonly AnyBlockDefinition[] = registry): Promise<void> {
  await webkitHeaders(page, browserName);
  const file = tryItPage({ path: "/try-demo", title: "Try demo", description: "A page made to try the demo.", status: "live", blocks: showcaseBlocksOf(types) }, sections, { contactPath: CONTACT_PATH, catalogPath: null });
  if (!file) throw new Error("The demo page did not build.");
  await page.route("**/_try-it/pages/try-demo.json", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(file) }));
  // The demo page is one of the site's pages as far as the tab knows, so its structure (sections, list items, new pages) can change.
  await page.route("**/_try-it/site.json", async (route) => {
    const response = await route.fetch();
    const site = (await response.json()) as { pages: { path: string; name: string; title: string; description: string; menuLabel: string | null }[] };
    site.pages.push({ path: "/try-demo", name: "Try demo", title: "Try demo", description: "A page made to try the demo.", menuLabel: null });
    await route.fulfill({ response, json: site });
  });
  // The sections the tab can add or copy are read from the build: with other designs than the site's own, they are told apart there too.
  if (sections !== registry) {
    await page.route("**/_try-it/sections.json", async (route) => {
      const response = await route.fetch();
      const file = (await response.json()) as { sections: { type: string; variant: string; lists?: unknown }[] };
      const pieces = file.sections.map((piece) => { const def = sections.find((one) => one.type === piece.type); return def && piece.lists ? { ...piece, lists: tryItLists(def, def.example, -1, piece.variant) } : piece; });
      await route.fulfill({ response, json: { ...file, sections: pieces } });
    });
  }
  await rearrangeDemo(page, types, "/try-demo");
  await page.addScriptTag({ url: "/_try-it/editor.js" });
}

// Loaded by a variable path, so the site's type check does not read the Worker's file.
const EDITOR_JS_PATH = "../../worker/editor/edit-mode/try-it/editor-js";
type LiveAnswer = Record<string, unknown>;
/** The demo with its own ask box on, on the Home page: the site's build has it off, so its script is made here and the AI's answers are given. */
export async function openLiveDemo(page: Page, browserName: string, answer: LiveAnswer | ((asked: Record<string, unknown>) => LiveAnswer)): Promise<void> {
  const { tryItEditorJs } = (await import(EDITOR_JS_PATH)) as { tryItEditorJs(opts: { colors: Record<string, string>; photoBytes: number; ai: boolean; turnstileSiteKey: string | null }): string };
  const script = tryItEditorJs({ colors: siteConfig.editor.pageColors, photoBytes: 20_000_000, ai: true, turnstileSiteKey: "1x00000000000000000000AA" });
  await page.route("**/_try-it/editor.js", (route) => route.fulfill({ status: 200, contentType: "application/javascript", body: script }));
  await page.route("https://challenges.cloudflare.com/**", (route) => route.fulfill({ status: 200, contentType: "text/javascript", body: `(() => { let o = null; window.turnstile = { render(el, given) { o = given; setTimeout(() => o.callback("test-token"), 0); return "w1"; }, reset() { setTimeout(() => o.callback("test-token"), 0); }, remove() {} }; })();` }));
  const status = { visitorLeft: 3, siteLeft: true };
  await page.route("**/api/try-it/ask", (route) => {
    const asked = route.request().method() === "POST" ? (route.request().postDataJSON() as Record<string, unknown>) : null;
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(asked ? { ok: true, status, ...(typeof answer === "function" ? answer(asked) : answer) } : { ok: true, ...status, visitorAsks: 5, maxAskChars: 500 }) });
  });
  await webkitHeaders(page, browserName);
  const heard = page.waitForResponse("**/api/try-it/ask");
  await page.goto("/?try-it");
  await expect(page.getByRole("region", { name: "Edit mode demo" }).getByText("No changes yet")).toBeVisible();
  await heard;
}

/** The footer's phone opens "Phone, email and address" (every page shows it): the new number, Save, and the sheet is closed. */
export async function changeFooterPhone(page: Page, phone: Locator, touch: boolean, number: string): Promise<void> {
  const view = await openThing(page, phone, touch, "Phone, email and address");
  await view.getByLabel("Phone", { exact: true }).fill(number);
  await press(view.getByRole("button", { name: "Save", exact: true }), touch);
  await expect(view.locator(".savebar").getByText("Saved, not published.", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sheet")).toBeHidden();
}

/** Walks a new item's lines in the card: one word (and its place) in each, Next until Done, and waits until it is kept. */
export async function fillNewItem(page: Page, touch: boolean, words = "Fresh words"): Promise<void> {
  const card = page.locator("dialog.card[open]");
  for (let line = 1; line < 10; line++) {
    await expect(card.locator(":focus")).toHaveCount(1);
    const label = await card.locator("#hl-card-label").innerText();
    await page.keyboard.type(`${words} ${line}`);
    const done = card.getByRole("button", { name: /^(Next|Done)$/ });
    const last = (await done.innerText()) === "Done";
    await press(done, touch);
    if (last) break;
    await expect(card.locator("#hl-card-label")).not.toHaveText(label);
  }
  await expect(card).toHaveCount(0);
}

/** An answer held back until the test lets it go: a wait in milliseconds is over too soon on a busy machine. */
export async function holdBack(page: Page, url: string): Promise<{ letGo: () => void }> {
  let letGo = (): void => undefined;
  const held = new Promise<void>((go) => { letGo = go; });
  await page.route(url, async (route) => { await held; await route.fallback(); });
  return { letGo };
}

/** Where the page can be seen: below the site's own top bar, above `edge` (the editor's line or its sheet). Which of `things` stand wholly in it now; nothing is scrolled to find out. */
export async function whollySeen(page: Page, things: Locator, edge: Locator): Promise<number> {
  const top = await page.locator("header").first().evaluate((n) => n.getBoundingClientRect().bottom);
  const bottom = await edge.evaluate((n) => n.getBoundingClientRect().top);
  return things.evaluateAll((nodes, [from, to]) => nodes.filter((n) => {
    const r = n.getBoundingClientRect();
    return r.height > 0 && r.top >= from! - 1 && r.bottom <= to! + 1;
  }).length, [top, bottom]);
}
/** One of `things` comes wholly into sight within two seconds. It is asked of their boxes, before any tap: a tap would bring a thing into view by itself. */
export async function comesIntoSight(page: Page, things: Locator, edge: Locator, what?: string): Promise<void> {
  await expect.poll(() => whollySeen(page, things, edge), { message: what, timeout: 2_000, intervals: [50] }).toBeGreaterThan(0);
}
/** A page of the demo or the rig with one part made taller than the screen, scrolled so that its top is well above it. */
export async function midwayDownATallPart(page: Page): Promise<void> {
  await page.locator("[data-hl-page] > [data-hl-b]:not([data-hl-gone])").nth(1).evaluate((n) => {
    (n as HTMLElement).style.minHeight = "2000px";
    window.scrollBy({ top: n.getBoundingClientRect().top + 700, behavior: "instant" });
  });
}
/** The keyboard is on a part's own mark, and the mark is wholly in sight. */
export async function markInSight(page: Page, line: Locator): Promise<void> {
  const mark = page.getByRole("button", { name: /^Section \d+ of \d+/ }).and(page.locator(":focus"));
  await expect(mark).toHaveCount(1);
  await comesIntoSight(page, mark, line);
}
/** Types into the open form's first box, goes Back as a phone does, and says what became of the form. The page must still be there. */
export async function backFromForm(page: Page, form: Locator): Promise<{ open: boolean; typed: string | null }> {
  const address = page.url();
  const box = form.getByRole("textbox").first();
  await box.fill("Sam Example");
  await page.goBack();
  // Longer than a page takes to go, and a sheet to close.
  await page.waitForTimeout(700);
  expect(page.url()).toBe(address);
  await expect(page.getByRole("region", { name: /^Edit mode/ })).toHaveCount(1);
  const open = await form.isVisible();
  return { open, typed: open ? await box.inputValue() : null };
}
/** Counts every move of the page from here on; the answer reads it once the sheet's own history entry is gone and the page has had time to draw. */
export async function watchMoves(page: Page): Promise<() => Promise<number>> {
  await page.evaluate(() => {
    const w = window as unknown as { hlMoves: number };
    w.hlMoves = 0;
    window.addEventListener("scroll", () => { w.hlMoves += 1; });
  });
  return async () => {
    await page.waitForFunction(() => !(history.state as { hlSheet?: number } | null)?.hlSheet);
    return page.evaluate(async () => {
      for (let i = 0; i < 30; i += 1) await new Promise((next) => requestAnimationFrame(next));
      return (window as unknown as { hlMoves: number }).hlMoves;
    });
  };
}

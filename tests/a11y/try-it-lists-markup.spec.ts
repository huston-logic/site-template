// What the editor draws on the page keeps the page's own markup sound: a list a site draws as a table or as terms and descriptions holds
// only what such a list may hold. The library draws its lists as ul and ol, so the sample's price list is put in the other markup here.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { activate, isTouch, press, sheet } from "./edit-sheet-support";
import { openSample } from "./taps/driver";

const RULES = ["list", "listitem", "definition-list", "dlitem", "aria-required-children", "aria-required-parent"];
const list = '[data-block="price-list"]';
const bar = (page: Page) => page.getByRole("region", { name: "Edit mode demo" });

/** The same items in a site's other markup: each line's own element is moved, so the editor still knows it. */
async function redraw(page: Page, as: string): Promise<void> {
  await page.evaluate(([block, kind]) => {
    const old = document.querySelector(`${block} ul`)!;
    const rows = [...old.querySelectorAll(":scope > li")].map((li) => [...li.querySelectorAll("[data-hl-f]")]);
    const make = (tag: string, ...inside: Element[]): HTMLElement => { const node = document.createElement(tag); node.append(...inside); return node; };
    const bare = (node: Element): Element => { const words = document.createElement("span"); words.append(node); return words; };
    let now: HTMLElement;
    if (kind === "table") now = make("table", make("tbody", ...rows.map(([name, ...rest]) => make("tr", make("th", name!), make("td", ...rest)))));
    else if (kind === "table of marked cells") {
      const cell = (tag: string, from: Element): HTMLElement => { const node = make(tag, ...from.children); node.append(from.textContent ?? ""); node.dataset.hlF = (from as HTMLElement).dataset.hlF; return node; };
      now = make("table", make("tbody", ...rows.map((line) => make("tr", ...line.map((from, i) => cell(i === 0 ? "th" : "td", from))))));
    } else if (kind === "dl of groups") now = make("dl", ...rows.map(([name, ...rest]) => make("div", make("dt", bare(name!)), make("dd", ...rest))));
    else if (kind === "dl") now = make("dl", ...rows.flatMap(([name, ...rest]) => [make("dt", bare(name!)), make("dd", ...rest)]));
    else now = make("ul", ...rows.map(([name]) => make("li", name!)));
    old.replaceWith(now);
  }, [list, as] as const);
}
/** Children a table, its rows or a list of terms may not have. */
const strays = (page: Page): Promise<string[]> => page.evaluate((block) => {
  const may: Record<string, string> = { TABLE: "THEAD TBODY TFOOT CAPTION COLGROUP", TBODY: "TR", TR: "TD TH", UL: "LI", DL: "DT DD DIV" };
  const out = [...document.querySelectorAll(`${block} :is(table,tbody,tr,ul,dl)`)].flatMap((node) => [...node.children].filter((child) => !may[node.tagName]!.split(" ").includes(child.tagName)).map((child) => `${child.tagName} in ${node.tagName}`));
  const groups = [...document.querySelectorAll(`${block} dl > div`)];
  return [...out, ...groups.filter((group) => group.hasAttribute("data-hl-strip") || [...group.children].some((child) => !/^D[TD]$/.test(child.tagName))).map(() => "a group that is not terms")];
}, list);
async function sound(page: Page, when: string): Promise<void> {
  expect(await strays(page), when).toEqual([]);
  const { violations } = await new AxeBuilder({ page }).include(list).withRules(RULES).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html.slice(0, 90)).join(" | ")}`), when).toEqual([]);
}

for (const kind of ["ul", "table", "table of marked cells", "dl of groups", "dl"]) {
  test(`the Add, the three dots and the bar of a hidden item keep the markup sound: ${kind}`, async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.setViewportSize(touch ? { width: 390, height: 844 } : { width: 1280, height: 800 });
    await openSample(page, browserName);
    const block = page.locator(list);
    const dots = block.getByRole("button", { name: /: options$/ });
    const total = await dots.count();
    await redraw(page, kind);
    // Any change draws the page's controls again, where the list is now.
    await press(page.locator('[data-block="faq"]').getByRole("button", { name: /: options$/ }).first(), touch);
    await activate(page, sheet(page).getByRole("button", { name: "Hide", exact: true }), touch);
    await expect(bar(page).getByText("1 change", { exact: true })).toBeVisible();
    await expect(dots).toHaveCount(total);
    await expect(block.getByRole("button", { name: /^Add an item to / })).toBeVisible();
    await sound(page, "at rest");
    // Each item's dots stand at its own line, and the Add under the last one.
    const tops = await dots.evaluateAll((all) => all.map((b) => Math.round(b.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(total);
    expect((await block.getByRole("button", { name: /^Add an item to / }).boundingBox())!.y).toBeGreaterThan(Math.max(...tops));
    if (kind === "dl") return;
    await press(dots.nth(1), touch);
    await activate(page, sheet(page).getByRole("button", { name: "Hide", exact: true }), touch);
    await expect(block.getByRole("group", { name: /^Hidden, not published: / })).toBeVisible();
    await expect(dots).toHaveCount(total - 1);
    await sound(page, "with one hidden");
  });
}

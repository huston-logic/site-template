import type { Page } from "@playwright/test";
import { ownerWord } from "../../src/edit-mode/owner-words";
import { pageFiles } from "./edit-sheet-support";

// Build 9, PR 3 (T1, T2): a home page with three sections that show collections (team, testimonials, videos), between the built page's second section and its closing one (which moves from 2 to 5).
// The built site has none, so the page's HTML gets them (the markers an Edit mode build carries) and the owner's rig, or the demo's
// files, hold the same sections and items.
export const FIRST = 2;
const KINDS = [
  { type: "team", block: FIRST, kind: "team", word: "team member", heading: "The team", key: "item:team/ann", field: "/name", text: "Ann Clay", label: "Name" },
  { type: "testimonials", block: FIRST + 1, kind: "testimonials", word: "review", heading: "Kind words", key: "item:testimonials/kim", field: "/name", text: "Kim Vale", label: "Name" },
  { type: "video-list", block: FIRST + 2, kind: "videos", word: "video", heading: "Watch", key: "item:videos/kiln", field: "/title", text: "The kiln", label: "Title" },
] as const;

export const YOUTUBE = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";

/**
 * The three sections, put inside the page's wrapper after the page has hydrated and just before the editor's script is let through (a node
 * in the served HTML, or one added earlier, is thrown away when React hydrates; the editor reads the page once, when it starts).
 */
export async function addSections(page: Page): Promise<void> {
  const sections = KINDS.map((k) => ({ type: k.type, block: k.block, heading: k.heading, key: k.key, field: k.field, text: k.text }));
  await page.route(/\/(_try-it|owner\/edit)\/editor\.js/, async (route) => {
    // Wait for React to hydrate the page (it marks each node it owns with a __reactFiber key) instead of a fixed pause.
    await page.waitForFunction(() => {
      const main = document.querySelector("main");
      return !!main && Object.keys(main).some((key) => key.startsWith("__reactFiber"));
    });
    await page.evaluate((list) => {
      // The editor waits until every marked node is hydrated (up to 10 seconds); these stand-in sections never will be, so they say they are.
      const standIn = (node: Element): void => {
        (node as unknown as Record<string, unknown>)["__reactFiber$standIn"] = {};
      };
      const wrap = document.querySelector("[data-hl-page]");
      if (!wrap) return;
      // Every section from the third on moves down by the three added ones (the page's last section is the template's closing call to action, or whatever this site's Home ends with).
      const after = Array.from(document.querySelectorAll("[data-block][data-hl-b]")).filter((n) => Number(n.getAttribute("data-hl-b")) >= 2);
      after.forEach((n) => n.setAttribute("data-hl-b", String(Number(n.getAttribute("data-hl-b")) + list.length)));
      for (const k of list) {
        const section = document.createElement("div");
        section.setAttribute("data-block", k.type);
        section.setAttribute("data-hl-b", String(k.block));
        section.style.paddingBlock = "1.5rem"; // a style, not a class: Tailwind scans tests too, and a class here would reach visitors' CSS
        const h = document.createElement("h2");
        h.textContent = k.heading;
        const doc = document.createElement("div");
        doc.setAttribute("data-hl-doc", k.key);
        const p = document.createElement("p");
        p.setAttribute("data-hl-f", k.field);
        p.textContent = k.text;
        doc.append(p);
        section.append(h, doc);
        for (const node of [section, p]) standIn(node);
        const closing = after[0];
        if (closing) closing.before(section);
        else wrap.append(section);
      }
    }, sections);
    await route.fallback();
  });
}

const json = (value: object) => JSON.stringify(value, null, 2) + "\n";

/** The owner's rig: home.json with the three sections, and an item of each kind. */
export function ownerPages(): Record<string, string> {
  const files = pageFiles();
  const home = JSON.parse(files["src/content/pages/home.json"]) as { blocks: unknown[] };
  home.blocks.splice(FIRST, 0, { type: "team", variant: "grid", content: { heading: "The team" } }, { type: "testimonials", content: { heading: "Kind words" } }, { type: "video-list", content: { heading: "Watch" } });
  return {
    ...files,
    "src/content/pages/home.json": json(home),
    "src/content/collections/team/ann.json": json({ status: "live", name: "Ann Clay", role: "Potter", order: 1 }),
    "src/content/collections/testimonials/kim.json": json({ status: "live", quote: "Lovely work.", name: "Kim Vale", order: 1 }),
    "src/content/collections/videos/kiln.json": json({ status: "live", title: "The kiln", url: YOUTUBE, date: "2026-03-27" }),
  };
}

/** The demo's files: the page file lists the three sections and the collections they show, and the documents carry the fields. */
export async function demoFiles(page: Page): Promise<void> {
  await page.route("**/_try-it/pages/home.json", async (route) => {
    const response = await route.fetch();
    const file = (await response.json()) as { layout: unknown[]; collections?: unknown[] };
    for (const entry of [...file.layout, ...((file as { blocks?: unknown[] }).blocks ?? [])] as { index: number }[]) if (entry.index >= FIRST) entry.index += KINDS.length;
    for (const list of ((file as { lists?: unknown[] }).lists ?? []) as { block: number }[]) if (list.block >= FIRST) list.block += KINDS.length;
    file.layout.splice(FIRST, 0, ...KINDS.map((k) => ({ index: k.block, type: k.type, variant: "default", title: k.heading, position: "any", keep: null })));
    file.collections = [
      { block: FIRST, kind: "team", word: "team member", canAdd: true, fields: [{ name: "name", label: "Name", kind: "text", max: 80 }, { name: "role", label: "Role", kind: "text", max: 60 }] },
      { block: FIRST + 1, kind: "testimonials", word: "review", canAdd: false, why: "New reviews need the client's written OK first. Send this to Huston Logic.", fields: [] },
      { block: FIRST + 2, kind: "videos", word: "video", canAdd: true, fields: [{ name: "title", label: "Title", kind: "text", max: 90 }, { name: "url", label: "Video address", kind: "video", max: 300, help: "A YouTube or Vimeo address." }] },
    ];
    await route.fulfill({ response, body: JSON.stringify(file) });
  });
  await page.route("**/_try-it/docs.json", async (route) => {
    const response = await route.fetch();
    const docs = (await response.json()) as unknown[];
    docs.push(...KINDS.map((k) => ({ key: k.key, fields: [{ pointer: k.field, kind: "text", label: k.label, word: ownerWord({ kind: "text", pointer: k.field, label: k.label, target: k.key }), max: 90, min: 1, required: true, value: k.text }], ...(k.kind === "videos" ? { link: { pointer: "/url", label: "Video address", kind: "video", value: YOUTUBE } } : {}) })));
    await route.fulfill({ response, body: JSON.stringify(docs) });
  });
}

export const item = (page: Page, key: string) => page.locator(`[data-hl-doc="${key}"] [data-hl-f]`).first();

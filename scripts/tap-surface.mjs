// What the editor has on the screen, read inside the page. The tap driver (tests/a11y/taps/driver.ts) and the first-time-owner
// rig (scripts/owner-sim.mjs) both pass these to page.evaluate, so each function must stand alone: the browser gets its source
// text and nothing else from this file. The editor draws inside the open shadow root of #hl-edit-host.

/**
 * The open surface (a confirm dialog, the typing card or the sheet) as { title, choices }, or null when none is open.
 * `choices` counts the visible, enabled buttons, links, inputs, textareas and selects in it.
 * @returns {{ title: string, choices: number } | null}
 */
export function readSurface() {
  const root = document.getElementById("hl-edit-host")?.shadowRoot;
  if (!root) return null;
  const open = [...root.querySelectorAll("dialog[open]")];
  if (open.length === 0) return null;
  // A confirm dialog sits on the card, the card on the sheet.
  const rank = (d) => (d.classList.contains("m") ? 3 : d.classList.contains("card") ? 2 : d.classList.contains("sheet") ? 0 : 1);
  const top = open.reduce((best, d) => (rank(d) >= rank(best) ? d : best));
  const labelled = top.getAttribute("aria-labelledby");
  const parts = (labelled ?? "").split(" ").flatMap((id) => (id === "" ? [] : (root.getElementById(id) ?? [])));
  const title = ((parts.length > 0 ? parts : [top.querySelector("h1,h2,h3")]).map((node) => node?.textContent ?? "").join(" ") || top.getAttribute("aria-label") || "(untitled)").replace(/\s+/g, " ").trim();
  const choices = [...top.querySelectorAll("button,a[href],input,textarea,select")].filter(
    (el) =>
      el.getClientRects().length > 0 &&
      getComputedStyle(el).visibility !== "hidden" &&
      !el.disabled &&
      el.getAttribute("aria-disabled") !== "true" &&
      !el.closest("[inert]"),
  ).length;
  return { title, choices };
}

/**
 * The change count on the editor's bar (the demo's or the owner's), or null while there is no bar or it has not said yet.
 * @returns {number | null}
 */
export function readCount() {
  const bar = document.getElementById("hl-edit-host")?.shadowRoot?.querySelector(".bar");
  if (!bar) return null;
  const text = bar.textContent || "";
  if (/No (unpublished )?changes/.test(text)) return 0;
  const found = /(\d+) (unpublished )?changes?/.exec(text);
  return found ? Number(found[1]) : null;
}

/**
 * True when the focused element is one words can be typed into.
 * @returns {boolean}
 */
export function readTyping() {
  let el = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  if (!el) return false;
  if (el.isContentEditable || el.tagName === "TEXTAREA") return !el.disabled && !el.readOnly;
  return el.tagName === "INPUT" && !/^(button|submit|reset|checkbox|radio|file|range|color|image|hidden)$/.test(el.type) && !el.disabled && !el.readOnly;
}

/**
 * What is under a point of the screen, through the editor's shadow roots: the control there (a button, link, box or marked
 * thing), or else the element itself. Null when the point is off the page.
 * @returns {{ tag: string, role: string, label: string, text: string, alt: string, type: string, inEditor: boolean } | null}
 */
export function readHit({ x, y }) {
  let el = document.elementsFromPoint(x, y)[0];
  if (!el) return null;
  let inEditor = false;
  while (el.shadowRoot && (el.id === "hl-edit-host" || el.hasAttribute("data-hl-strip"))) {
    inEditor = true;
    const inner = el.shadowRoot.elementsFromPoint(x, y)[0];
    if (!inner || inner === el) break;
    el = inner;
  }
  const control = el.closest("button,a[href],input,textarea,select,label,summary,[role=button],[contenteditable=true],[data-hl-f]") ?? el;
  return {
    tag: control.tagName.toLowerCase(),
    role: control.getAttribute("role") ?? "",
    label: control.getAttribute("aria-label") ?? "",
    text: (control.innerText || "").slice(0, 200),
    alt: control.getAttribute("alt") ?? "",
    type: control.getAttribute("type") ?? "",
    inEditor,
  };
}

/**
 * How far the page is scrolled, and the part of the open sheet or card that scrolls: how far it is, and the middle of what shows of it. Null with none open.
 * @returns {{ page: number, list: { top: number, height: number, room: number, x: number, y: number } | null }}
 */
export function readScroll() {
  const root = document.getElementById("hl-edit-host")?.shadowRoot;
  const open = [...(root?.querySelectorAll("dialog[open]") ?? [])].at(-1);
  const list = open ? (open.querySelector(".sbody") ?? open) : null;
  if (!list) return { page: window.scrollY, list: null };
  const box = list.getBoundingClientRect();
  const [top, bottom] = [Math.max(0, box.top), Math.min(window.innerHeight, box.bottom)];
  return { page: window.scrollY, list: { top: list.scrollTop, height: list.scrollHeight, room: list.clientHeight, x: Math.round((box.left + box.right) / 2), y: Math.round((top + bottom) / 2) } };
}

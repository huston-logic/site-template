// The Edit mode script, served at /owner/edit/editor.js after a one-line boot (`var HL_EDIT_BOOT = {...};`: the owner page's
// colors, whether uploads are on, the photo size limit). The site's inline loader adds it only when the hl_edit cookie is set.
// Plain ES2020, no libraries, no inline handlers. Every node is made with createElement and textContent; owner or server
// text is never assigned as HTML. The bar and dialogs live in a shadow root, so the site's CSS cannot change them.
// Keep this file free of backticks and dollar-brace: it is one raw template string.
// Build 5: one tap, one sheet (docs/superpowers/specs/2026-12-11-edit-mode-build-5-design.md).
// Build 6: the sheet opens on big one-word tiles, each with its own screen (docs/superpowers/specs/2026-12-12-edit-mode-build-6-design.md).

import { FREE_SCRIPT } from "./free-commands.ts";
import { LAYERS, type LayerMarker } from "./layers/index.ts";
import { SHARED_SCRIPT } from "./shared.generated.ts";

export const RAW_SCRIPT = String.raw`"use strict";
(function () {
  if (window.__hlEditLoaded) return;
  window.__hlEditLoaded = true;
  var BOOT = HL_EDIT_BOOT;
  /* The rules shared with the Worker, each a plain variable of this function (scripts/shared-rules.mjs): HLWords, HLPristine, HLPrice, HLWhen, HLEnds, HLDayOff, HLClosure. */
/*HL_SHARED*/
  /* The editor's own look: one fixed palette, apart from the site's brand (build 5, P8). */
  var C = { ink: "#1f1b2d", muted: "#4b4560", white: "#ffffff", soft: "#f3f0ff", line: "#d9d3ea", edge: "#7c7396", acc: "#6d28d9", acc2: "#5b21b6", warn: "#b42318", good: "#067647" };
  /* The tiles' colors (build 6, D1): white bold text on each, all at least 5.5 to 1. */
  var TILE = { text: "#6d28d9", image: "#0f766e", button: "#1d4ed8", section: "#4338ca", page: "#067647", "new": "#be123c", files: "#9a3412", style: "#86198f", business: "#155e75", piece: "#3f6212", catalog: "#0369a1" };
  var SVGNS = "http://www.w3.org/2000/svg";
  var ICONS = {
    text: "M5 6h14M12 6v13M9 19h6",
    image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M9 9.5h.01",
    button: "M3 8h18v8H3zM8 12h8",
    section: "M4 5h16v6H4zM4 13h16v6H4z",
    page: "M7 3h8l4 4v14H7zM15 3v4h4",
    "new": "M12 5v14M5 12h14",
    files: "M3 7h7l2 2h9v10H3z",
    style: "M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z",
    business: "M4 8h16v12H4zM9 8V5h6v3M4 13h16",
    piece: "M12 3l7 4v10l-7 4-7-4V7zM12 3v18M5 7l7 4 7-4",
    catalog: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
    back: "M15 5l-7 7 7 7",
    check: "M5 12l5 5 9-10",
    cross: "M6 6l12 12M18 6L6 18",
    mic: "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4M9 21h6",
    warn: "M12 4l9 16H3zM12 10v4M12 17h.01"
  };
  var EVERY_LINE = "This shows on every page. A change here changes them all.";
  /* Files (the upload inbox, build 6 PR 2). */
  var FILES_ON = true;
  var FOCUS = [["center", "Middle"], ["top", "Top"], ["bottom", "Bottom"], ["left", "Left"], ["right", "Right"]];
  var STATUS = { "checking": "checking", "stuck": "stuck", "going live": "going live", "live": "live", "stopped": "stopped" };
  var pageEl = document.querySelector("[data-hl-page]");
  /* A page with no page file (a post, for one) has no data-hl-page; its address stands in, and only documents on it can be edited. */
  var pagePath = pageEl ? pageEl.getAttribute("data-hl-page") : location.pathname;
  /* A page that stands for a made-up site of its own (data-hl-own) shows that site's business details, announcement and items. Only the demo has them; the owner's editor takes their marks off, so a tap there can never change this site's own. The screens that change the whole site's details or look stay away there too (ownPageOnly). */
  var OWN_PAGE = !BOOT.ownPages && !!pageEl && pageEl.hasAttribute("data-hl-own");
  if (OWN_PAGE) {
    document.querySelectorAll("[data-hl-logo]").forEach(function (n) { n.removeAttribute("data-hl-logo"); });
    document.querySelectorAll("[data-hl-doc]").forEach(function (n) {
      [n].concat(Array.prototype.slice.call(n.querySelectorAll("[data-hl-f]"))).forEach(function (m) { m.removeAttribute("data-hl-f"); });
      n.removeAttribute("data-hl-doc");
    });
  }
  var EMPTY_LINE = "This line will be removed";
  var CHANGED = "Changed, not published.";
  var noAskHere = false;
  var dead = false;
  var st = null;
  var slots = [];
  var edits = {};
  var pubs = {};
  var brandEdits = {};
  var brandPubs = {};
  var showBefore = false;
  /* The page as visitors will see it (layers/visitor.ts): while this is set nothing of the editor draws. */
  var visitor = null;
  var SEE = "See it as visitors will";
  var session = null;
  var watching = false;
  var timer = null;
  var openDialogs = 0;
  var pendingReload = false;
  var lastPointer = "";
  var lastDown = null;
  var PANEL_QUERY = "(min-width: 1024px) and (hover: hover) and (pointer: fine)";
  var HOVER_QUERY = "(hover: hover) and (pointer: fine)";
  function panelMode() { return !!(window.matchMedia && window.matchMedia(PANEL_QUERY).matches); }
  var marks = {};
  var NETWORK = "Couldn't reach the site. Check your connection and try again.";
  var SLOW = "That took too long. Try again.";
  var SLOW_SAVE = "That took too long to save. Try again.";
  var OURS = "Something went wrong on our side. Try again.";
  var SAVED = "Saved. It goes on your site when you tap Publish.";
  var GOING = "Going live. About five minutes. You can close this.";
  var LIVE = "It's live.";
  var TOO_LONG = "Too long to save. Shorten it, or tap Cancel.";
  var PASTE_MAX = 5000;
  var PART = HLWords.PART;
  var ui = {};
  /* The ask box (ask-script.ts) plugs in here when it is spliced in; with it off nothing about it shows. */
  var ASKHOOK = null;
  /* Try-it mode's layer plugs in here: what the demo says or does its own way. */
  var EXTRA = { fileOnly: false, noAsk: "", hello: "", photos: function () { return true; }, ownerHome: true, filesLine: "Your AI can see these files and their descriptions when you ask it to use them." };

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }
  function plural(n, word) {
    return n + " " + word + (n === 1 ? "" : "s");
  }
  function same(a, b) {
    if (a === b) return true;
    if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
    var ka = Object.keys(a);
    if (ka.length !== Object.keys(b).length) return false;
    return ka.every(function (k) { return same(a[k], b[k]); });
  }
  function reduced() {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }
  /* A button label's arrow is drawn by the page, outside the marked span (it says which in data-hl-arrow): show and edit the words only. */
  function visible(slot, value) {
    return slot.arrow ? String(value).slice(0, -1).trimEnd() : value;
  }
  function room(slot) {
    return slot.field.max - (slot.arrow ? 2 : 0);
  }
  function words(problems, fallback) {
    return problems && problems.length ? problems.join(" ") : fallback;
  }

  /* Why an answer said no: its own reason. One that brought none still says which thing it was, and what to do. The Worker always sends one, so this is for the day it does not. */
  function whyNot(res, what) {
    return words(res && res.problems, (res && res.message) || what + ", and the site didn't say why. Try again, or send to a person.");
  }

  function isSignin(err) {
    return !!err && err.message === "signin";
  }
  /* What an answer that never came says: the server's time limit, another fault of its own, or no connection. */
  function lostWords(err) { return (err && err.said) || NETWORK; }
  function isLostWords(text) { return text === NETWORK || text === SLOW || text === SLOW_SAVE || text === OURS; }
  /* A reply that is not JSON is Access's sign-in page, unless it is a server error (cutOff). */
  function failed(err, report) {
    if (isSignin(err)) signedOut();
    else (report || say)(lostWords(err));
  }
  /* Loads the page again (or another one). A closed sheet's step back in the browser's history can still be on its way, and one that lands
     while a page is loading puts an end to that load: then it is asked for once more. */
  function loadAgain(go) {
    var load = go || function () { location.reload(); };
    if (sh.ignorePop > 0) window.addEventListener("popstate", function () { window.setTimeout(load, 0); }, { once: true });
    load();
  }
  /* Reloading throws away an open edit or dialog, so it waits until both are closed. */
  function reloadSoon() {
    if (session || openDialogs > 0 || pend) { pendingReload = true; return; }
    loadAgain();
  }
  function afterClose() {
    rescueFocus();
    /* Between two steps of a new item nothing is open, but what was typed is only here. */
    if (pendingReload && !session && openDialogs === 0 && !pend) loadAgain();
    showSaved();
    showAlso();
  }
  /* A server error with a page of its own: Cloudflare stopped the request (error 1102 is its time limit; 522 and 524 are no answer in time). */
  function cutOff(status, page, saving) {
    var err = new Error("cut");
    err.said = /\b1102\b/.test(page) || status === 522 || status === 524 ? (saving ? SLOW_SAVE : SLOW) : OURS;
    return err;
  }
  function requestId() {
    if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
    return "r" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  }
  /* The routes that save in the draft, and the asks: the asks count, so they are never sent again by themselves. */
  var SAVES = /\/owner\/edit\/(draft|revert|layout|page|page\/drop|history|discard|closure|nudge|catalog\/(new|status|save))$/;
  var ASKS = /\/owner\/edit\/ask(\/|$)/;
  /* An ask that is on its way gets there even when the page is left; the browser takes at most 64 KB like that. */
  /* Long enough for the first try to have ended, and for the store, which takes one write a second. */
  var AGAIN_MS = 1200;
  /* Requests that were stopped twice, by what they asked: the same one pressed again keeps its id, so what was saved after all is not saved twice. */
  var stoppedIds = {};
  function api(method, url, body) {
    var posting = method === "POST";
    var init = { method: method, credentials: "same-origin", headers: { accept: "application/json" } };
    var what = "";
    var id = "";
    if (posting) {
      init.headers["content-type"] = "application/json";
      init.body = JSON.stringify(body || {});
      what = url + "\n" + init.body;
      id = stoppedIds[what] || requestId();
      init.headers["x-hl-request"] = id;
      if (ASKS.test(url) && init.body.length < 60000) init.keepalive = true;
    }
    function once() {
      return fetch(url, init).then(function (response) {
        if ((response.headers.get("content-type") || "").indexOf("application/json") >= 0) return response.json();
        if (response.status < 500) throw new Error("signin");
        return response.text().catch(function () { return ""; }).then(function (page) { throw cutOff(response.status, page, SAVES.test(url)); });
      });
    }
    return once().catch(function (err) {
      if (!posting || isSignin(err) || ASKS.test(url)) throw err;
      return new Promise(function (go) { window.setTimeout(go, AGAIN_MS); }).then(once).catch(function (second) {
        if (!isSignin(second)) stoppedIds[what] = id;
        throw second;
      });
    }).then(function (res) {
      if (posting) stoppedIds = {};
      noteHistory(res);
      if (posting) noteSaved(String(url).split("/edit/")[1], body, res);
      return res;
    });
  }
  /* A change was kept: one line says so and says what happens next. A step that leaves nothing to publish, and Undo, say their own words. */
  function noteSaved(name, body, res) {
    if (!/^(draft|closure|layout|page|catalog\/(save|new|status))$/.test(String(name)) || !res || res.ok === false || res.count === 0 || (body && body.targets)) return;
    hintDone();
    if (ui.savedTimer) window.clearTimeout(ui.savedTimer);
    ui.savedTimer = 0;
    /* Behind an open sheet nobody would see it, so it waits until the sheet or the card is closed. */
    ui.savedWaits = true;
    window.setTimeout(showSaved, 0);
  }
  function showSaved() {
    if (!ui.savedWaits || session || sh.open || dead) return;
    ui.savedWaits = false;
    ui.saved.textContent = SAVED;
    fitBody();
    ui.savedTimer = window.setTimeout(function () { ui.savedTimer = 0; ui.saved.textContent = ""; fitBody(); }, 4000);
  }
  /* Every answer that changed the draft says what Undo and Redo would do now (build 9, F1). */
  function noteHistory(res) {
    if (res && res.history && typeof res.history === "object" && st) { st.history = res.history; update(); }
  }

  /* ---------- text: how words are drawn and read is in layers/format.ts ---------- */

  function selRange(node) {
    var sel = window.getSelection();
    if (!sel) return null;
    var root = node.getRootNode();
    var r = null;
    /* Inside the editor's shadow root the page's Selection is retargeted to its host, so the composed ranges are asked for. */
    if (typeof ShadowRoot !== "undefined" && root instanceof ShadowRoot && sel.getComposedRanges) {
      var got = null;
      try { got = sel.getComposedRanges({ shadowRoots: [root] }); } catch (e) {
        try { got = sel.getComposedRanges(root); } catch (e2) { got = null; }
      }
      r = got && got[0] ? got[0] : null;
    }
    if (!r && sel.rangeCount) r = sel.getRangeAt(0);
    if (!r || !node.contains(r.startContainer) || !node.contains(r.endContainer)) return null;
    return r;
  }
  /* ---------- images ---------- */

  function previewUrl(src) {
    return src.indexOf("upload:") === 0 ? "/owner/uploads/" + src.slice(7) + "/preview" : src;
  }
  function restoreText(slot) {
    clear(slot.node);
    slot.orig.forEach(function (child) { slot.node.appendChild(child.cloneNode(true)); });
  }
  /* A picture's <source> (a phone copy, say) wins over its img, so none may stay beside an img that shows another photo. */
  function sourcesOf(img) {
    return img.parentNode && img.parentNode.tagName === "PICTURE" ? Array.prototype.slice.call(img.parentNode.querySelectorAll("source")) : [];
  }
  function dropSources(img) { sourcesOf(img).forEach(function (source) { source.parentNode.removeChild(source); }); }
  function paintImage(slot, value) {
    var img = slot.node.querySelector("img");
    if (!img) return;
    if (!slot.orig) slot.orig = { src: img.getAttribute("src"), srcset: img.getAttribute("srcset"), sizes: img.getAttribute("sizes"), alt: img.getAttribute("alt"), pos: img.style.objectPosition, sources: sourcesOf(img) };
    var o = slot.orig;
    if (same(value, slot.field.value)) {
      [["src", o.src], ["srcset", o.srcset], ["sizes", o.sizes], ["alt", o.alt]].forEach(function (pair) {
        if (pair[1] === null) img.removeAttribute(pair[0]);
        else img.setAttribute(pair[0], pair[1]);
      });
      o.sources.forEach(function (source) { if (!source.parentNode) img.parentNode.insertBefore(source, img); });
      img.style.objectPosition = o.pos;
      return;
    }
    dropSources(img);
    img.removeAttribute("srcset");
    img.removeAttribute("sizes");
    img.setAttribute("src", previewUrl(value.src));
    img.setAttribute("alt", value.alt);
    img.style.objectPosition = value.focus || "center";
  }

  /* ---------- the page: slots, marks, painting ---------- */

  function shown(slot) {
    var e = edits[slot.full] || pubs[slot.full];
    if (!e) return slot.field.value;
    return showBefore ? e.before : e.value;
  }
  /* The keyboard's stop for a thing: the link its words stand in, else the thing itself. */
  function stopOf(node) {
    var s = slotOf(node);
    return s && s.stop && s.stop.isConnected ? s.stop : node;
  }
  /* A button, and a link around words, is one stop: the link. Enter on it opens its first words, so those are no second stop of the same name; any others in it keep theirs. */
  function tieLinks() {
    slots.forEach(function (s) {
      var a = s.stop || s.field.kind === "image" || !s.node.parentElement ? null : s.node.parentElement.closest("a[href]");
      if (!a || slotOf(a)) return;
      var first = Array.prototype.filter.call(a.querySelectorAll("[data-hl-f]"), function (n) { var x = slotOf(n); return !!x && x.field.kind !== "image"; })[0];
      if (first !== s.node) return;
      s.stop = a;
      s.node.setAttribute("tabindex", "-1");
      s.node.removeAttribute("aria-describedby");
    });
  }
  function mark(slot, kind) {
    var n = slot.node;
    if (kind) n.setAttribute("data-hl-changed", kind);
    else n.removeAttribute("data-hl-changed");
    n = stopOf(n);
    var ids = (slot.field.kind === "image" ? "hl-edit-photo-hint " : "hl-edit-hint ") + (kind ? "hl-edit-" + kind : "");
    if (ids.trim()) n.setAttribute("aria-describedby", ids.trim());
    else n.removeAttribute("aria-describedby");
  }
  /* Only a slot whose shown value differs from the page's own text is rebuilt; going back to the original puts back the saved nodes. */
  function paint(slot) {
    if (session && session.slot === slot) return;
    var value = shown(slot);
    var changed = !same(value, slot.field.value) || endChanged(slot);
    if (changed || slot.painted) {
      if (slot.field.kind === "text") {
        if (changed && value === "") {
          clear(slot.node);
          slot.node.textContent = EMPTY_LINE;
        } else if (changed) renderText(slot.node, visible(slot, value));
        else restoreText(slot);
        if (changed && value === "") slot.node.setAttribute("data-hl-empty", "");
        else slot.node.removeAttribute("data-hl-empty");
      } else if (slot.field.kind === "image") { paintImage(slot, value); namePhoto(slot); }
      else paintDay(slot, value, changed);
      slot.painted = changed;
    }
    if (slot.field.kind === "text") relabel(slot, value);
    mark(slot, edits[slot.full] ? "draft" : pubs[slot.full] ? "publishing" : "");
  }
  /* A name the page gives the words, or the link around them, that holds the old words ("Example Bakery, home") says the new ones while they show. */
  function relabel(slot, value) {
    var plain = function (v) { return HLMarks.plainText(String(v || "")).trim(); };
    var was = plain(slot.field.value);
    if (was === "") return;
    if (!slot.names) {
      slot.names = [];
      var link = slot.node.closest("a[href]");
      [slot.node].concat(link && link !== slot.node ? [link] : []).forEach(function (n) {
        ["aria-label", "alt", "title"].forEach(function (a) {
          var v = n.getAttribute(a);
          if (v && v.indexOf(was) >= 0) slot.names.push({ n: n, a: a, v: v });
        });
      });
    }
    var now = plain(value);
    slot.names.forEach(function (x) { x.n.setAttribute(x.a, now === "" ? x.v : x.v.split(was).join(now)); });
  }
  function beforeOf(slot) {
    if (edits[slot.full]) return edits[slot.full].before;
    return pubs[slot.full] ? pubs[slot.full].value : slot.field.value;
  }
  /* A field can show in two places on one page (the phone in the footer and in a business details section): paint both. */
  function paintSame(slot) {
    slots.forEach(function (s) { if (s.full === slot.full) paint(s); });
  }
  /* A new section whose heading is that of one above it is no landmark of its own, as the published page has it (src/blocks/sequence.ts). */
  function nameRegions() {
    if (!pageEl) return;
    var seen = {};
    pageEl.querySelectorAll("section[aria-labelledby],section[data-hl-named]").forEach(function (n) {
      var id = n.getAttribute("data-hl-named") || n.getAttribute("aria-labelledby");
      var head = document.getElementById(id);
      var says = head ? head.textContent.trim() : "";
      if (n.closest('[data-hl-b^="@"]')) {
        n.setAttribute("data-hl-named", id);
        if (says !== "" && seen["=" + says]) n.removeAttribute("aria-labelledby");
        else n.setAttribute("aria-labelledby", id);
      }
      seen["=" + says] = true;
    });
  }
  function paintAll() {
    slots.forEach(paint);
    nameRegions();
    slots.forEach(paintHref);
    slots.forEach(paintLook);
    paintLists();
    paintBrand();
    paintHours();
    positionMarks();
  }
  /* A button's link, changed in the draft, shows on the page's own link (the change is a draft until it is published). */
  function hrefPointer(slot) {
    return /\/label$/.test(String(slot.ptr)) ? slot.ptr.replace(/\/label$/, "/href") : "";
  }
  function paintHref(slot) {
    if (slot.hrefOrig === null || slot.hrefOrig === undefined) return;
    var a = slot.node.closest("a[href]");
    var hp = hrefPointer(slot);
    if (!a || !hp) return;
    var e = edits[hp] || pubs[hp];
    var value = e ? (showBefore ? e.before : e.value) : slot.hrefOrig;
    if (typeof value === "string" && value !== "") a.setAttribute("href", value);
  }
  /* A button's look (build 10, T4): the action's style. The build carries one hidden example of each look the site has, so the editor draws a pick with the site's own classes and never new CSS. */
  var LOOK_NAMES = { button: "Button", link: "Text link" };
  function stylePointer(slot) {
    return /\/label$/.test(String(slot.ptr)) ? slot.ptr.replace(/\/label$/, "/style") : "";
  }
  function looks() {
    var out = {};
    document.querySelectorAll("[data-hl-looks] [data-hl-look]").forEach(function (a) { out[a.getAttribute("data-hl-look")] = a.className; });
    return out;
  }
  function lookable(slot) {
    return !!slot.lookOrig && !!stylePointer(slot) && !isDoc(slot) && Object.keys(looks()).length > 1;
  }
  function lookNow(slot) {
    var sp = stylePointer(slot);
    var e = edits[sp] || pubs[sp];
    var v = e ? (showBefore ? e.before : e.value) : "";
    return v || slot.lookOrig;
  }
  function paintLook(slot) {
    if (!slot.lookOrig) return;
    var a = slot.node.closest("a[href]");
    if (!a) return;
    var look = lookNow(slot);
    var known = looks();
    if (look === slot.lookOrig) a.className = slot.lookClass;
    else if (known[look]) a.className = known[look];
    a.setAttribute("data-hl-look", look);
  }
  /* The opening hours the business details section shows: redrawn from the state's rows while the draft changes them; Show before and Discard put the page's own nodes back. */
  function hoursEdited() {
    var all = ((st && st.draft && st.draft.edits) || []).concat((st && st.draft && st.draft.published && st.draft.published.edits) || []);
    return all.some(function (e) { return e.page === "settings:business" && e.pointer === "/hours"; });
  }
  function paintHours() {
    var rows = st && st.business ? st.business.hoursRows : null;
    var want = !!rows && !showBefore && hoursEdited();
    document.querySelectorAll('[data-hl-doc="settings:business"] [data-hl-f="/hours"]').forEach(function (dl) {
      if (!dl.hlOrig) dl.hlOrig = { kids: Array.prototype.slice.call(dl.childNodes), cls: (dl.querySelector("dt") || {}).className || "", row: (dl.firstElementChild || {}).className || "" };
      var o = dl.hlOrig;
      /* No hours to show: the list and its heading (the hours part of the business details section) are hidden, and come back with the original. */
      var head = dl.previousElementSibling && dl.previousElementSibling.tagName === "H3" ? dl.previousElementSibling : null;
      var none = want && rows.length === 0;
      dl.hidden = none;
      if (head) head.hidden = none;
      clear(dl);
      if (!want) {
        o.kids.forEach(function (k) { dl.appendChild(k); });
        return;
      }
      rows.forEach(function (r) {
        var row = el("div", o.row);
        row.appendChild(el("dt", o.cls, r.days));
        row.appendChild(el("dd", "", r.time));
        dl.appendChild(row);
      });
    });
  }
  function kebab(key) {
    return String(key).replace(/([a-z0-9])([A-Z0-9])/g, "$1-$2").toLowerCase();
  }
  /* A color or font changed in the draft shows at once: the draft's palette is set on the page as the site's own --hl variables, and a picked font's file is loaded and named in the site's own font variable. Show before and Discard take them off. */
  var FONT_FALLBACK = { display: "ui-sans-serif, system-ui, sans-serif", body: "ui-sans-serif, system-ui, sans-serif", accent: "Georgia, serif" };
  var fontFaces = {};
  function loadEditFont(role, opt) {
    var key = role + "/" + opt.id;
    if (fontFaces[key]) return;
    var accent = role === "accent";
    var face = new FontFace("HL Edit " + opt.name, "url(" + opt.file + ")", { style: accent ? "italic" : "normal", weight: accent ? "400" : "400 700", display: "swap" });
    fontFaces[key] = face;
    document.fonts.add(face);
    face.load().catch(function () { /* the page keeps its own font */ });
  }
  function paintBrand() {
    var root = document.documentElement;
    (ui.brandVars || []).forEach(function (n) { root.style.removeProperty(n); });
    ui.brandVars = [];
    paintLogo();
    var b = st && st.brand;
    if (!b || showBefore) return;
    var vars = b.fontVars || {};
    ["display", "body", "accent"].forEach(function (role) {
      var e = brandEdits["/fonts/" + role] || brandPubs["/fonts/" + role];
      var opts = b.fontOptions && b.fontOptions[role] ? b.fontOptions[role] : [];
      if (!e || !vars[role] || typeof window.FontFace !== "function") return;
      for (var i = 0; i < opts.length; i++) {
        if (opts[i].id !== e.value || !opts[i].file) continue;
        loadEditFont(role, opts[i]);
        root.style.setProperty(vars[role], '"HL Edit ' + opts[i].name + '", ' + FONT_FALLBACK[role]);
        ui.brandVars.push(vars[role]);
      }
    });
    var changed = Object.keys(brandEdits).some(function (k) { return /^\/colors\//.test(k); });
    if (!b.palette || !changed) return;
    Object.keys(b.palette).forEach(function (token) {
      var v = b.palette[token];
      if (typeof v !== "string" || !/^#[0-9a-fA-F]{6}$/.test(v)) return;
      var name = "--hl-" + kebab(token);
      root.style.setProperty(name, v);
      ui.brandVars.push(name);
    });
  }

  /* The logo, as the draft leaves it, in the header's and footer's home link. The link's own words and label are kept and put back exactly. */
  var LOGO_HEIGHTS = { header: 40, footer: 36 };
  /* Only the link the site marks as its logo (data-hl-logo holds its label, with {name} for the description or the business name). */
  function logoLinks() {
    return ["header", "footer"].map(function (part) {
      var a = document.querySelector(part + " a[data-hl-logo]");
      return a ? { part: part, a: a } : null;
    }).filter(Boolean);
  }
  function logoLabel(a, name) {
    var pattern = a.getAttribute("data-hl-logo") || "{name}";
    return pattern.indexOf("{name}") === -1 ? name : pattern.replace("{name}", name);
  }
  function logoKept() {
    if (ui.logoKept) return ui.logoKept;
    ui.logoKept = logoLinks().map(function (l) {
      return { part: l.part, a: l.a, kids: Array.prototype.map.call(l.a.childNodes, function (n) { return n.cloneNode(true); }), label: l.a.getAttribute("aria-label"), shown: false };
    });
    return ui.logoKept;
  }
  /* The business name: the home link's words when it shows no logo, otherwise the page's own site name. */
  function businessName() {
    var kept = logoKept();
    for (var i = 0; i < kept.length; i++) {
      if (kept[i].kids.some(function (n) { return n.nodeType === 1 && n.tagName === "IMG"; })) continue;
      var text = kept[i].kids.map(function (n) { return n.textContent; }).join("").trim();
      if (text) return text;
    }
    var meta = document.querySelector('meta[property="og:site_name"]');
    return meta && meta.getAttribute("content") ? meta.getAttribute("content") : "";
  }
  function paintLogo() {
    var changed = !!brandEdits["/logo"] || !!brandPubs["/logo"];
    var want = changed && !showBefore && st && st.brand;
    if (!want && !ui.logoKept) return;
    var logo = want ? (brandEdits["/logo"] || brandPubs["/logo"]).value : undefined;
    logoKept().forEach(function (k) {
      if (!k.a.isConnected) return;
      if (!want) {
        if (!k.shown) return;
        clear(k.a);
        k.kids.forEach(function (n) { k.a.appendChild(n.cloneNode(true)); });
        if (k.label === null) k.a.removeAttribute("aria-label");
        else k.a.setAttribute("aria-label", k.label);
        k.shown = false;
        /* A name edited in the draft is drawn again by its own mark. */
        slots.forEach(function (s) { if (s.node === k.a) { s.painted = true; paint(s); } });
        return;
      }
      clear(k.a);
      if (logo && typeof logo === "object") {
        var img = el("img", "");
        img.setAttribute("alt", "");
        img.setAttribute("src", previewUrl(String(logo.src)));
        img.setAttribute("height", String(LOGO_HEIGHTS[k.part]));
        img.style.height = LOGO_HEIGHTS[k.part] + "px";
        img.style.width = "auto";
        k.a.appendChild(img);
        k.a.setAttribute("aria-label", logoLabel(k.a, String(logo.alt)));
      } else {
        var name = businessName();
        k.a.appendChild(document.createTextNode(name));
        k.a.setAttribute("aria-label", logoLabel(k.a, name));
      }
      k.shown = true;
    });
  }
  /* A saved change glows once, so the owner sees where it landed. */
  function pop(node) {
    if (!node || reduced()) return;
    node.removeAttribute("data-hl-pop");
    void node.offsetWidth;
    node.setAttribute("data-hl-pop", "");
    window.setTimeout(function () { node.removeAttribute("data-hl-pop"); }, 800);
  }


  /* ---------- show what changed (build 10, A1) ---------- */
  /* An ask (a prepared sample in the demo, any ask on a real site) shows where it changes things: the page scrolls to the first one and
     outlines it, the change appears (old words fade to new in about a second), then a note says what changed, with Undo; with several
     changes it has Next change, across pages (the steps wait in this tab's sessionStorage). Tapped changes never come through here. */
  var TOUR_KEY = "hl-edit-tour";
  var TOUR_MAX = 40;
  var tour = null;
  function tourWait(ms) {
    return new Promise(function (resolve) { window.setTimeout(resolve, ms); });
  }
  function tourNode(t) {
    if (!t || t.page !== pagePath) return null;
    if (t.pointer) { var on = foundNode(t.pointer); if (on || !t.section) return on; }
    if (t.section) return wrapOf(String(t.section));
    return null;
  }
  /* ---------- the place where something stood ---------- */

  function isStrip(n) { return n.hasAttribute("data-hl-strip") || !!n.querySelector(":scope > [data-hl-strip]"); }
  function shownBeside(node, way) {
    var n = node[way];
    while (n && (!isShowable(n) || isStrip(n))) n = n[way];
    return n;
  }
  /* Read before a thing goes: itself and what stands beside it. key: a section's own. */
  function stoodAt(node, key) {
    return node && isShowable(node) ? { node: node, key: key, next: shownBeside(node, "nextElementSibling"), prev: shownBeside(node, "previousElementSibling") } : null;
  }
  /* The same for what an ask names: the section, and each item in it. */
  function stoodOf(t) {
    var wrap = t.section && t.page === pagePath ? wrapOf(String(t.section)) : null;
    if (!wrap || t.pointer) return [];
    var out = [stoodAt(wrap, String(t.section))];
    var part = { key: String(t.section), wrap: wrap };
    listsOf(t.section).forEach(function (l) {
      var els = itemEls(wrap, l.pointer).els;
      Object.keys(els).forEach(function (k) { var one = stoodAt(els[k], ""); if (one) one.part = part; out.push(one); });
    });
    return out.filter(function (w) { return !!w; });
  }
  /* The one of them that has gone from the page since. */
  function goneOf(stood) {
    return (stood || []).filter(function (w) {
      if (!w || isShowable(w.node)) return false;
      /* A part that was drawn again (another design of a new one) has not gone, and nor has what was in it. */
      var now = w.key ? wrapOf(w.key) : w.part ? wrapOf(w.part.key) : null;
      return !(now && now !== (w.key ? w.node : w.part.wrap) && isShowable(now));
    })[0] || null;
  }
  /* A thing taken out or hidden: its place comes near the top of the screen, with its strip where it left one, and what stands there now. */
  function showPlace(was) {
    var before = was.node.isConnected ? was.node.previousElementSibling : null;
    var strip = was.key && lay.bars[was.key] ? lay.bars[was.key].host : before && isStrip(before) && isShowable(before) ? before : null;
    var here = strip || (was.next && was.next.isConnected && isShowable(was.next) ? was.next : null);
    var n = here || was.prev;
    if (!n || !isShowable(n)) return;
    var top = topCover(n) + 16;
    var r = n.getBoundingClientRect();
    /* It was the last: the end of what is above it. */
    var by = here ? r.top - top : r.bottom - top - Math.min(r.height, (pageEnd() - top) * 0.4);
    glide(by);
  }
  function glide(by) {
    ui.gliding = reduced() ? 0 : Date.now() + 900;
    window.scrollBy({ top: by, behavior: reduced() ? "instant" : "smooth" });
  }
  /* The same after a tap: once the sheet has stepped back over its history entry. */
  function showGone(was) {
    if (!goneOf([was])) return;
    var presses = ui.presses;
    /* A new press first: the page stays still under it. */
    afterPop(function () { if (ui.presses === presses) showPlace(was); });
  }
  function tourSlot(t) {
    if (!t || !t.pointer || t.page !== pagePath) return null;
    for (var i = 0; i < slots.length; i++) if (slots[i].full === t.pointer && slots[i].node.isConnected && slots[i].field.kind === "text") return slots[i];
    return null;
  }
  function tourFind(t) {
    return t.pointer ? t.pointer : t.section ? "section:" + t.section : "";
  }
  function tourSave() {
    try { window.sessionStorage.setItem(TOUR_KEY, JSON.stringify({ targets: tour.targets, i: tour.i, extra: tour.extra, at: tour.at })); } catch (e) { /* no storage: the tour ends on this page */ }
  }
  function tourEnd() {
    if (tour && tour.note) { tour.note.remove(); fitBody(); }
    clearFound();
    try { window.sessionStorage.removeItem(TOUR_KEY); } catch (e) { /* no storage */ }
    tour = null;
  }
  /* The note is answered: the keyboard goes on from the thing that changed, or from the bar. */
  function tourDone() {
    var node = tour ? tourNode(tour.targets[tour.i]) : null;
    tourEnd();
    say("");
    var to = node && isShowable(node) ? stopOf(node) : null;
    if (to && to.matches("a[href],button,[tabindex]")) to.focus({ preventScroll: true });
    if (!to || focusLost()) toBar();
  }
  /* The ask's changes are not there any more (taken back elsewhere, thrown away, published): the note has nothing left to say. */
  function tourOver() {
    if (!tour || tour.own) return;
    tourEnd();
    if (focusLost()) toBar();
  }
  /* The old words fade out, the new fade in: opacity only, on the element, inline. */
  function tourFade(node, slot, before) {
    if (reduced() || !node) return Promise.resolve();
    node.style.transition = "none";
    node.style.opacity = "1";
    var swap = slot && typeof before === "string" && before !== shown(slot);
    if (swap) renderText(node, visible(slot, before));
    else node.style.opacity = "0.15";
    void node.offsetWidth;
    node.style.transition = "opacity 450ms ease";
    var done = function () { node.style.transition = ""; node.style.opacity = ""; };
    if (!swap) {
      node.style.opacity = "1";
      return tourWait(500).then(done);
    }
    node.style.opacity = "0";
    return tourWait(450).then(function () {
      var now = shown(slot);
      if (same(now, slot.field.value)) restoreText(slot); else renderText(node, visible(slot, now));
      node.style.opacity = "1";
      return tourWait(450);
    }).then(done);
  }
  function tourScroll(node) {
    if (node && node.scrollIntoView) node.scrollIntoView({ block: "center", behavior: reduced() ? "auto" : "smooth" });
  }
  /* The tour's note: what changed, with Undo, Next change (when there is more) and any choices the ask brought. */
  function tourNote(refocus) {
    if (!tour) return;
    var t = tour.targets[tour.i];
    var many = tour.targets.length > 1;
    var fresh = !tour.note;
    if (fresh) {
      tour.note = el("div", "tournote");
      tour.note.setAttribute("role", "region");
      tour.note.setAttribute("aria-label", "What changed");
      tour.line = el("p", "lab");
      tour.line.setAttribute("role", "status");
      tour.line.setAttribute("aria-live", "polite");
      tour.note.appendChild(tour.line);
      tour.acts = el("div", "row");
      tour.note.appendChild(tour.acts);
      tour.why = el("p", "why");
      tour.why.id = "hl-tour-why";
      tour.why.hidden = true;
      tour.note.appendChild(tour.why);
      ui.root.appendChild(tour.note);
    }
    clear(tour.acts);
    /* The answer's own first line, as the chat has it; with several stops, which one this is. */
    var stop = many ? tour.i + 1 + " of " + tour.targets.length + ": " + t.label : "";
    var own = tour.extra && tour.extra.said && tour.i === 0 ? tour.extra.said : "";
    var says = [own, stop || (own ? "" : "Changed: " + t.label), t.also || ""].filter(Boolean).map(function (x) { return /[.!?]$/.test(x) ? x : x + "."; }).join(" ");
    if (!fresh) tourSays(says);
    /* A line that arrives with its words in it is not read out: a new note's words come a moment after it. */
    else window.setTimeout(function () { if (tour && tour.targets[tour.i] === t && tour.line && tour.line.textContent === "") { tourSays(says); fitBody(); } }, 50);
    tourChoicesFor(tour.extra).forEach(function (c) {
      tour.acts.appendChild(button(c.label, "primary", function () { c.run(tourSays); }));
    });
    if (many && tour.i < tour.targets.length - 1) {
      var next = button("Next change (" + (tour.i + 2) + " of " + tour.targets.length + ")", "", function () { tourShow(tour.i + 1, true); });
      tour.acts.appendChild(next);
    }
    var back = button("Undo", "", function () { tourUndo(); });
    tour.acts.appendChild(back);
    tour.takes = Array.prototype.filter.call(tour.acts.querySelectorAll("button"), function (b) { return b === back || b.textContent === "Drop it"; });
    if (tour.extra && tour.extra.chat) {
      var see = button("See chat", "", function () { tourEnd(); chatSee(); });
      see.setAttribute("data-act", "see-chat");
      tour.acts.appendChild(see);
    }
    var fin = button("Done", "", tourDone);
    tour.acts.appendChild(fin);
    fitBody();
    /* The button that was pressed is gone: the keyboard stays on the note, on the next step or, at the end, on Done. */
    if (refocus && !session && !sh.open) (next || fin).focus({ preventScroll: true });
    tourPaint();
  }
  /* Why the note's Undo and Drop it cannot take anything back right now; "" when they can. */
  function tourBlocked() {
    if (session) return "Finish the words you are typing first.";
    if (lay.busy || ui.stepping) return BUSY_WORDS;
    return st && st.history && st.history.undo ? "" : "There is nothing to undo.";
  }
  /* Both are off, with the reason under them, for as long as the editor cannot take a step back. */
  function tourPaint() {
    if (!tour || !tour.note || !tour.takes) return;
    if (st && !(st.history && st.history.undo) && !session && !lay.busy && !ui.stepping && !tour.own) { tourOver(); return; }
    var why = tourBlocked();
    tour.takes.forEach(function (b) {
      if (why) { b.setAttribute("aria-disabled", "true"); b.setAttribute("aria-describedby", tour.why.id); }
      else { b.removeAttribute("aria-disabled"); b.removeAttribute("aria-describedby"); }
    });
    if (tour.why.textContent === why) return;
    tour.why.textContent = why;
    tour.why.hidden = why === "";
    fitBody();
  }
  function tourSays(text) {
    if (tour && tour.line) tour.line.textContent = text;
  }
  function tourUndo() {
    var was = tour;
    if (!was) return;
    var why = tourBlocked();
    if (why) { tourPaint(); announce(why); return; }
    was.own = true;
    /* The step may leave this page, so the tour is not kept for the next one; the note stays until the step is back. */
    try { window.sessionStorage.removeItem(TOUR_KEY); } catch (e) { /* no storage */ }
    stepHistory("undo").then(function (r) {
      if (tour !== was) return;
      was.own = false;
      if (r.ok || !r.message) { tourEnd(); if (focusLost()) afterStep(null); return; }
      tourSave();
      tourSays(r.message);
      tourPaint();
    });
    tourPaint();
  }
  /* Shows target i: its page (leaving this one when it is elsewhere), the outline, the fade and the note. */
  function tourShow(i, fromUser) {
    if (!tour) return Promise.resolve();
    var t = tour.targets[i];
    if (!t) { tourEnd(); return Promise.resolve(); }
    tour.i = i;
    if (t.page !== pagePath) {
      var isNew = ((st && st.newPages) || []).some(function (p) { return p.path === t.page; });
      if (tour.note) { tour.note.remove(); tour.note = null; }
      if (lay.inPlace && isNew) return Promise.resolve(gotoNewPage(t.page)).then(function () { return tourShow(i); });
      tourSave();
      leaveTo(pageHref(t.page));
      return new Promise(function () { /* the page is leaving */ });
    }
    tourSave();
    var node = tourNode(t);
    var slot = tourSlot(t);
    /* Taken out or hidden, there is nothing to outline: the place where it stood. */
    var gone = goneOf(tour.stood ? tour.stood[i] : null);
    if (gone) { clearFound(); showPlace(gone); node = null; }
    else if (node) showFound(tourFind(t));
    if ((gone || node) && tour.note) tour.note.hidden = true;
    var before = tour.before ? tour.before[t.pointer || ""] : undefined;
    return tourWait(node || gone ? 350 : 0).then(function () { return node ? tourFade(node, slot, before) : null; }).then(function () {
      if (!tour) return;
      if (tour.note) tour.note.hidden = false;
      tourNote(fromUser);
      /* The note is the one thing read out: the bar's own status line speaks nothing here. */
    });
  }
  /* Plays an ask's changes: the first target is scrolled to and outlined before anything changes, apply makes the change (it returns a promise), then each target is shown. */
  function tourPlay(targets, apply, extra) {
    var list = (targets || []).filter(function (t) { return t && typeof t.page === "string" && (t.pointer || t.section || t.label); }).slice(0, TOUR_MAX);
    if (tour) tourEnd();
    if (list.length === 0) return Promise.resolve(apply());
    tour = { targets: list, i: 0, extra: extra || null, before: {}, note: null, line: null, acts: null };
    tour.stood = list.map(stoodOf);
    list.forEach(function (t) {
      var slot = tourSlot(t);
      if (slot) tour.before[t.pointer] = shown(slot);
    });
    var first = tourNode(list[0]);
    var lead = !first ? Promise.resolve() : new Promise(function (seen) {
      afterPop(function () { showFound(tourFind(list[0])); seen(); });
    }).then(function () { return tourWait(reduced() ? 400 : 700); });
    return lead.then(function () { return apply(); }).then(function () {
      if (tour) tour.at = tourStep();
      return tourShow(0);
    });
  }
  /* The step the bar's Undo would take now. */
  function tourStep() {
    return (st && st.history && st.history.undoAt) || "";
  }
  /* A tour waiting in this tab (another page's change) picks up where it left off. */
  function tourResume() {
    var saved = null;
    try { saved = JSON.parse(window.sessionStorage.getItem(TOUR_KEY) || "null"); } catch (e) { saved = null; }
    if (!saved || !Array.isArray(saved.targets) || typeof saved.i !== "number" || !saved.targets[saved.i] || saved.targets[saved.i].page !== pagePath) return;
    tour = { targets: saved.targets, i: saved.i, extra: null, before: {}, note: null, line: null, acts: null, at: typeof saved.at === "string" ? saved.at : "" };
    tour.extra = saved.extra && typeof saved.extra === "object" ? saved.extra : null;
    /* The page was left with Next change under the keyboard: it is on the note again, and the note is read out. */
    tourShow(saved.i, true);
  }
  /* New, on the events list an ask built: the sheet opens on that section's New screen, where Add an event is. */
  function tourAddEvents() {
    var found = null;
    ((st && st.collections) || []).forEach(function (c) { if (c.kind === "events" && !found) found = c; });
    var wrap = found ? wrapOf(String(found.block)) : null;
    if (!wrap) { say("The events list isn't on this page."); return; }
    openSheet(sectionCtx(wrap, String(found.block)));
    newView(sh.ctx);
  }
  /* The part an ask left for a person: the one request screen, in a sheet of its own, holding that part's words. */
  function tourSend(wordsLeft, send) {
    openSheet({ node: ui.changesBtn, mark: null, kind: "page", slot: null, heading: PERSON, note: "", sectionKey: null, sectionName: "", href: "", bare: true });
    sendView(sh.ctx, "", wordsLeft, send);
  }
  /* What an ask offers after its changes (data only, kept with the tour): the ask box and the demo each fill this in. */
  var tourChoicesFor = function () { return []; };

  function addSlot(node, field, full, target, ptr) {
    var slot = { node: node, field: field, full: full, target: target, ptr: ptr, orig: null, painted: false, arrow: field.kind === "text" ? node.getAttribute("data-hl-arrow") || "" : "", hrefOrig: null, lookOrig: null, lookSet: false, lookClass: "" };
    if (field.kind === "text" && /\/label$/.test(String(ptr))) {
      var anchor = node.closest("a[href]");
      if (anchor) {
        slot.hrefOrig = anchor.getAttribute("href");
        slot.lookOrig = anchor.getAttribute("data-hl-look");
        slot.lookSet = anchor.hasAttribute("data-hl-look-set");
        slot.lookClass = anchor.className;
      }
    }
    if (field.kind === "text") formatBox(node, field);
    if (field.kind !== "image") slot.orig = Array.prototype.map.call(node.childNodes, function (child) { return child.cloneNode(true); });
    slots.push(slot);
    if (field.kind === "text") makeEditable(slot);
    else if (field.kind === "image") makePhotoSlot(slot);
    else makeDaySlot(slot);
  }
  /* A field inside a [data-hl-doc] belongs to that document (header and footer included); any other belongs to its block on the page. */
  function collect() {
    slots = slots.filter(function (s) { return s.node.isConnected; });
    var have = slots.map(function (s) { return s.node; });
    var byKey = {};
    if (st.page) {
      st.page.blocks.forEach(function (b) {
        b.fields.forEach(function (f) { byKey[b.index + "|" + b.type + "|" + f.pointer] = f; });
      });
    }
    /* A list item the owner added: its fields come with the list (their pointers are the page's own, "/blocks/<n>/content/items/@1/question"). */
    var typeOf = {};
    if (st.page) st.page.blocks.forEach(function (b) { typeOf[b.index] = b.type; });
    (st.lists || []).forEach(function (l) {
      l.added.forEach(function (a) {
        a.fields.forEach(function (f) { byKey[l.block + "|" + typeOf[l.block] + "|" + f.pointer.replace(/^\/blocks\/(?:\d+|@[a-z0-9]{6})\/content/, "")] = f; });
      });
    });
    var docFields = {};
    (st.docs || []).forEach(function (d) {
      d.fields.forEach(function (f) { docFields[d.key + "|" + f.pointer] = f; });
    });
    document.querySelectorAll("[data-hl-f]").forEach(function (node) {
      if (have.indexOf(node) >= 0) return;
      var pointer = node.getAttribute("data-hl-f");
      var doc = node.closest("[data-hl-doc]");
      if (doc) {
        var key = doc.getAttribute("data-hl-doc");
        var df = docFields[key + "|" + pointer];
        if (df) addSlot(node, df, key + pointer, key, pointer);
        return;
      }
      var wrap = pageEl ? node.closest("[data-hl-b]") : null;
      if (!wrap || !pageEl.contains(wrap)) return;
      var index = wrap.getAttribute("data-hl-b");
      var field = byKey[index + "|" + wrap.getAttribute("data-block") + "|" + pointer];
      if (!field) return;
      /* A new section is drawn from its example; show the words the draft holds for it. */
      if (index.charAt(0) !== "@" && field.kind === "text" && /^\/[^\/]+\/@\d+(\/|$)/.test(pointer) && typeof field.value === "string") {
        formatBox(node, field);
        var arrow2 = node.getAttribute("data-hl-arrow") || "";
        if (field.value === "") clear(node);
        else renderText(node, arrow2 ? field.value.slice(0, -1).trimEnd() : field.value);
      }
      if (index.charAt(0) === "@") fillNew(node, field);
      var full = "/blocks/" + index + "/content" + pointer;
      addSlot(node, field, full, pagePath, full);
    });
    tieLinks();
  }
  /* A new section's button, photo or words as the draft holds them: the example it is drawn from has its own. */
  function fillNew(node, field) {
    if (field.kind === "image") {
      var img = node.querySelector("img");
      if (img && field.value && typeof field.value === "object" && (img.getAttribute("src") !== field.value.src || img.getAttribute("alt") !== field.value.alt)) fillClone(node, field);
      return;
    }
    if (field.kind !== "text" || typeof field.value !== "string") return;
    formatBox(node, field);
    if (field.value !== "") fillClone(node, field);
    var a = field.href ? node.closest("a[href]") : null;
    if (!a) return;
    a.setAttribute("href", field.href);
    var look = field.style || "";
    var known = looks();
    if (look && known[look] && a.hasAttribute("data-hl-look")) { a.className = known[look]; a.setAttribute("data-hl-look", look); }
  }
  function docKeys() {
    var seen = {};
    var keys = [];
    /* A catalog piece the owner is working on (a draft or hidden one has no card on the page) is asked for by name. */
    Object.keys(PIECE_KEYS).forEach(function (key) { seen[key] = true; keys.push(key); });
    document.querySelectorAll("[data-hl-doc]").forEach(function (node) {
      var key = node.getAttribute("data-hl-doc");
      if (key && !seen[key] && keys.length < 20) { seen[key] = true; keys.push(key); }
    });
    return keys;
  }
  /* The edits this page shows: those on the page itself and on the documents the server listed for it. */
  function editKey(e, known) {
    if (e.page === pagePath) return e.pointer;
    return known[e.page] ? e.page + e.pointer : null;
  }
  /* On a made-up site's page: no business details, hours or announcement of this site to open, no job that leads to them, and no sentence read as this site's day off. */
  var SITE_SCREENS = ["closure", "hours", "announcement", "contact", "social", "areas", "style"];
  function ownPageOnly() {
    st.business = null;
    if (Array.isArray(st.jobs)) st.jobs = st.jobs.filter(function (job) { return SITE_SCREENS.indexOf(job.go.screen) < 0; });
  }
  function ingest(res) {
    if (st) ["docs", "layout", "newPage", "newPages", "pages", "menu", "meta", "brand", "lists", "collections", "items", "can", "uploads", "business", "showsHours", "google", "jobs", "linkTo", "noButtons", "menuPages"].forEach(function (k) { if (res[k] === undefined) res[k] = st[k]; });
    if (st && st.draft && res.draft && res.draft.changes === undefined) res.draft.changes = st.draft.changes;
    st = res;
    /* While a published change is stopped, sections wait for another reason, and the answer says it. */
    FROZEN = (res.change && res.change.waiting) || FROZEN_GOING;
    if (OWN_PAGE) ownPageOnly();
    edits = {};
    pubs = {};
    brandEdits = {};
    brandPubs = {};
    var known = {};
    (res.docs || []).forEach(function (d) { known[d.key] = true; });
    res.draft.edits.forEach(function (e) {
      var k = editKey(e, known);
      if (k !== null) edits[k] = e;
      if (e.page === "settings:brand") brandEdits[e.pointer] = e;
    });
    if (res.draft.published) res.draft.published.edits.forEach(function (e) {
      var k = editKey(e, known);
      if (k !== null) pubs[k] = e;
      if (e.page === "settings:brand") brandPubs[e.pointer] = e;
    });
  }

  /* ---------- the bar and the shadow root ---------- */

  function css() {
    var A = C.acc;
    return [
      "*{box-sizing:border-box}",
      "button{font:600 16px/1.2 system-ui,sans-serif;min-height:44px;min-width:44px;padding:8px 14px;border-radius:12px;border:1px solid " + C.edge + ";background:" + C.white + ";color:" + C.ink + ";cursor:pointer;transition:transform 120ms ease,background-color 120ms ease}",
      "button:active{transform:scale(.97);filter:brightness(.92)}",
      "button.primary{background:" + A + ";border-color:" + A + ";color:" + C.white + "}",
      "button.primary:hover{background:" + C.acc2 + "}",
      "button[aria-pressed=true]{background:" + C.ink + ";color:" + C.white + "}",
      "button:disabled{opacity:.6;cursor:default}",
      "button[aria-disabled=true]{opacity:.65;cursor:default}",
      "button[aria-current=page]{opacity:1}",
      "button:focus-visible,input:focus-visible,textarea:focus-visible,summary:focus-visible,a:focus-visible{outline:3px solid " + A + ";outline-offset:3px}",
      "[hidden]{display:none!important}",
      ".skipbar:not(:focus){position:absolute;width:1px;height:1px;min-width:0;min-height:0;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);border:0}",
      ".skipbar:focus{position:fixed;top:8px;left:8px;width:max-content}",
      ".sr,.endline:empty,.err:empty,.ol:empty,.bar .going:empty,.linestatus:empty{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}",
      ".bar{position:fixed;left:0;right:0;bottom:0;z-index:2147483000;background:" + C.white + ";color:" + C.ink + ";border-top:2px solid " + A + ";padding:8px 12px calc(8px + env(safe-area-inset-bottom));font:16px/1.4 system-ui,sans-serif}",
      /* Beside the open chat the bar is a part of its dialog, so it works with the keyboard too; as a popover it still stands under the page. */
      ".bar[popover]{inset:auto 24rem 0 0;width:auto;height:auto;margin:0;border-width:2px 0 0;overflow:visible}",
      /* One line at a time above the bar, for what just happened. fitBody gives it its room. */
      ".over{position:absolute;left:0;right:0;bottom:100%;display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:0 8px 8px;pointer-events:none}",
      ".ol{pointer-events:auto;display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;max-width:100%;margin:0;padding:6px 12px;border:1px solid " + C.edge + ";border-radius:12px;background:" + C.white + ";color:" + C.ink + ";box-shadow:0 2px 10px rgba(31,27,45,.25)}",
      "p.ol{display:block}",
      "p.ol.err{margin:0;border-color:" + C.warn + "}",
      ".ol p{margin:0}",
      ".bar .note{min-width:0}",
      ".bar .last{margin-left:auto}",
      ".bar .ends{display:flex;gap:8px}",
      ".bar button{white-space:nowrap}",
      ".bar .going{flex:1 1 100%}",
      ".listacts{margin:12px 0 0}",
      ".listacts button{display:flex;width:100%;margin:0 0 6px;border-color:" + C.line + "}",
      ".row{display:flex;flex-wrap:wrap;align-items:center;gap:8px}",
      ".hbtn{max-width:min(24rem,100%);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".grow{flex:1 1 12rem;min-width:0}",
      ".title{font-weight:700}",
      ".note{color:" + C.muted + "}",
      ".err{color:" + C.warn + ";font-weight:600;margin:6px 0 0}",
      ".err:empty{margin:0}",
      ".err.note{color:" + C.ink + "}",
      ".err a{display:inline-flex;align-items:center;min-height:44px;color:inherit}",
      ".slot{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px}",
      ".tournote{position:fixed;left:8px;right:8px;z-index:2147482999;max-height:40vh;overflow:auto;padding:8px 12px;border:2px solid " + A + ";border-radius:12px;background:" + C.white + ";color:" + C.ink + ";box-shadow:0 2px 10px rgba(31,27,45,.3);font:16px/1.4 system-ui,sans-serif}",
      ".tournote .lab{margin:0 0 6px;font-weight:600}",
      ".hintring{position:absolute;z-index:2147482996;box-sizing:border-box;pointer-events:none;border:3px solid " + A + ";border-radius:12px;box-shadow:0 0 0 2px " + C.white + ";animation:hl-ring 1s ease-out 2}",
      ".hintring[hidden]{display:none}",
      ".hintlabel{position:absolute;right:10px;bottom:100%;margin-bottom:-4px;padding:3px 12px;border-radius:999px;background:" + A + ";color:" + C.white + ";font:600 15px/1.3 system-ui,sans-serif;white-space:nowrap}",
      ".hintring.below .hintlabel{bottom:auto;top:100%;margin:-4px 0 0}",
      ".hintring.left .hintlabel{right:auto;left:10px}",
      ".hintring.alone .hintlabel{visibility:hidden}",
      "@keyframes hl-ring{0%{box-shadow:0 0 0 2px " + C.white + ",0 0 0 2px rgba(109,40,217,.7)}100%{box-shadow:0 0 0 2px " + C.white + ",0 0 0 18px rgba(109,40,217,0)}}",
      ".burst{position:fixed;z-index:2147483001;width:0;height:0;pointer-events:none}",
      ".burst i{position:absolute;left:0;top:0;width:8px;height:8px;border-radius:50%;background:" + A + ";opacity:0;animation:hl-dot 900ms ease-out}",
      ".burst i:nth-child(even){background:" + C.good + "}",
      "@keyframes hl-dot{0%{opacity:1;transform:translate(0,0)}100%{opacity:0;transform:translate(var(--dx),var(--dy))}}",
      ".tb{position:absolute;width:max-content;z-index:2147482999;display:flex;flex-wrap:wrap;align-items:center;gap:8px;max-width:calc(100vw - 16px);background:" + C.white + ";color:" + C.ink + ";border:2px solid " + A + ";border-radius:16px;padding:8px;font:16px/1.4 system-ui,sans-serif;box-shadow:0 2px 10px rgba(31,27,45,.25)}",
      ".tb.dock{position:fixed;left:8px;right:8px;width:auto}",
      ".tb .err{flex:1 1 100%;margin:0}",
      /* The quiet mark of a section: out of sight and out of the way of taps until the keyboard reaches it. */
      ".qm{position:absolute;top:8px;left:8px;z-index:2147482998;width:1px;height:1px;min-width:0;min-height:0;padding:0;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0;opacity:0}",
      ".qm:focus-visible{width:auto;height:auto;min-width:44px;min-height:44px;padding:8px 14px;margin:0;overflow:visible;clip:auto;opacity:1;border:2px solid " + C.white + ";border-radius:999px;background:" + A + ";color:" + C.white + ";box-shadow:0 2px 10px rgba(31,27,45,.35)}",
      ".otag{position:absolute;z-index:2147482997;pointer-events:none;padding:4px 10px;border-radius:999px;background:" + A + ";color:" + C.white + ";font:600 14px/1.2 system-ui,sans-serif}",
      "dialog.m{max-width:min(40rem,calc(100vw - 24px));width:100%;max-height:calc(100vh - 24px);overflow:auto;border:2px solid " + A + ";border-radius:16px;padding:20px;background:" + C.white + ";color:" + C.ink + ";font:16px/1.5 system-ui,sans-serif}",
      "dialog.m::backdrop{background:rgba(31,27,45,.5)}",
      "h2{font-size:1.25rem;line-height:1.3;margin:0 0 12px}",
      "pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:50vh;overflow:auto;background:" + C.soft + ";border:1px solid " + C.line + ";padding:12px;border-radius:12px;font:14px/1.5 ui-monospace,monospace}",
      "textarea{width:100%;min-height:5rem;font:inherit;padding:8px;border:1px solid " + C.edge + ";border-radius:12px;color:" + C.ink + ";background:" + C.white + "}",
      /* A box you cannot type in looks it: grey, with the words still dark enough to read (the demo's greyed ask box, a say-back waiting). */
      "textarea:disabled,textarea[readonly]{background:" + C.line + ";border-style:dashed;color:" + C.muted + ";cursor:not-allowed}",
      "fieldset{border:1px solid " + C.line + ";border-radius:12px;margin:12px 0;padding:8px 12px}",
      "label.opt{display:inline-flex;align-items:center;gap:6px;min-height:44px;margin-right:12px}",
      "input[type=radio]{width:20px;height:20px}",
      "img.prev{display:block;max-width:100%;max-height:14rem;border-radius:12px;margin-bottom:12px}",
      ".help{color:" + C.muted + ";font-size:.9375rem;margin:4px 0}",
      ".acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}",
      "a{color:" + A + ";display:inline-flex;align-items:center;min-height:44px;padding:0 6px;font-weight:600}",
      "label.fld{display:block;font-weight:600;margin:12px 0 4px}",
      "legend.fld{font-weight:600;padding:0 4px}",
      "h3.part{font-size:1.0625rem;line-height:1.3;margin:14px 0 4px}",
      "input[type=time],input[type=date]{min-height:44px;font:inherit;padding:8px;border:1px solid " + C.edge + ";border-radius:12px;color:" + C.ink + ";background:" + C.white + "}",
      "input[type=tel],input[type=email],input[type=url],input[type=text]{width:100%;min-height:44px;font:inherit;padding:8px;border:1px solid " + C.edge + ";border-radius:12px;color:" + C.ink + ";background:" + C.white + "}",
      "input[type=checkbox]{width:20px;height:20px}",
      ".sbar{background:" + C.soft + ";color:" + C.ink + ";border:2px solid " + C.line + ";border-radius:16px;margin:8px 12px;padding:8px 12px;font:16px/1.4 system-ui,sans-serif}",
      ".sbar.fresh{border-style:dashed;border-color:" + A + "}",
      ".sbar.fresh .npname{width:fit-content;max-width:100%;margin:6px 4px 14px;font-size:1.125rem;font-weight:700;overflow-wrap:anywhere;border-radius:4px}",
      ".sbar.fresh .npname:focus{outline:3px solid " + A + ";outline-offset:3px}",
      ".sbar.gone{border-style:dashed;border-color:" + C.warn + "}",
      ".sbar.thin{border-style:dotted;margin:4px 12px;padding:2px 12px}",
      ".lab{font-weight:700}",
      ".lab:focus{outline:3px solid " + A + ";outline-offset:2px}",
      ".tag{color:" + C.muted + ";font-weight:600}",
      ".why{margin:2px 0 8px;padding:0 4px;font-size:.9375rem;color:" + C.muted + "}",
      ".picks{list-style:none;margin:0;padding:0;display:grid;gap:12px}",
      "button.pick{display:grid;gap:6px;width:100%;text-align:left;padding:10px;font-weight:400}",
      ".ptitle{font-weight:700}",
      ".pdesc{color:" + C.muted + "}",
      ".pic{display:block;position:relative;overflow:hidden;height:150px;border:1px solid " + C.line + ";border-radius:8px;background:" + C.white + "}",
      /* The sheet: one dialog from the bottom of the screen, at most about half of it (build 6). */
      "dialog.sheet{z-index:2147483002;position:fixed;inset:auto 0 0 0;margin:auto auto 0;width:min(36rem,100vw);max-width:100vw;max-height:60vh;max-height:min(calc(52dvh + 60px),700px);padding:0 0 env(safe-area-inset-bottom);border:0;border-radius:20px 20px 0 0;background:" + C.white + ";color:" + C.ink + ";font:16px/1.45 system-ui,sans-serif;box-shadow:0 -6px 30px rgba(31,27,45,.28);overflow:hidden;transform:translateY(100%);transition:transform 320ms cubic-bezier(.22,1.25,.36,1)}",
      "dialog.sheet[open]{display:flex;flex-direction:column}",
      ".peekbar{display:none}",
      "dialog.sheet.peek .stitle,dialog.sheet.peek .sbody,dialog.sheet.peek .askline{display:none}",
      "dialog.sheet.peek .peekbar{display:flex;align-items:center;gap:12px;padding:6px 16px 12px}",
      ".peektext{flex:1;min-width:0;margin:0;font-weight:600;overflow-wrap:anywhere}",
      "dialog.sheet.in{transform:none}",
      "dialog.sheet::backdrop{background:rgba(31,27,45,.12)}",
      ".shead{position:relative;flex:none;display:flex;align-items:center;gap:4px;min-height:60px;padding:16px 4px 0 16px;touch-action:none;cursor:grab}",
      /* The handle: a small bar to look at, a full-size button to press. It lies over the title's row, never over Back or Close. */
      "button.grab{position:absolute;left:50%;top:0;width:64px;height:44px;margin-left:-32px;padding:0;border:0;background:transparent;touch-action:none;cursor:grab}",
      "button.grab:active{transform:none;filter:none}",
      "button.grab:focus-visible{outline-offset:-3px}",
      ".grab::before{content:\"\";position:absolute;left:50%;top:6px;width:36px;height:5px;margin-left:-18px;border-radius:3px;background:" + C.edge + "}",
      ".shead h2{flex:0 1 auto;min-width:0;margin:0;font-size:1.125rem;line-height:1.25;overflow-wrap:anywhere}",
      ".sclose{flex:none;margin-left:auto;border-color:transparent;background:transparent;color:" + A + "}",
      "button.backbtn{flex:none;display:inline-flex;align-items:center;gap:2px;margin-left:-12px;padding:8px 10px 8px 6px;border-color:transparent;background:transparent;color:" + A + "}",
      ".stitle{flex:none;padding:0 16px}",
      ".ssub,.partsub{margin:0 0 4px;color:" + C.muted + "}",
      /* The ask box: one node, in the bar, at the foot of a sheet or in the words card. Its own width decides how it is laid out. */
      ".askline{flex:none;min-width:0;container-type:inline-size}",
      ".bar .askline{padding:0 0 8px}",
      "dialog.sheet .askline{padding:8px 16px;border-top:1px solid " + C.line + ";background:" + C.white + "}",
      "dialog.card .askline{margin:8px 0 0;padding:8px 0 0;border-top:1px solid " + C.line + "}",
      ".chiphead{display:flex;align-items:center;gap:4px;min-height:44px;color:" + C.ink + "}",
      ".chiptext{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:4px 12px;border-radius:14px;background:" + C.soft + ";font-size:.9375rem;font-weight:600}",
      "button.chipx{flex:none;display:inline-flex;align-items:center;justify-content:center;padding:0;border-color:transparent;background:transparent;color:" + C.acc2 + "}",
      ".linerow{display:flex;align-items:flex-end;gap:8px 6px}",
      ".askline textarea{flex:1 1 auto;width:auto;min-width:0;min-height:46px;height:46px;max-height:132px;padding:11px 12px;line-height:22px;border-radius:23px;resize:none;overflow-y:auto}",
      ".askline textarea::placeholder{white-space:nowrap;color:" + C.muted + ";opacity:1}",
      "button.mic{flex:none;display:inline-flex;align-items:center;justify-content:center;width:46px;height:46px;padding:0;border-color:transparent;border-radius:50%;background:transparent;color:" + C.acc2 + "}",
      "button.mic:hover{background:" + C.soft + "}",
      "button.mic[aria-pressed=true]{background:" + C.ink + ";color:" + C.white + ";border-color:" + C.ink + "}",
      ".linerow button.primary{flex:none;height:46px;border-radius:23px}",
      "@container (max-width:560px){.open .linerow{flex-wrap:wrap}.open textarea{order:-1;flex:1 1 100%}.open .linerow button.seechat,.open .linerow button.primary{margin-left:auto}.open .linerow button.seechat:not([hidden])+button.primary{margin-left:0}.open .linerow button.primary{padding-inline:22px}}",
      "@container (max-width:340px){.askline textarea{padding-inline:11px}.askline textarea::placeholder{font-size:.875rem}}",
      "@container (max-width:310px){.linerow{gap:8px 2px}.askline textarea{padding-inline:10px}.askline textarea::placeholder{font-size:.8125rem}.linerow button.primary{padding-inline:10px}}",
      ".linestatus{margin:0 0 6px;color:" + C.ink + "}",
      ".linenote:empty{display:none}",
      ".linenote{margin:6px 0 0;color:" + C.ink + "}",
      ".linecount{margin:2px 0 0;color:" + C.muted + ";font-size:.9375rem}",
      ".linecount:empty{display:none}",
      ".linephotos{display:flex;gap:8px;margin:0 0 8px;padding:3px;list-style:none;overflow-x:auto;overscroll-behavior-x:contain}",
      ".linephotos li{position:relative;flex:none;width:76px;height:76px;overflow:hidden;border-radius:12px;background:" + C.soft + ";border:1px solid " + C.line + "}",
      ".linephotos img,.lineblank{display:block;width:74px;height:74px;object-fit:cover}",
      ".linephotos li[data-state=sending] img{opacity:.55}",
      ".linewait{position:absolute;left:0;right:0;bottom:0;padding:2px 4px;background:" + C.white + ";color:" + C.ink + ";font-size:.8125rem;font-weight:600;text-align:center}",
      ".linephotos li[data-state=bad]{display:grid;grid-template-columns:74px minmax(0,1fr);gap:0 8px;width:min(20rem,calc(100cqw - 8px));height:auto;min-height:76px;padding-right:44px;border-color:" + C.warn + "}",
      ".linephotos li[data-state=bad] img,.linephotos li[data-state=bad] .lineblank{grid-row:1/3}",
      ".linewhy{margin:6px 0 0;font-size:.875rem;line-height:1.3;color:" + C.warn + ";font-weight:600}",
      ".linephotos .linkbtn{justify-self:start;padding:4px 0}",
      "button.lineout{position:absolute;top:0;right:0;width:44px;height:44px;padding:0;border:0;background:transparent;color:" + C.white + "}",
      "button.lineout svg{position:absolute;top:4px;right:4px;width:24px;height:24px;padding:4px;border-radius:50%;background:" + C.ink + "}",
      "button.lineout:focus-visible{outline-offset:-3px}",
      /* The keyboard is up for the box: what else its home holds waits until it is down. */
      ".bar.typing .row,dialog.sheet.typing .savebar,dialog.sheet.typing .lfoot,dialog.sheet.typing .ptools{display:none}",
      "button.seechat{flex:none;height:46px;border-radius:23px;padding-inline:12px;white-space:nowrap}",
      "@media (max-width:340px){.tournote button{padding-inline:9px}.shead{gap:0}.shead h2{overflow-wrap:normal}.shead button.backbtn{margin-left:-12px;padding-inline:4px 6px}.shead button.startover{padding-inline:4px}.shead button.sclose{padding-inline:8px}}",
      "@media (max-width:480px){.bar .row{gap:6px}.bar .row button{padding-inline:9px}.bar .row button.linkbtn{padding-inline:2px}.bar .row.full{gap:4px}.bar .row.full button{padding-inline:6px;font-size:.875rem}.bar .row.full button.linkbtn{padding-inline:2px}.bar .row.full .title,.bar .row:not(.full) .quiet{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}.askline.talk .seechat{padding-inline:9px;font-size:.9375rem}.askline.talk:not(.open) textarea{padding-inline:11px}.askline.talk:not(.open) textarea::placeholder{font-size:.875rem}}",
      "@media (min-width:900px){.bar{display:flex;align-items:flex-end;gap:16px}.bar .askline{flex:1 1 26rem;max-width:44rem;padding:0}.bar .row{flex:1 0 auto;min-height:46px}}",
      ".samples{margin:0 0 8px}",
      ".samples .cl{margin:0 0 4px}",
      ".samplerow{display:flex;flex-wrap:wrap;gap:8px;padding:2px 0 10px}",
      "button.samplechip{text-align:left;min-height:44px;margin:0;padding:8px 16px;border-radius:22px;font-size:.9375rem;line-height:1.35;font-weight:400;border-color:" + A + ";background:" + C.soft + ";color:" + C.acc2 + "}",
      /* Its own ground, so words for screen readers only are inside its scroll and the sheet itself never scrolls. */
      ".sbody{position:relative;flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;padding:6px 16px 12px;-webkit-overflow-scrolling:touch}",
      /* The handle's tap: a sheet with more than it shows grows (build 12). */
      "dialog.sheet.tall{max-height:85vh;max-height:85dvh}",
      /* The screen a tap opens is as tall as what it holds, in whatever font the owner's device has: only one taller than the screen scrolls. */
      "dialog.sheet.own{max-height:calc(100vh - 16px);max-height:calc(100dvh - 16px)}",
      ".pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:0 0 8px}",
      ".roomfor:not(:empty){margin-top:12px}",
      ".roomfor .waits{visibility:hidden}",
      ".pair .act:only-child{grid-column:1/-1}",
      ".pair button.act,.pair~button.act[data-act=add-buttons]{justify-content:center;text-align:center;margin:0}",
      "button.act.mid{justify-content:center;text-align:center}",
      "button.act.primary{background:" + A + ";border-color:" + A + ";color:" + C.white + "}",
      "button.big,button.act.big{display:block;width:100%;min-height:52px;margin:0 0 8px;font-size:1.0625rem;text-align:center}",
      ".quietrow{display:flex;justify-content:center;gap:8px;margin:4px 0 0;padding:4px 0 0;border-top:1px solid " + C.line + "}",
      "button.quietbtn{flex:0 1 auto;min-width:8rem;border-color:transparent;background:transparent;color:" + C.muted + ";font-weight:600}",
      ".tb .quietrow{margin:0;padding:0;border:0}",
      ".pframe{height:132px;max-width:100%;margin:0 auto 10px;overflow:hidden;border-radius:12px;background:" + C.soft + "}",
      ".pframe.small{height:40px;margin-bottom:4px}",
      ".pframe img{display:block;width:100%;height:100%;object-fit:cover}",
      ".stillfits{margin:0 0 8px}",
      ".stillfits p{margin:0;overflow-wrap:anywhere}",
      ".stillfits p:first-child{font-weight:600}",
      ".stillfits p.help{line-height:1.3}",
      ".sbody.slide>*{animation:hl-slide 220ms cubic-bezier(.22,1,.36,1) both}",
      "@keyframes hl-slide{from{opacity:0;transform:translateX(28px)}to{opacity:1;transform:none}}",
      ".snote{margin:2px 0 8px;color:" + C.ink + "}",
      "button.act{display:flex;align-items:center;justify-content:flex-start;width:100%;min-height:48px;margin:0 0 6px;text-align:left;border-color:" + C.line + ";background:" + C.white + "}",
      "button.act[aria-pressed=true]{background:" + C.soft + ";color:" + C.ink + ";border:2px solid " + A + "}",
      "button.act[aria-current=page]{background:" + C.soft + ";font-weight:700}",
      "button.act .tag{margin-left:auto;padding-left:8px}",
      "button.askrow{justify-content:center;border-color:" + A + ";color:" + C.acc2 + ";font-weight:600}",
      "button.tile{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;width:100%;min-height:64px;margin:0;padding:8px;border:0;border-radius:16px;color:" + C.white + ";font:700 1rem/1.2 system-ui,sans-serif;box-shadow:inset 0 0 0 2px " + C.white + "}",
      "button.tile:hover{filter:brightness(.94)}",
      "button.tile.hero{flex-direction:row;gap:12px;min-height:72px;margin:0 0 8px;font-size:1.25rem}",
      "button.tile svg{flex:none}",
      ".tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:0 0 8px}",
      ".looks{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:4px 0 8px}",
      "button.look{position:relative;display:flex;flex-direction:column;align-items:stretch;gap:2px;width:100%;min-height:44px;margin:0;padding:6px;border:2px solid " + C.edge + ";border-radius:12px;background:" + C.white + ";color:" + C.ink + ";text-align:left;font:400 .875rem/1.3 system-ui,sans-serif}",
      "button.look[aria-pressed=true]{border-color:" + C.ink + ";box-shadow:0 0 0 2px " + C.ink + "}",
      ".lookpic{display:flex;flex-direction:column;align-items:flex-start;gap:2px;height:88px;padding:8px;overflow:hidden;border-radius:8px;box-sizing:border-box}",
      ".lookpic .lk-eye{font-size:9px;font-weight:700;letter-spacing:.08em;text-transform:uppercase}",
      ".lookpic .lk-head{font-size:15px;font-weight:700;line-height:1.15}",
      ".lookpic .lk-head em{font-style:italic;font-weight:400}",
      ".lookpic .lk-para{font-size:10px;line-height:1.2}",
      ".lookpic .lk-go{margin:auto 0 2px 2px;padding:2px 8px;border-radius:6px;font-size:10px;font-weight:600;outline-offset:2px}",
      ".look .lk-vh{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}",
      ".look .lk-name{font-weight:700}",
      ".look .lk-fonts{color:" + C.muted + ";font-size:.8125rem}",
      ".look .lk-check{position:absolute;top:10px;right:10px;width:20px;height:20px;padding:2px;border-radius:50%;background:" + C.white + ";color:" + C.ink + "}",
      ".swatches{display:flex;flex-wrap:wrap;gap:8px;margin:4px 0 12px}",
      ".sub{font-weight:600;margin:10px 0 2px}",
      "button.swatch.hard{border-style:dashed}",
      "button.swatch svg{pointer-events:none}",
      "ul.tips{margin:4px 0 12px;padding-left:1.25rem}",
      "ul.tips li{margin:0 0 6px}",
      ".warnbox{display:flex;gap:8px;align-items:flex-start;margin:4px 0 12px;padding:8px 12px;border:2px solid " + C.warn + ";border-radius:12px;color:" + C.ink + ";background:" + C.white + "}",
      ".warnbox svg{flex:none;margin-top:2px;color:" + C.warn + "}",
      "img.logoprev{display:block;max-width:100%;max-height:5rem;margin:4px 0 12px;padding:8px;border:1px solid " + C.edge + ";border-radius:12px;background:" + C.white + "}",
      "button.swatch{width:44px;height:44px;min-width:44px;padding:0;border-radius:50%;border:2px solid " + C.edge + ";display:inline-flex;align-items:center;justify-content:center}",
      "button.swatch[aria-pressed=true]{border-color:" + C.ink + ";box-shadow:0 0 0 3px " + C.white + ",0 0 0 5px " + C.ink + "}",
      "input[type=color]{width:56px;height:44px;padding:2px;border:1px solid " + C.edge + ";border-radius:12px;background:" + C.white + "}",
      "input[type=url]{width:100%;min-height:44px;font:inherit;padding:8px;border:1px solid " + C.edge + ";border-radius:12px;color:" + C.ink + ";background:" + C.white + "}",
      ".grp{margin:0 0 8px}",
      ".chipgroup{margin:2px 0 8px}",
      ".cl{margin:0 0 4px;color:" + C.muted + ";font-size:.9375rem}",
      ".rl{margin:18px 0 2px;color:" + C.ink + ";font-size:1.0625rem;font-weight:700}",
      /* An even grid, never a wrapping row: the labels fit whatever font system-ui turns out to be on the owner's device. */
      ".chips{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}",
      ".chips.four{grid-template-columns:repeat(2,minmax(0,1fr))}",
      "button.chip{padding:8px 6px;border-radius:999px;white-space:nowrap;text-align:center;border-color:" + A + ";background:" + C.soft + ";color:" + C.acc2 + "}",
      ".choices{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0 0}",
      ".choices button.chip{white-space:normal;margin:0;padding-inline:14px}",
      ".quiet{margin:4px 0 8px;color:" + C.muted + "}",
      "button.opt2{display:block;width:100%;margin:0 0 8px;text-align:left;font-weight:400}",
      ".askstatus{margin:12px 0 0}",
      ".askstatus p{margin:0 0 6px}",
      ".askstatus ul{margin:0 0 6px;padding-left:1.25rem}",
      ".personbox{margin:4px 0 8px}",
      ".sayback{margin:12px 0 0}",
      ".sayback p{margin:0 0 6px}",
      ".sayback ul{margin:0 0 6px;padding-left:1.25rem}",
      /* The room above it keeps its outline whole when it is brought to the top of the sheet. */
      ".sayhead{font-weight:600;border-radius:8px}",
      ".sayhead:focus{outline:3px solid " + A + ";outline-offset:2px}",
      "button.linkbtn{min-height:44px;border:0;background:transparent;color:" + A + ";text-decoration:underline;padding:8px 6px;font-weight:600;border-radius:8px}",
      ".crows{list-style:none;margin:4px 0 8px;padding:0}",
      ".crow{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;padding:6px 0;border-bottom:1px solid " + C.line + "}",
      ".crow .ctext{flex:1 1 12rem;min-width:0;display:flex;flex-direction:column;align-items:flex-start;overflow-wrap:anywhere}",
      ".crow .cmain{font-weight:600;padding:4px 0}",
      ".crow a,.crow .ctext button{padding:0 6px 0 0;min-height:44px;text-align:left}",
      ".crow .cnote{font-size:.9375rem}",
      ".crow .cwhere{color:" + C.muted + ";font-size:.9375rem}",
      ".thumbs{list-style:none;margin:0 0 12px;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}",
      ".thumbs li{margin:0;min-width:0}",
      "button.thumb,.tfig{position:relative;display:block;width:100%;aspect-ratio:1;padding:0;overflow:hidden;border-radius:12px;border:1px solid " + C.edge + ";background:" + C.soft + "}",
      ".thumb img,.tfig img{display:block;width:100%;height:100%;object-fit:cover}",
      ".ontag{position:absolute;left:4px;bottom:4px;right:4px;padding:2px 6px;border-radius:8px;background:" + C.ink + ";color:" + C.white + ";font:600 .8125rem/1.3 system-ui,sans-serif;text-align:center}",
      ".nowlist{list-style:none;margin:0 0 8px;padding:0}",
      ".nowlist li{margin:0;padding:4px 0;font-size:.9375rem}",
      ".frows{list-style:none;margin:0 0 12px;padding:0}",
      ".frow{display:flex;align-items:flex-start;gap:12px;min-height:44px;padding:10px 0;border-bottom:1px solid " + C.line + "}",
      ".fthumb,.fmark{flex:none;display:flex;align-items:center;justify-content:center;width:56px;height:56px;overflow:hidden;border-radius:10px;border:1px solid " + C.edge + ";background:" + C.soft + "}",
      ".fthumb img{display:block;width:100%;height:100%;object-fit:cover}",
      ".fmark{font:700 .875rem/1 system-ui,sans-serif;color:" + C.ink + "}",
      ".ftext{min-width:0;flex:1;overflow-wrap:anywhere}",
      ".ftext p{margin:0}",
      ".fname{font-weight:600}",
      ".pname{margin:0 0 8px;font-size:1.125rem;font-weight:700;line-height:1.3;overflow-wrap:anywhere}",
      ".frow .ftext>button{min-height:44px;margin:2px 6px 2px 0}",
      ".frow .ftext>button.act{width:100%}",
      ".warnbox p{margin:0 0 4px}",
      "fieldset.chrow{border:0;border-radius:0;margin:0 0 10px;padding:0;min-width:0}",
      ".chrow .cn{padding:0;font-weight:600}",
      ".chrow .chctl{display:flex;flex-wrap:wrap;gap:8px;align-items:center}",
      ".chrow select{flex:1 1 8rem;min-width:0}",
      ".chrow .unit{flex:none;min-width:1ch;font-weight:600}",
      ".chrow input{flex:1 1 6rem;min-width:0;width:auto}",
      ".chrow .help{margin:2px 0 0}",
      "select{min-height:44px;font:inherit;padding:8px;border:1px solid " + C.edge + ";border-radius:12px;color:" + C.ink + ";background:" + C.white + "}",
      "select:focus-visible{outline:3px solid " + A + ";outline-offset:3px}",
      "[aria-invalid=true]{border-color:" + C.warn + ";border-width:2px}",
      ".fdesc,.fused{font-size:.9375rem;color:" + C.ink + "}",
      /* On a computer (wide, a mouse): the sheet is a side panel on the right, and the page keeps its width minus the panel (PANEL_QUERY). */
      "@media " + PANEL_QUERY + "{dialog.sheet{inset:0 0 0 auto;margin:0 0 0 auto;width:24rem;max-width:24rem;height:100vh;height:100dvh;max-height:none;padding:0;border-radius:0;box-shadow:-6px 0 30px rgba(31,27,45,.28);transform:translateX(100%)}dialog.sheet.own,dialog.sheet.tall{max-height:none}dialog.sheet.in{transform:none}dialog.sheet.peek{height:auto}.grab{display:none}.shead{cursor:default;touch-action:auto}dialog.sheet::backdrop{background:transparent}}",
      /* The touch card: fixed to the top of the screen while typing. */
      "dialog.card{position:fixed;inset:auto;top:calc(8px + env(safe-area-inset-top));left:0;right:0;margin:0 auto;width:min(36rem,calc(100vw - 16px));max-height:calc(100dvh - 16px);overflow:auto;overscroll-behavior:contain;padding:12px;border:2px solid " + A + ";border-radius:16px;background:" + C.white + ";color:" + C.ink + ";font:16px/1.4 system-ui,sans-serif;box-shadow:0 4px 18px rgba(31,27,45,.3)}",
      "dialog.card::backdrop{background:transparent}",
      "dialog.card .ed{font-size:16px;min-height:4.5rem;padding:8px;border:1px solid " + C.edge + ";border-radius:12px;color:" + C.ink + ";background:" + C.white + ";overflow-wrap:anywhere;outline:none}",
      "dialog.card .ed:focus-visible{outline:3px solid " + A + ";outline-offset:3px}",
      "dialog.card .acts button,.tb button{white-space:nowrap}",
      /* Format's marks stay on one line, whatever the screen: closer together on a phone, and swiped sideways where they still do not fit. The room around them is for the focus ring, which a box that scrolls would cut. */
      ".fmt{flex:1 0 100%;min-width:0;box-sizing:border-box;display:flex;gap:8px}",
      ".fmt,.selrow{overflow-x:auto;overscroll-behavior-x:contain}",
      ".fmt{padding:6px;margin:-6px;flex-basis:calc(100% + 12px)}",
      ".fmt button,.selrow button{flex:none;white-space:nowrap}",
      "@media (max-width:480px){.fmt{gap:6px}.fmt button{flex:1 0 auto;padding-inline:4px}}",
      "@media (max-width:359px){dialog.card{padding-inline:8px}.fmt{gap:2px}.fmt button{min-width:44px;font-size:.875rem;padding-inline:2px}}",
      ".fmt[hidden],.selrow[hidden]{display:none}",
      ".selrow{position:absolute;width:max-content;max-width:calc(100vw - 16px);box-sizing:border-box;z-index:2147483000;display:flex;gap:8px;padding:8px;background:" + C.white + ";border:2px solid " + A + ";border-radius:16px;font:16px/1.4 system-ui,sans-serif;box-shadow:0 2px 10px rgba(31,27,45,.25)}",
      ".fmt button[aria-pressed=true],.selrow button[aria-pressed=true]{box-shadow:inset 0 0 0 2px " + A + ";font-weight:700}",
      "dialog.card .ed p,dialog.card .ed ul{margin:0}",
      "dialog.card .ed.hl-rich>*+*{margin-top:.75em}",
      "dialog.card .ed ul{list-style:disc;padding-left:1.25em}",
      "dialog.card .ed li+li{margin-top:.25em}",
      "dialog.card .ed a{color:inherit;text-decoration:underline}",
      "dialog.card .ed em{font-style:italic}",
      "dialog.card .ed .hl-accent{font-family:var(--font-voice);font-style:italic;font-weight:400}",
      "button.goesbtn{flex:1 1 100%;min-width:0;overflow:hidden;text-overflow:ellipsis}",
      ".count.bad{color:" + C.warn + ";font-weight:600}",
      ".tb .count{margin:0;min-width:8.5rem}",
      ".over1 p{margin:2px 0 6px}",
      ".tb .over1{flex:1 1 100%;min-width:0}",
      ".tb.long{width:min(36rem,calc(100vw - 16px))}",
      ".tb button.opt2{white-space:normal}",
      ".shorten{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;margin:0 0 6px}",
      ".over1 button.opt2{margin:0 0 6px;overflow-wrap:anywhere}",
      "dialog.card p.fld{margin:0 0 4px;font-weight:600}",
      "dialog.card .acts{margin-top:8px}",
      "@media (prefers-reduced-motion: reduce){*{animation:none!important;transition:none!important}button:active{transform:none}}"
    ].concat(listsCss(), Object.keys(TILE).map(function (k) { return "button.t-" + k + "{background:" + TILE[k] + "}"; })).join("\n");
  }

  function button(label, cls, onClick) {
    var b = el("button", cls || "", label);
    b.setAttribute("type", "button");
    if (onClick) b.addEventListener("click", onClick);
    return b;
  }

  function buildUi() {
    var style = el("style", "");
    style.id = "hl-edit-style";
    style.textContent = "[data-hl-f][data-hl-editable]{cursor:text}" +
      "[data-hl-f][data-hl-photo]{cursor:pointer}" +
      "[data-hl-f][data-hl-editable]:hover,[data-hl-f][data-hl-editable]:focus-visible{outline:2px dashed " + C.acc + ";outline-offset:3px;box-shadow:0 0 0 6px " + C.white + "}" +
      "[data-hl-f][data-hl-editable]:focus-visible{outline-style:solid;outline-width:3px}" +
      "@media " + HOVER_QUERY + "{[data-hl-hover]{outline:2px dashed " + C.acc + ";outline-offset:3px;box-shadow:0 0 0 6px " + C.white + "}[data-hl-hover][data-hl-b]{outline-offset:-3px;box-shadow:inset 0 0 0 6px " + C.white + "}}" +
      "[data-hl-f][data-hl-changed]{outline:2px dashed " + C.acc2 + ";outline-offset:3px;box-shadow:0 0 0 6px " + C.white + "}" +
      "[data-hl-f][data-hl-editing]{outline:3px solid " + C.acc + ";outline-offset:3px;box-shadow:0 0 0 6px " + C.white + "}" +
      "[data-hl-f][data-hl-empty]{font-style:italic}" +
      "[data-hl-f][data-hl-editing]:empty{display:block;min-height:1.5em;min-width:3em}" +
      "[data-hl-target]{outline:3px solid " + C.acc + "!important;outline-offset:3px!important;box-shadow:0 0 0 6px " + C.white + "!important}" +
      "[data-hl-target][data-hl-b]{outline-offset:-3px!important;box-shadow:inset 0 0 0 6px " + C.white + "!important}" +
      "[data-hl-found]{outline:4px solid " + C.acc + "!important;outline-offset:4px!important;box-shadow:0 0 0 8px " + C.white + "!important}" +
      "[data-hl-found][data-hl-b]{outline-offset:-4px!important;box-shadow:inset 0 0 0 8px " + C.white + "!important}" +
      "[data-hl-pop]{animation:hl-pop 700ms ease-out}" +
      "@keyframes hl-pop{0%{box-shadow:0 0 0 0 rgba(109,40,217,.6)}100%{box-shadow:0 0 0 16px rgba(109,40,217,0)}}" +
      "[data-hl-sect=removed],[data-hl-sect=hidden]{display:none!important}" +
      "[data-hl-item=hidden]:not([data-hl-off]){display:none!important}" +
      "[data-hl-item=removed]:not([data-hl-off]){display:none!important}" +
      "[data-hl-item=new][data-hl-off]{display:none!important}" +
      "[data-hl-item=new]:not([data-hl-off]){outline:3px dashed " + C.acc + ";outline-offset:3px;box-shadow:0 0 0 7px " + C.white + "}" +
      "[data-hl-docout]:not([data-hl-off]){outline:2px dashed " + C.warn + ";outline-offset:3px;box-shadow:0 0 0 6px " + C.white + "}" +
      "[data-hl-docout]:not([data-hl-off])>*{filter:grayscale(1)}" +
      "[data-hl-docout]:not([data-hl-off])::before{content:'Taken out, not published';display:block;padding:4px 10px;font:600 14px/1.3 system-ui,sans-serif;color:" + C.warn + ";background:" + C.white + "}" +
      "[data-hl-sect=new]::after,[data-hl-sect=moved]::after{content:'';position:absolute;inset:0;z-index:2;pointer-events:none;border:3px dashed " + C.acc + ";box-shadow:inset 0 0 0 1px " + C.white + "}" +
      "[data-hl-sect=moved]::after{border-style:dotted}" +
      listsPageCss() +
      "@media (prefers-reduced-motion: reduce){[data-hl-pop]{animation:none}}";
    document.head.appendChild(style);
    var hints = el("div", "");
    hints.hidden = true;
    [["hl-edit-hint", "Press Enter to change this"], ["hl-edit-photo-hint", "Press Enter to change this photo"], ["hl-edit-draft", "Unpublished change"], ["hl-edit-publishing", "Change being published"]].forEach(function (pair) {
      var d = el("div", "", pair[1]);
      d.id = pair[0];
      hints.appendChild(d);
    });
    var mirror = el("div", "");
    mirror.id = "hl-edit-err";
    hints.appendChild(mirror);
    ui.mirror = mirror;
    ui.left = el("div", "");
    ui.left.id = "hl-edit-left";
    hints.appendChild(ui.left);
    document.body.appendChild(hints);

    var host = el("div", "");
    host.id = "hl-edit-host";
    host.style.cssText = "position:absolute;top:0;left:0;width:0;height:0";
    ui.host = host;
    ui.root = host.attachShadow({ mode: "open" });
    ui.root.appendChild(el("style", "", css()));
    ui.marks = el("div", "");
    ui.root.appendChild(ui.marks);

    var bar = el("div", "bar");
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "Edit mode");
    var row = el("div", "row");
    /* Read out, not shown: the bar has room only for what matters now. */
    ui.heading = el("span", "title sr", "Editing");
    row.appendChild(ui.heading);
    ui.count = el("span", "note");
    ui.count.setAttribute("aria-live", "polite");
    ui.countText = el("span", "");
    ui.changesBtn = button("", "linkbtn", openChanges);
    ui.changesBtn.setAttribute("aria-haspopup", "dialog");
    ui.changesBtn.setAttribute("title", "See your changes");
    ui.count.appendChild(ui.countText);
    ui.count.appendChild(ui.changesBtn);
    row.appendChild(ui.count);
    ui.status = el("span", "note");
    ui.status.setAttribute("aria-live", "polite");
    row.appendChild(ui.status);
    /* The ask box puts Take back the AI's last change here. */
    ui.slot = el("div", "slot2");
    ui.toggle = button("Show before", "act", function () { closeSheet({}); toggleBefore(); });
    ui.visit = button(SEE, "act", function () { seeAsVisitors(); });
    ui.visit.setAttribute("data-act", "visitor");
    ui.review = button("Publish", "primary last", function () {
      /* The chat beside the page closes first: the check measures the page at its own width. */
      if (sh.open) { closeSheet({ noFocus: true, quiet: true }); ui.review.focus({ preventScroll: true }); }
      reviewDraft();
    });
    ui.discard = button("Discard all changes", "act", function () { closeSheet({}); askDiscard(); });
    ui.undo = button("Undo last change", "act", function () { closeSheet({}); undoLast(); });
    ui.hundo = button("Undo", "hbtn", function () { stepInTurn("undo"); });
    ui.hredo = button("Redo", "act", function () { stepInTurn("redo").then(redone); });
    ui.hundo.hidden = true;
    ui.hredo.hidden = true;
    ui.exit = button("Exit", "last", exitEdit);
    ui.exit2 = button("Exit", "act", exitEdit);
    /* With no change left the bar has no Undo, but the last step (a Take back, say) can still be undone from Your changes. */
    ui.hundo2 = button("Undo", "act", function () { closeSheet({}); stepInTurn("undo"); });
    /* The page's own jobs (Business, Style, another page) without tapping a thing first. */
    ui.more = button("Quick changes", "", function () {
      if (!st || dead) return;
      var open = function () {
        var ctx = lineCtx();
        /* Focus comes back to the button that was pressed. */
        ctx.node = ui.more;
        openSheet(ctx, "quick");
      };
      /* Words being typed are kept first, as Done keeps them. */
      if (session && session.card) cardDone(open);
      else if (session) finishEdit(true, open);
      else open();
    });
    ui.more.setAttribute("aria-haspopup", "dialog");
    /* Quick changes first, then the count, Undo and Publish; everything else is in Your changes, one tap from the count. */
    row.insertBefore(ui.more, ui.count);
    [ui.hundo, ui.exit, ui.review].forEach(function (b) { row.appendChild(b); });
    ui.acts = el("div", "listacts");
    [ui.toggle, ui.visit, ui.hundo2, ui.hredo, ui.discard, ui.undo, ui.slot, ui.exit2].forEach(function (b) { ui.acts.appendChild(b); });
    ui.row = row;
    bar.appendChild(row);
    ui.over = el("div", "over");
    bar.appendChild(ui.over);
    ui.alert = el("p", "ol err");
    ui.alert.setAttribute("role", "alert");
    ui.good = el("p", "ol");
    ui.good.setAttribute("role", "status");
    ui.saved = el("p", "ol");
    ui.saved.setAttribute("role", "status");
    ui.old = el("div", "ol");
    ui.old.setAttribute("role", "status");
    [ui.old, ui.alert, ui.good, ui.saved].forEach(function (n) { ui.over.appendChild(n); });
    ui.sr = el("div", "sr");
    ui.sr.setAttribute("aria-live", "polite");
    bar.appendChild(ui.sr);
    ui.bar = bar;
    ui.root.appendChild(bar);
    buildSheet();
    bar.insertBefore(buildAskLine(), row);
    line.wrap.hidden = true;
    document.body.appendChild(host);
    /* The page's first stop: straight to the bar, which is otherwise after everything on the page. In a host of its own at the top, never part of the page. */
    var skip = barHost("skip");
    skip.host.style.cssText = "position:absolute;top:0;left:0;width:0;height:0;margin:0;z-index:2147483003";
    skip.root.appendChild(button("Go to the editing bar", "skipbar", toBar));
    document.body.insertBefore(skip.host, document.body.firstChild);
    ui.basePad = parseFloat(window.getComputedStyle(document.body).paddingBottom) || 0;
    ui.baseTop = parseFloat(window.getComputedStyle(document.body).paddingTop) || 0;
    fitBody();
    if (window.ResizeObserver) new ResizeObserver(function () { fitBody(); positionMarks(); }).observe(document.body);
    /* The bar is as tall as what is typed in its box. */
    if (window.ResizeObserver) new ResizeObserver(function () { fitBody(); placeToolbar(); }).observe(ui.bar);
    window.addEventListener("resize", function () { if (sh.open) { panelRoom(true); barBeside(); } update(); positionMarks(); placeToolbar(); hintPlace(); });
    document.addEventListener("click", onTap, true);
    document.addEventListener("pointerover", onHover, true);
    document.documentElement.addEventListener("mouseleave", clearHover);
    document.addEventListener("pointerdown", function (e) { lastPointer = e.pointerType || ""; lastDown = e.target; if (e.composedPath().indexOf(ui.over) < 0) { dropAlso(); ui.good.textContent = ""; } }, true);
    /* Whether the last thing the owner did was with a key: only then is a lost focus missed. */
    window.addEventListener("keydown", function () { ui.keyed = true; }, true);
    window.addEventListener("pointerdown", function () {
      ui.keyed = false;
      ui.pressed = true;
      ui.presses = (ui.presses || 0) + 1;
      window.clearTimeout(ui.lifting);
      /* The page the editor is still moving stops where it is. */
      if (ui.gliding > Date.now()) { ui.gliding = 0; window.scrollTo({ top: window.scrollY, behavior: "instant" }); }
    }, true);
    /* The room a line left goes once the click has been delivered; a press with no click (a scroll) ends a moment after it. */
    var lifted = function (ms) {
      return function () {
        if (!ui.pressed) return;
        window.clearTimeout(ui.lifting);
        ui.lifting = window.setTimeout(function () { ui.pressed = false; lineFold(); fitBody(); }, ms);
      };
    };
    window.addEventListener("click", lifted(0), true);
    ["pointerup", "pointercancel"].forEach(function (name) { window.addEventListener(name, lifted(400), true); });
    /* Only the window losing the focus: a press takes it from a thing of the page, and that is heard here too. */
    var gone = lifted(400);
    window.addEventListener("blur", function (e) { if (e.target === window) gone(); }, true);
    new MutationObserver(function () { chatWay(); }).observe(ui.root, { childList: true, subtree: true });
    new MutationObserver(clearFocus).observe(ui.over, { childList: true, characterData: true, subtree: true });
    /* Space presses a button; on the site's own buttons, which are links, it does so here. */
    document.addEventListener("keydown", function (e) {
      var t = e.target;
      if (e.key !== " " || dead || !st || session || sh.open || !t || t.tagName !== "A" || !slots.some(function (s) { return s.stop === t && /\/label$/.test(String(s.ptr)); })) return;
      var opens = linkCtxOf(t);
      if (!opens) return;
      e.preventDefault();
      openThing(opens);
    }, true);
    /* Escape sends an offer away, as a tap elsewhere does. */
    window.addEventListener("keydown", function (e) {
      if (e.key !== "Escape" || !ui.also || session || sh.open || openDialogs > 0) return;
      e.preventDefault();
      dropAlso();
    });
    window.addEventListener("popstate", onPop);
  }
  /* Where focus goes when the thing that had it is gone: the bar's first button that can be pressed, where its ring shows. */
  function toBar() {
    var first = Array.prototype.filter.call(ui.row.querySelectorAll("button"), function (b) { return !b.disabled && b.getClientRects().length > 0; })[0];
    if (first) first.focus({ preventScroll: true });
  }
  /* Something drawn anew can take the focus with it: for a keyboard it is never left nowhere. */
  function rescueFocus() {
    window.setTimeout(function () {
      if (!ui.keyed || session || sh.open || openDialogs > 0 || dead) return;
      if (focusLost()) toBar();
    }, 0);
  }
  /* Nothing has the focus: a thing of the page or of the editor that has it keeps it. */
  function focusLost() {
    var at = document.activeElement;
    return !at || at === document.body || at === document.documentElement || (at === ui.host && !ui.root.activeElement);
  }
  /* The page keeps clear of the bar, of a toolbar docked above it and of every line that stands above it, and a field scrolled into view stops above them all. */
  function fitBody() {
    var bar = ui.bar.offsetHeight;
    var dock = ui.tb && ui.tb.classList.contains("dock") ? ui.tb.offsetHeight + 16 : 0;
    var note = tour && tour.note ? tour.note.offsetHeight : 0;
    var lines = overRoom() + note;
    var below = ui.basePad + bar + lines;
    /* While a finger or a button is down the page never gets shorter: at its very end that would slide it under the finger, and the tap would land on something else. */
    document.body.style.paddingBottom = (ui.pressed ? Math.max(below, parseFloat(document.body.style.paddingBottom) || 0) : below) + "px";
    document.documentElement.style.scrollPaddingBottom = bar + Math.max(dock, lines) + "px";
    if (note) tour.note.style.bottom = bar + Math.max(8, overRoom()) + "px";
  }
  /* The lines above the bar now; with none of them there is only the room they would stand in. */
  function overRoom() {
    return Array.prototype.some.call(ui.over.children, function (n) { return n.offsetHeight > 1; }) ? ui.over.offsetHeight : 0;
  }
  /* What has the focus on the page, wherever it is drawn; null for the editor's own bar and sheets, and for a thing too big to lie under a line. */
  function focusBox() {
    var at = document.activeElement;
    while (at && at !== ui.host && at.shadowRoot && at.shadowRoot.activeElement) at = at.shadowRoot.activeElement;
    if (!at || at === document.body || at === document.documentElement || at === ui.host) return null;
    var r = at.getBoundingClientRect();
    return r.height === 0 || r.height > window.innerHeight * 0.6 ? null : r;
  }
  /* A line came while something above the bar had the keyboard's focus: the page moves just enough to show it. */
  function clearFocus() {
    fitBody();
    if (!ui.keyed || session || sh.open) return;
    var r = focusBox();
    var room = window.innerHeight - parseFloat(document.documentElement.style.scrollPaddingBottom || "0");
    if (r && r.bottom > room && r.top < window.innerHeight - ui.bar.offsetHeight) window.scrollBy({ top: Math.min(r.bottom - room + 8, r.top - 8), behavior: "instant" });
  }

  /* A refusal is in the warning color; good news (published, live) is in the text color, so it never reads as a failure. */
  function say(text, good) {
    ui.alert.textContent = good ? "" : text || "";
    ui.good.textContent = good ? text || "" : "";
    /* One line at a time: what is said now takes the place of the saved line. */
    if (text) ui.saved.textContent = "";
    if (text) fitBody();
  }
  /* A line that promises Undo has it in reach: with no change waiting the bar shows none, so it stands in the line until the next change. */
  function sayUndo(text) {
    say(text, true);
    ui.undoLine = null;
    if (!ui.hundo.hidden || !st || !st.history || !st.history.undo) return;
    ui.undoLine = { at: st.history.undoAt };
    ui.good.appendChild(document.createTextNode(" "));
    var b = button("Undo", "", function () { stepInTurn("undo"); });
    b.setAttribute("aria-label", "Undo: " + st.history.undo);
    ui.good.appendChild(b);
    fitBody();
  }
  function signedOut() {
    clear(ui.alert);
    ui.good.textContent = "";
    ui.alert.appendChild(document.createTextNode("Your sign-in has run out. Changes you saved before this are kept. "));
    var a = el("a", "", "Sign in again");
    a.setAttribute("href", "/owner/edit?to=" + encodeURIComponent(location.pathname));
    ui.alert.appendChild(a);
    fitBody();
  }
  /* The owner's own words for a change that was stopped (the Worker writes them), or "". */
  function stoppedLine() {
    var ch = st && st.change;
    return (ch && ch.state === "stuck" && ch.line) || "";
  }
  function statusText() {
    var ch = st && st.change;
    if (stoppedLine()) return stoppedLine();
    if (!ch || !(watching || (st.draft && st.draft.published))) return "";
    return ch.state === "live" || ch.state === "stopped" || ch.state === "stuck" ? "" : GOING;
  }
  function update() {
    var n = st ? st.draft.count : 0;
    var going = statusText();
    var hist = st && st.history ? st.history : { undo: null, redo: null };
    var busy = !!session || lay.busy;
    if (ui.undoLine && (n > 0 || hist.undoAt !== ui.undoLine.at)) { ui.undoLine = null; say(""); }
    ui.toggle.hidden = Object.keys(edits).length + Object.keys(pubs).length + Object.keys(brandEdits).length === 0;
    ui.visit.hidden = n === 0 && ui.toggle.hidden;
    ui.hundo2.hidden = n > 0 || !hist.undo;
    ui.hundo2.disabled = busy;
    ui.hredo.hidden = !hist.redo;
    ui.hredo.disabled = busy;
    ui.discard.hidden = n === 0;
    ui.undo.hidden = !(st && n === 0 && st.undoable);
    ui.exit2.hidden = n === 0;
    /* The count opens Your changes; with no change it does so only when something is waiting there (Redo, Undo last change, Take back the AI's last change). */
    var waiting = n > 0 || !ui.hundo2.hidden || !ui.hredo.hidden || !ui.undo.hidden || !!(ui.drop && !ui.drop.hidden);
    var countWords = n === 0 ? "No changes yet" : plural(n, "change");
    /* While a change is stopped the count stays: Undo last change is behind it. */
    var stopped = stoppedLine() !== "";
    ui.count.hidden = n === 0 && going !== "" && !stopped;
    ui.countText.textContent = waiting ? "" : countWords;
    ui.changesBtn.textContent = waiting ? countWords : "";
    ui.changesBtn.hidden = !waiting;
    ui.hundo.hidden = n === 0;
    /* While a change is being saved a press waits its turn (stepInTurn). */
    ui.hundo.disabled = !hist.undo || !!session;
    tourPaint();
    [["hundo", "Undo", hist.undo], ["hundo2", "Undo", hist.undo], ["hredo", "Redo", hist.redo]].forEach(function (p) {
      var full = p[2] ? p[1] + ": " + p[2] : p[1];
      ui[p[0]].setAttribute("aria-label", full);
      ui[p[0]].setAttribute("title", full);
    });
    ui.review.hidden = n === 0;
    ui.row.classList.toggle("full", n > 0);
    /* The first change is kept, by a tap or by an ask: the first visit's ring has done its work. */
    if (n > 0 && ui.hint) hintDone();
    ui.review.disabled = !!session;
    ui.exit.hidden = n > 0;
    ui.more.hidden = !st || dead;
    chatWay();
    /* With changes of their own waiting, the line about the one going live stands above the bar. */
    /* The long line about a stopped change stands there too. */
    var above = n > 0 || stopped;
    ui.status.className = above ? "ol" : "note going";
    /* The line about a stopped change is read out by poll(), once, in the region that never moves: this one is moved as its words change. */
    ui.status.setAttribute("aria-live", stopped ? "off" : "polite");
    if (above) { if (ui.status.parentNode !== ui.over) ui.over.appendChild(ui.status); }
    else if (ui.status.parentNode !== ui.row) ui.row.insertBefore(ui.status, ui.row.firstChild);
    if (ui.status.textContent !== going) ui.status.textContent = going;
    hintPlace();
    fitBody();
  }

  function toggleBefore() {
    showBefore = !showBefore;
    ui.toggle.textContent = showBefore ? "Show my changes" : "Show before";
    /* The page looks as if the changes were gone: one line says why, with the way back. */
    clear(ui.old);
    if (showBefore) {
      ui.old.appendChild(el("p", "", "Showing your site as it was."));
      ui.old.appendChild(button("Show my changes", "", function () {
        toggleBefore();
        if (ui.changesBtn.hidden) toBar(); else ui.changesBtn.focus({ preventScroll: true });
      }));
    }
    fitBody();
    paintAll();
  }

  /* ---------- the first visit: a ring on a real headline, until the first change is kept (build 12) ---------- */

  function hintSeen() {
    try { return window.localStorage.getItem("hl-edit-hint") === "1"; } catch (e) { return false; }
  }
  function hintKeep() {
    try { window.localStorage.setItem("hl-edit-hint", "1"); } catch (e) { /* no storage */ }
  }
  function hintDone() {
    if (!hintSeen()) hintKeep();
    if (ui.hint) { ui.hint.remove(); ui.hint = null; }
  }
  /* The headlines in view, else the first words in view, else the first words of the page. */
  function hintTargets() {
    var texts = slots.filter(function (s) { return s.field.kind === "text" && isShowable(s.node); });
    var inView = texts.filter(function (s) {
      var r = s.node.getBoundingClientRect();
      if (r.top < 0 || r.bottom > window.innerHeight - ui.bar.offsetHeight) return false;
      /* Not when the site's own fixed header lies over it. */
      var over = document.elementFromPoint(r.left + r.width / 2, r.top + 2);
      return !!over && (s.node.contains(over) || over.contains(s.node));
    });
    var heads = inView.filter(function (s) { return s.field.word === "Headline"; });
    return heads.length > 0 ? heads : (inView.length > 0 ? inView : texts).slice(0, 1);
  }
  function showFirstHint() {
    if (hintSeen()) return;
    if (st && st.draft.count > 0) { hintDone(); return; }
    ui.hint = el("div", "hintring");
    /* A live region, so the words are read once and are not loose text outside a landmark. It takes no taps. */
    var label = el("span", "hintlabel", "Tap to change");
    label.setAttribute("role", "status");
    ui.hint.appendChild(label);
    ui.root.appendChild(ui.hint);
    var waiting = false;
    window.addEventListener("scroll", function () {
      if (waiting || !ui.hint) return;
      waiting = true;
      window.requestAnimationFrame(function () { waiting = false; hintPlace(); });
    }, { passive: true });
    hintPlace();
  }
  function hintPlace() {
    if (!ui.hint) return;
    var targets = session || sh.open || dead || showBefore ? [] : hintTargets();
    ui.hint.hidden = targets.length === 0;
    if (targets.length === 0) return;
    /* A headline on two lines may leave no room for the label on its first line: the next one is tried. No room anywhere: the ring stands alone on the first. */
    if (!targets.some(hintOn)) {
      hintOn(targets[0]);
      ui.hint.className = "hintring alone";
    }
  }
  /* Puts the ring on one piece of words; true when the label has somewhere to stand. */
  function hintOn(slot) {
    var r = slot.node.getBoundingClientRect();
    var o = ui.host.getBoundingClientRect();
    ui.hint.style.left = Math.max(2, r.left - o.left - 8) + "px";
    ui.hint.style.top = r.top - o.top - 8 + "px";
    ui.hint.style.width = Math.min(r.width + 16, window.innerWidth - Math.max(2, r.left - 8) - 2) + "px";
    ui.hint.style.height = r.height + 16 + "px";
    var label = ui.hint.firstChild;
    var texts = hintWords(r);
    /* On the ring's top edge at the right; where that would lie on words, on the bottom edge, then at the left. */
    return ["", "below", "left", "below left"].some(function (where) {
      ui.hint.className = "hintring " + where;
      var l = label.getBoundingClientRect();
      return l.top >= 0 && !texts.some(function (t) { return t.left < l.right && t.right > l.left && t.top < l.bottom && t.bottom > l.top; });
    });
  }
  /* The boxes of the words near the ring, line by line: what the label must not cover. */
  function hintWords(near) {
    var out = [];
    slots.forEach(function (s) {
      if (s.field.kind !== "text") return;
      var b = s.node.getBoundingClientRect();
      if (b.bottom < near.top - 60 || b.top > near.bottom + 60) return;
      var range = document.createRange();
      range.selectNodeContents(s.node);
      Array.prototype.forEach.call(range.getClientRects(), function (q) {
        /* A line's box is taller than its letters. */
        var air = q.height * 0.2;
        if (q.width > 0) out.push({ left: q.left, right: q.right, top: q.top + air, bottom: q.bottom - air });
      });
    });
    return out;
  }
  /* A change that reached the live site: the bar says so, with a small burst of dots (none under reduced motion). */
  function celebrate() {
    say(LIVE, true);
    if (reduced()) return;
    var burst = el("span", "burst");
    burst.setAttribute("aria-hidden", "true");
    /* Centred across the words, starting just above them so the dots rise away from the sentence and never cross it. */
    var range = document.createRange();
    range.selectNodeContents(ui.good);
    var box = range.getBoundingClientRect();
    burst.style.left = Math.round(box.left + box.width / 2) + "px";
    burst.style.top = Math.floor(box.top - 8) + "px";
    for (var i = 0; i < 10; i++) {
      var dot = el("i", "");
      var angle = (i / 10) * Math.PI;
      dot.style.setProperty("--dx", Math.round(Math.cos(angle) * 70) + "px");
      dot.style.setProperty("--dy", "-" + Math.round(20 + Math.sin(angle) * 50) + "px");
      burst.appendChild(dot);
    }
    ui.root.appendChild(burst);
    window.setTimeout(function () { burst.remove(); }, 1200);
  }

  /* ---------- editing text in place (a fine pointer and a real keyboard) ---------- */

  function makeEditable(slot) {
    var node = slot.node;
    node.setAttribute("data-hl-editable", "");
    node.setAttribute("tabindex", "0");
    node.setAttribute("aria-describedby", "hl-edit-hint");
    node.addEventListener("keydown", function (e) {
      /* A key pressed on a field inside this one (a card's heading inside its marked link) belongs to that field. */
      if (e.target !== node) return;
      if (!session || session.slot !== slot) {
        if (!session && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          openFor(slot);
        }
        return;
      }
      if (session.card) return;
      if (e.key === "Enter") { if (!formatEnter(e)) { e.preventDefault(); finishEdit(true); } }
      else if (e.key === "Escape") { e.preventDefault(); finishEdit(false); }
      else if (e.key === "Tab" && !e.shiftKey && ui.tbFirst) { e.preventDefault(); ui.tbFirst.focus(); }
      else formatKey(e);
    });
    /* Letting go of Space (or Enter) in words inside a summary or a button presses it, in some browsers. It has no part in typing. */
    node.addEventListener("keyup", function (e) {
      if (session && session.slot === slot && (e.key === " " || e.key === "Enter")) e.preventDefault();
    });
    node.addEventListener("beforeinput", function (e) {
      if (session && session.slot === slot) formatInput(e);
    });
    node.addEventListener("input", function () {
      if (!session || session.slot !== slot) return;
      toolbarError("");
      updateCounter();
    });
    node.addEventListener("drop", function (e) { if (session) e.preventDefault(); });
    node.addEventListener("paste", function (e) {
      if (!session || session.slot !== slot) return;
      e.preventDefault();
      var text = (e.clipboardData && e.clipboardData.getData("text/plain")) || "";
      insertPlain(node, text);
      toolbarError("");
      updateCounter();
    });
  }
  /* The site moves between its pages without reloading; Edit mode needs each page loaded whole, so it can mark that page. */
  function fullNavigation(e, link) {
    if (!link || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (link.hasAttribute("download") || (link.getAttribute("target") || "_self") !== "_self") return;
    var url = new URL(link.href, location.href);
    if (url.origin !== location.origin) return;
    if (url.pathname === location.pathname && url.search === location.search && url.hash) return;
    e.preventDefault();
    e.stopPropagation();
    location.assign(url.href);
  }

  function startEdit(slot) {
    if (session) return;
    if (showBefore) toggleBefore();
    var raw = visible(slot, shown(slot));
    var node = slot.node;
    session = { slot: slot, raw: raw, saving: false, named: node.getAttribute("aria-label") };
    slot.painted = true;
    renderText(node, raw);
    node.removeAttribute("data-hl-empty");
    node.setAttribute("data-hl-editing", "");
    node.setAttribute("contenteditable", "true");
    if (/^(DIV|P|SPAN)$/.test(node.tagName)) node.setAttribute("role", "textbox");
    node.setAttribute("aria-label", slot.field.word);
    node.setAttribute("aria-multiline", String(longText(node)));
    node.setAttribute("aria-describedby", "hl-edit-left");
    node.scrollIntoView({ block: "center" });
    node.focus({ preventScroll: true });
    setOffsets(node, 1e9, 1e9);
    session.raw = readRaw(node);
    openToolbar();
    update();
  }
  function endEdit() {
    if (!session) return;
    var slot = session.slot;
    var node = slot.node;
    var named = session.named;
    session = null;
    node.removeAttribute("contenteditable");
    node.removeAttribute("role");
    if (named === null) node.removeAttribute("aria-label"); else node.setAttribute("aria-label", named);
    node.removeAttribute("aria-invalid");
    node.removeAttribute("aria-multiline");
    /* The count was for the typing; what the thing is described by is painted on its stop, which can be the link around it. */
    node.removeAttribute("aria-describedby");
    node.removeAttribute("data-hl-editing");
    paintSame(slot);
    closeToolbar();
    lineAimEnds();
    update();
    stopOf(node).focus({ preventScroll: true });
    afterClose();
  }
  /* Saves words through the draft route (build 1's checks); the answer says whether they were kept. */
  /* more: what goes with the value (an event's end, the tick for a review's words). */
  function commitTextOne(slot, posted, more) {
    return api("POST", "/owner/edit/draft", Object.assign({ page: slot.target, pointer: slot.ptr, value: posted }, more || {})).then(function (res) {
      if (!res.ok) return { ok: false, message: whyNot(res, "That wasn't saved") };
      /* The words as they were kept: a link to a section comes back with that section's address. */
      if (typeof res.value === "string") posted = res.value;
      var before = beforeOf(slot);
      if (same(posted, before)) delete edits[slot.full];
      else edits[slot.full] = { page: slot.target, pointer: slot.ptr, value: posted, before: before, label: changeName(slot.field) };
      st.draft.count = res.count;
      return { ok: true, changed: !!edits[slot.full], value: posted };
    });
  }
  /* What to post for the words typed: blank is an emptied line, and a button's arrow goes back on the end. */
  function postedFor(slot, raw) {
    var clean = fmClean(raw);
    var blank = clean.replace(/\s/g, "") === "";
    return blank ? "" : slot.arrow ? clean.trimEnd() + " " + slot.arrow : clean;
  }
  /* Why a line needs words. A button that may go says how to take it away (layers/buttons.ts). */
  function emptyWhy() { return "This line can't be empty."; }
  function checkWords(slot, raw) {
    var field = slot.field;
    var clean = fmClean(raw);
    var blank = clean.replace(/\s/g, "") === "";
    var read = HLMarks.visibleLength(clean, marksOf(field));
    if (blank && field.required) return emptyWhy(slot);
    if (read > room(slot)) return TOO_LONG;
    if (!blank && read < field.min) return "Use at least " + plural(field.min, "character") + ".";
    if (session && session.tick && !session.tick.checked) return CONSENT_OFF;
    return session ? fmLeak(wordsNode()) : "";
  }
  function finishEdit(save, next) {
    if (!session || session.saving) return;
    var slot = session.slot;
    if (!save) { endEdit(); return; }
    var raw = readRaw(slot.node);
    if (raw === session.raw) { endEdit(); if (next) next(); return; }
    var problem = checkWords(slot, raw);
    if (problem) { toolbarError(problem); return; }
    toolbarError("");
    session.saving = true;
    commitText(slot, postedFor(slot, raw)).then(function (r) {
      session.saving = false;
      if (!r.ok) { toolbarError(r.message); return; }
      endEdit();
      pop(slot.node);
      announce(CHANGED);
      if (next) next();
    }).catch(function (err) {
      if (session) session.saving = false;
      failed(err, toolbarError);
    });
  }
  /* ---------- the floating toolbar ---------- */

  function openToolbar() {
    var tb = el("div", "tb");
    tb.setAttribute("role", "region");
    tb.setAttribute("aria-label", "Edit text");
    ui.tbErr = el("p", "err");
    ui.tbErr.setAttribute("role", "alert");
    var done = button("Done", "primary", function () { finishEdit(true); });
    session.done = done;
    session.lim = limitParts();
    ui.tbFirst = done;
    tb.appendChild(session.lim.count);
    wordActs(tb, session.slot, done, button("Cancel", "", function () { finishEdit(false); }));
    tb.appendChild(quietRow(null, leaveWords));
    tb.appendChild(ui.tbErr);
    tb.appendChild(session.lim.over);
    tb.addEventListener("mousedown", function (e) { if (e.target.tagName === "BUTTON") e.preventDefault(); });
    tb.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { e.preventDefault(); finishEdit(false); }
      else if (e.key === "Tab" && e.shiftKey && e.target === ui.tbFirst && session) { e.preventDefault(); session.slot.node.focus({ preventScroll: true }); }
    });
    ui.tb = tb;
    ui.root.appendChild(tb);
    placeToolbar();
    updateCounter();
  }
  function closeToolbar() {
    if (ui.tb) ui.tb.remove();
    ui.tb = null;
    ui.mirror.textContent = "";
    fitBody();
  }
  /* The text being edited is in the page, the error in the shadow root: a hidden copy in the page lets aria-describedby reach it. */
  function toolbarError(text) {
    if (!ui.tb || !session) return;
    ui.tbErr.textContent = text;
    ui.mirror.textContent = text;
    var node = session.slot.node;
    if (text) {
      node.setAttribute("aria-invalid", "true");
      node.setAttribute("aria-describedby", "hl-edit-left hl-edit-err");
    } else {
      node.removeAttribute("aria-invalid");
      node.setAttribute("aria-describedby", "hl-edit-left");
    }
    placeToolbar();
  }
  /* ---------- how long the words may be: a count from the first letter, and help once they are too long (build 12) ---------- */

  function lettersLeft(left) {
    if (left < 0) return -left + (left === -1 ? " letter" : " letters") + " too many";
    return left === 0 ? "No letters left" : left + (left === 1 ? " letter" : " letters") + " left";
  }
  /* The demo's prepared answer to "Shorten it for me"; null where the AI gives it. */
  var SHORTEN = null;
  /* Over the demo's prepared answer, where it opens. */
  var SAMPLE_ANSWER = "Sample answer";
  function limitParts() {
    var slot = session.slot;
    var lim = { count: el("p", "help count"), over: el("div", "over1"), list: el("div", ""), state: "" };
    lim.count.id = "hl-words-count";
    lim.over.hidden = true;
    lim.over.appendChild(el("p", "help", HLWords.whyShort(slot.field.word, room(slot))));
    if (!isReview(slot) && (SHORTEN || suggestOk(slot))) {
      var row = el("div", "shorten");
      lim.btn = button("Shorten it for me", "", function () { shortenWords(); });
      lim.btn.setAttribute("data-act", "shorten");
      row.appendChild(lim.btn);
      var cost = el("span", "note", askCost(1));
      cost.id = "hl-shorten-cost";
      lim.btn.setAttribute("aria-describedby", cost.id);
      row.appendChild(cost);
      lim.over.appendChild(row);
    }
    lim.list.setAttribute("role", "group");
    lim.list.setAttribute("aria-label", "Shorter versions");
    lim.over.appendChild(lim.list);
    return lim;
  }
  /* Where the words are being typed: the card's box, or the page itself. */
  function wordsNode() {
    return session.card ? session.ta : session.slot.node;
  }
  function limitPaint() {
    if (!session || !session.lim) return;
    var lim = session.lim;
    var max = room(session.slot);
    /* The words a visitor reads are counted, not the marks or a link's address. */
    var left = max - HLMarks.visibleLength(fmClean(readRaw(wordsNode())), marksOf(session.slot.field));
    /* Nobody counts the letters of a price, a phone number or an email address: there the count shows only when it is too long. */
    var quiet = left >= 0 && (session.slot.field.word === "Price" || session.slot.field.word === "Phone number" || session.slot.field.word === "Email address");
    lim.count.textContent = quiet ? "" : lettersLeft(left);
    lim.count.hidden = quiet;
    /* The words typed in place are in the page and the count is not: its copy there is what they are described by. */
    ui.left.textContent = quiet ? "" : lettersLeft(left) + ".";
    lim.count.classList.toggle("bad", left < 0);
    if (left < 0) session.done.setAttribute("aria-disabled", "true"); else session.done.removeAttribute("aria-disabled");
    if (lim.over.hidden !== left >= 0) {
      lim.over.hidden = left >= 0;
      clear(lim.list);
      if (session.card) session.measure = true;
      else ui.tb.classList.toggle("long", left < 0);
    }
    /* The count is read out when it turns, not at every letter. */
    var state = left < 0 ? "over" : left === 0 ? "none" : left <= max * 0.2 ? "low" : "";
    if (state !== lim.state && state !== "" && !quiet) announce(lettersLeft(left) + ".");
    lim.state = state;
  }
  function putWords(raw) {
    var node = wordsNode();
    renderText(node, raw);
    node.focus({ preventScroll: true });
    setOffsets(node, 1e9, 1e9);
    if (session.card) { session.err.textContent = ""; cardPaint(); cardPlace(); } else { toolbarError(""); updateCounter(); }
  }
  /* Up to three shorter versions of the words in the box, each one tap from being in it. Nothing is saved until Done. */
  function shortenWords() {
    var s = session;
    if (!s || !s.lim || s.lim.btn.getAttribute("aria-disabled") === "true") return;
    var slot = s.slot;
    var lim = s.lim;
    var tell = function (text) {
      if (s.card) s.err.textContent = text; else toolbarError(text);
    };
    var place = function () { if (s.card) { s.measure = true; cardPlace(); } else placeToolbar(); };
    tell("");
    clear(lim.list);
    lim.btn.setAttribute("aria-disabled", "true");
    lim.list.appendChild(el("p", "help", "Asking the AI\u2026"));
    announce("Asking the AI\u2026");
    place();
    var end = function () {
      if (session !== s) return false;
      clear(lim.list);
      lim.btn.removeAttribute("aria-disabled");
      return true;
    };
    (SHORTEN ? SHORTEN(slot, readRaw(wordsNode())) : ASKHOOK.suggest(slot, "shorter", readRaw(wordsNode()))).then(function (res) {
      if (!end() || lim.over.hidden) return;
      var fits = [];
      (res && res.outcome === "options" && Array.isArray(res.options) ? res.options : []).forEach(function (o) {
        var one = typeof o === "string" ? stripArrow(slot, o) : "";
        if (one !== "" && HLMarks.visibleLength(one, marksOf(slot.field)) <= room(slot) && fits.indexOf(one) < 0 && fits.length < 3) fits.push(one);
      });
      if (fits.length === 0) { tell(res && res.outcome !== "options" && res.message ? res.message : "No shorter version fit. Shorten it yourself, or try again."); place(); return; }
      if (SHORTEN) lim.list.appendChild(el("p", "help", SAMPLE_ANSWER));
      fits.forEach(function (one) {
        var b = button(HLMarks.plainText(one), "opt2", function () { putWords(one); });
        b.setAttribute("data-act", "shorter");
        lim.list.appendChild(b);
      });
      announce(fits.length === 1 ? "One shorter version." : fits.length + " shorter versions.");
      place();
    }).catch(function (err) {
      if (!end()) return;
      if (isSignin(err)) signedOut(); else tell(lostWords(err));
    });
  }
  /* What stands beside Done and Cancel: Format between them where the field takes marks (layers/format.ts), or, for a button, a row of its own that says where it goes. */
  function wordActs(host, slot, done, cancel) {
    /* Done and Cancel stand together on the first line of a phone's card, for words as for a button. */
    host.appendChild(done);
    host.appendChild(cancel);
    var marks = linkable(slot) ? null : formatActs(host, slot);
    if (marks) host.appendChild(marks);
    if (!linkable(slot)) return;
    var goes = button("Where it goes: " + placeOf(currentHref(slot) || ""), "goesbtn", function () { leaveWords("goes"); });
    goes.setAttribute("data-act", "goes");
    host.appendChild(goes);
  }
  /* Pages a button may go to that are not in the state's own list (the demo's sample page is a site of one page). */
  var PLACES = [];
  function placeOf(href) {
    return HLWords.placeName(href, ((st && st.pages) || []).concat(PLACES));
  }
  function announce(text) {
    if (line.mute) return;
    /* The saved line is read out by itself; here only where a sheet or a card would hide it. */
    if (text === CHANGED && !session && !sh.open) return;
    /* A modal card makes the rest of the editor inert, so while it is open its own region speaks. */
    var out = session && session.live ? session.live : ui.sr;
    ui.heard = text;
    out.textContent = "";
    out.textContent = text;
    if (sh.live) {
      sh.live.textContent = "";
      sh.live.textContent = text;
    }
  }
  function updateCounter() {
    if (!session || !ui.tb) return;
    limitPaint();
    placeToolbar();
  }
  function placeToolbar() {
    if (!ui.tb || !session) return;
    var tb = ui.tb;
    var phone = window.matchMedia("(max-width: 640px)").matches;
    tb.classList.toggle("dock", phone);
    if (phone) {
      tb.style.top = "auto";
      tb.style.left = "";
      tb.style.bottom = ui.bar.offsetHeight + 8 + "px";
      fitBody();
      return;
    }
    tb.style.bottom = "auto";
    fitBody();
    var rect = session.slot.node.getBoundingClientRect();
    var origin = ui.host.getBoundingClientRect();
    var top = rect.bottom - origin.top + 8;
    if (rect.bottom + tb.offsetHeight + 16 > window.innerHeight - ui.bar.offsetHeight) top = rect.top - origin.top - tb.offsetHeight - 8;
    tb.style.top = Math.max(0, top) + "px";
    tb.style.left = Math.max(8, Math.min(rect.left - origin.left, window.innerWidth - tb.offsetWidth - 8)) + "px";
  }

  /* ---------- the touch card: the words are typed in a card fixed to the top of the screen, so nothing covers them ---------- */

  function useCard() {
    var coarse = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
    return coarse || lastPointer === "touch" || lastPointer === "pen";
  }
  function openCard(slot) {
    if (session) return;
    if (showBefore) toggleBefore();
    var raw = visible(slot, shown(slot));
    var d = el("dialog", "card");
    d.setAttribute("aria-labelledby", "hl-card-label");
    var lab = el("p", "fld", slot.field.word);
    lab.id = "hl-card-label";
    /* The words are typed in an area that draws bold as bold; the ** the page file stores are only read back from it (build 10, T6). */
    var ta = el("div", "ed");
    ta.id = "hl-card-text";
    ta.setAttribute("contenteditable", "true");
    ta.setAttribute("role", "textbox");
    ta.setAttribute("aria-multiline", "false");
    ta.setAttribute("aria-labelledby", "hl-card-label");
    ta.setAttribute("enterkeyhint", "done");
    ta.setAttribute("autocapitalize", "sentences");
    ta.setAttribute("aria-describedby", "hl-words-count hl-card-err");
    formatBox(ta, slot.field);
    renderText(ta, raw);
    if (longText(ta)) { ta.setAttribute("aria-multiline", "true"); ta.setAttribute("enterkeyhint", "enter"); }
    var err = el("p", "err");
    err.id = "hl-card-err";
    err.setAttribute("role", "alert");
    var acts = el("div", "acts");
    var done = button("Done", "primary", function () { cardDone(); });
    var cancel = button("Cancel", "", function () { cardCancel(); });
    session = { slot: slot, raw: raw, saving: false, card: d, ta: ta, err: err, live: null, done: done, measure: true, off: [], sel: null };
    var lim = session.lim = limitParts();
    wordActs(acts, slot, done, cancel);
    var live = el("div", "sr");
    live.setAttribute("aria-live", "polite");
    session.live = live;
    [lab, ta, lim.count, err, lim.over, acts, quietRow(null, leaveWords), live].forEach(function (n) { d.appendChild(n); });
    d.addEventListener("mousedown", function (e) { if (e.target.closest && e.target.closest("button")) e.preventDefault(); });
    var node = slot.node;
    slot.painted = true;
    node.removeAttribute("data-hl-empty");
    node.setAttribute("data-hl-editing", "");
    ta.addEventListener("input", function () {
      if (!session || session.card !== d) return;
      err.textContent = "";
      cardPaint();
      cardPlace();
    });
    ta.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.isComposing) { if (!formatEnter(e)) { e.preventDefault(); cardDone(); } }
      else formatKey(e);
    });
    ta.addEventListener("beforeinput", formatInput);
    ta.addEventListener("paste", function (e) {
      e.preventDefault();
      insertPlain(ta, (e.clipboardData && e.clipboardData.getData("text/plain")) || "");
      err.textContent = "";
      cardPaint();
      cardPlace();
    });
    ta.addEventListener("drop", function (e) { e.preventDefault(); });
    var remember = function () {
      if (!session || session.card !== d) return;
      var o = offsets(ta);
      if (o) session.sel = o;
    };
    document.addEventListener("selectionchange", remember);
    session.off.push(function () { document.removeEventListener("selectionchange", remember); });
    cardUp(d);
    ta.focus({ preventScroll: true });
    setOffsets(ta, 1e9, 1e9);
    session.raw = readRaw(ta);
    cardPaint();
    update();
    window.requestAnimationFrame(cardPlace);
    window.setTimeout(cardPlace, 350);
  }
  /* A card comes up over the page: what closes it, and staying in the part of the screen the keyboard leaves. */
  function cardUp(d) {
    /* The phone's file chooser, closed with nothing picked, says "cancel" too, from inside the card. */
    d.addEventListener("cancel", function (e) { if (e.target !== d) return; e.preventDefault(); cardCancel(); });
    /* A tap outside saves, as Done does. On another thing that can change it goes on to that thing; on anything else it only closes. The press must start outside too: a selection dragged out of the box is not a tap. */
    var outside = function (e) {
      var r = d.getBoundingClientRect();
      return e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom);
    };
    var from = false;
    d.addEventListener("pointerdown", function (e) { from = outside(e); });
    d.addEventListener("click", function (e) { if (from && outside(e)) { var go = underPoint(e.clientX, e.clientY, d); session.outside = true; cardDone(go); } from = false; });
    var vv = window.visualViewport;
    if (vv) {
      var follow = function () { if (session && session.card === d) d.style.transform = "translateY(" + vv.offsetTop + "px)"; };
      var resize = function () { follow(); if (session) session.measure = true; cardPlace(); };
      vv.addEventListener("resize", resize);
      vv.addEventListener("scroll", follow);
      session.off.push(function () { vv.removeEventListener("resize", resize); vv.removeEventListener("scroll", follow); });
    }
    ui.root.appendChild(d);
    openDialogs += 1;
    d.showModal();
    lineHome();
    if (vv) d.style.maxHeight = Math.max(120, Math.floor(vv.height) - 16) + "px";
  }
  /* The words show in the page as they are typed. */
  function cardPaint() {
    if (!session || !session.card) return;
    var node = session.slot.node;
    var raw = readRaw(session.ta);
    if (raw === "") clear(node);
    else renderText(node, raw);
    limitPaint();
  }
  /* The edited words sit just below the card; the card itself follows the visible area, never the keyboard's height. */
  /* A field in a fixed or sticky header stays where it is, so the card may cover it; the card holds the words. */
  function pinned(node) {
    for (var n = node; n && n.nodeType === 1; n = n.parentElement) {
      var pos = window.getComputedStyle(n).position;
      if (pos === "fixed" || pos === "sticky") return true;
    }
    return false;
  }
  /* What stands just below the card: the words being typed. A layer may name more (a whole new item). */
  function cardUnder() { return session.slot.node; }
  function cardPlace() {
    if (!session || !session.card) return;
    var vv = window.visualViewport;
    if (vv) {
      session.card.style.transform = "translateY(" + vv.offsetTop + "px)";
      /* Never taller than what the keyboard leaves of the screen: a longer card scrolls inside itself, so Done can always be reached. */
      session.card.style.maxHeight = Math.max(120, Math.floor(vv.height) - 16) + "px";
    }
    if (session.pinned === undefined) session.pinned = pinned(session.slot.node);
    if (session.pinned) return;
    var cr = session.card.getBoundingClientRect();
    var under = cardUnder();
    var nr = under.getBoundingClientRect();
    var dy = nr.top - (cr.bottom + 12);
    /* Near the top of the page there is nothing to scroll up to, so the page makes room above it while the card is open: worked out when the card opens and when the visible area resizes, never more than the card's height and 24px. */
    if (session.measure) {
      session.measure = false;
      if (dy < -2 && window.scrollY + dy < 0) {
        session.room = Math.min(Math.ceil(cr.height + 24), (session.room || 0) + Math.ceil(-(window.scrollY + dy)));
        document.body.style.paddingTop = (ui.baseTop || 0) + session.room + "px";
        nr = under.getBoundingClientRect();
        dy = nr.top - (cr.bottom + 12);
      }
    }
    if (Math.abs(dy) > 2) window.scrollBy({ top: dy, behavior: "instant" });
  }
  function closeCard() {
    if (!session || !session.card) return;
    var s = session;
    var slot = s.slot;
    s.off.forEach(function (fn) { fn(); });
    document.body.style.paddingTop = ui.baseTop ? ui.baseTop + "px" : "";
    s.card.close();
    session = null;
    lineHome();
    lineAimEnds();
    s.card.remove();
    openDialogs -= 1;
    slot.node.removeAttribute("data-hl-editing");
    slot.node.removeAttribute("aria-describedby");
    paintSame(slot);
    update();
    stopOf(slot.node).focus({ preventScroll: true });
    afterClose();
  }
  function cardCancel() {
    if (!session || !session.card || session.saving) return;
    closeCard();
  }
  function cardDone(next) {
    if (!session || !session.card || session.saving) return;
    var slot = session.slot;
    var raw = readRaw(session.ta);
    if (raw === session.raw) { closeCard(); if (next) next(); return; }
    var problem = checkWords(slot, raw);
    if (problem) { session.err.textContent = problem; session.ta.focus({ preventScroll: true }); return; }
    session.err.textContent = "";
    session.saving = true;
    var s = session;
    commitText(slot, postedFor(slot, raw)).then(function (r) {
      s.saving = false;
      if (!r.ok) { s.err.textContent = r.message; return; }
      closeCard();
      pop(slot.node);
      announce(CHANGED);
      if (next) next();
    }).catch(function (err) {
      s.saving = false;
      if (isSignin(err)) { closeCard(); signedOut(); } else s.err.textContent = lostWords(err);
    });
  }

  /* ---------- the sheet: one tap, one dialog from the bottom of the screen ---------- */

  var sh = { dlg: null, head: null, back: null, title: null, sub: null, body: null, live: null, err: null, ctx: null, open: false, pushed: false, ignorePop: 0, leave: null, view: "", keepFocus: "", tile: "", drag: null, opener: null, file: null, peekText: null, peekBtn: null, peekTimer: 0, peekKey: "", shown: null };

  function icon(name) {
    var svg = document.createElementNS(SVGNS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "24");
    svg.setAttribute("height", "24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    var path = document.createElementNS(SVGNS, "path");
    path.setAttribute("d", ICONS[name]);
    svg.appendChild(path);
    return svg;
  }

  function buildSheet() {
    var d = el("dialog", "sheet");
    d.setAttribute("aria-labelledby", "hl-sheet-title");
    d.setAttribute("aria-describedby", "hl-sheet-sub");
    var head = el("div", "shead");
    var grab = sh.grab = button("", "grab", null);
    grab.setAttribute("aria-label", "Make this bigger");
    head.appendChild(grab);
    sh.back = button("", "backbtn", function () { backToMain(); });
    sh.back.appendChild(icon("back"));
    sh.back.appendChild(el("span", "", "Back"));
    sh.back.hidden = true;
    head.appendChild(sh.back);
    sh.title = el("h2", "");
    sh.title.id = "hl-sheet-title";
    head.appendChild(sh.title);
    var close = button("Close", "sclose", function () { closeSheet({}); });
    close.setAttribute("aria-label", "Close");
    head.appendChild(close);
    sh.shut = close;
    var peekbar = el("div", "peekbar");
    sh.peekText = el("p", "peektext");
    sh.peekBtn = button("Show the sheet", "primary", function () { endPeek(true); });
    peekbar.appendChild(sh.peekText);
    peekbar.appendChild(sh.peekBtn);
    var titles = el("div", "stitle");
    sh.sub = el("p", "ssub");
    sh.sub.id = "hl-sheet-sub";
    titles.appendChild(sh.sub);
    sh.body = el("div", "sbody");
    sh.live = el("div", "sr");
    sh.live.setAttribute("aria-live", "polite");
    [head, peekbar, titles, sh.body, sh.live].forEach(function (n) { d.appendChild(n); });
    sh.dlg = d;
    sh.head = head;
    d.addEventListener("close", function () { if (!d.open) teardown({}); });
    /* Escape closes here, at once, like every other way out: the dialog's own close fires "close" a moment later, and a
       key pressed in that moment lost its focus to focusBack. */
    d.addEventListener("cancel", function (e) {
      if (e.target !== d) return;
      /* The browser shuts it whatever is said here (a second Escape with nothing pressed between): with something unsaved, the "close" that follows asks, once. */
      if (!e.cancelable && sheetHeld()) return;
      e.preventDefault();
      closeSheet({});
    });
    d.addEventListener("click", function (e) {
      if (e.target !== d) return;
      var r = d.getBoundingClientRect();
      if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) return;
      retarget(e.clientX, e.clientY);
    });
    head.addEventListener("pointerdown", function (e) {
      if (panelMode()) return;
      var on = e.target.closest ? e.target.closest("button") : null;
      if (on && on !== grab) return;
      sh.swiped = false;
      sh.drag = { y: e.clientY, t: Date.now(), dy: 0 };
      if (head.setPointerCapture) head.setPointerCapture(e.pointerId);
      d.style.transition = "none";
    });
    head.addEventListener("pointermove", function (e) {
      if (!sh.drag) return;
      sh.drag.dy = Math.max(0, e.clientY - sh.drag.y);
      d.style.transform = "translateY(" + sh.drag.dy + "px)";
    });
    var drop = function () {
      if (!sh.drag) return;
      var g = sh.drag;
      sh.drag = null;
      d.style.transition = "";
      var fast = g.dy > 20 && g.dy / Math.max(1, Date.now() - g.t) > 0.6;
      if (g.dy > 80 || fast) closeSheet({});
      else {
        d.style.transform = "";
        sh.tapped = g.dy < 6;
        sh.swiped = !sh.tapped;
      }
    };
    /* On the click, not on the lift: a sheet that shrank first would leave the click on the page behind it, which closes the sheet. */
    head.addEventListener("click", function (e) {
      /* The handle is a button too: Enter, Space and a screen reader's press come with no drag before them. */
      if (sh.tapped || (e.target === grab && !sh.swiped)) sheetTall();
      sh.tapped = false;
      sh.swiped = false;
    });
    d.addEventListener("focusin", grabState);
    head.addEventListener("pointerup", drop);
    head.addEventListener("pointercancel", function () { if (sh.drag) sh.drag.dy = Math.max(6, sh.drag.dy); drop(); });
    /* A swipe on the sheet never moves the page behind it: where the body has nothing to scroll, the swipe does nothing. */
    d.addEventListener("touchmove", function (e) {
      var b = sh.body;
      /* Two fingers, or a page already zoomed in: the owner is zooming or moving about, which is never held back. */
      if (e.touches.length > 1 || (window.visualViewport && window.visualViewport.scale > 1)) return;
      if (e.target.closest && e.target.closest(sh.dlg.classList.contains("short") ? ".askline" : "textarea,.linephotos")) return;
      if (!b.contains(e.target) || b.scrollHeight <= b.clientHeight) { if (e.cancelable) e.preventDefault(); }
    }, { passive: false });
    ui.root.appendChild(d);
  }
  /* A screen that asks something opens tall when its answers would be under the fold. The next screen starts at its own height again. */
  function growSheet() {
    if (sh.dlg.classList.contains("tall") || sh.body.scrollHeight <= sh.body.clientHeight + 1) return;
    sh.dlg.classList.add("tall");
    sh.grown = true;
    if (sh.open) grabState();
  }
  /* A tap on the handle: a sheet whose content is cut off grows, and the next tap puts it back. */
  function sheetTall() {
    var cls = sh.dlg.classList;
    sh.grown = false;
    if (cls.contains("tall")) cls.remove("tall");
    else if (sh.body.scrollHeight > sh.body.clientHeight + 1) cls.add("tall");
    else return;
    grabState();
    reveal();
  }
  /* The handle is offered to a keyboard and a screen reader only while there is more to show, or a tall sheet to put back. */
  function grabState() {
    var tall = sh.dlg.classList.contains("tall");
    var can = tall || sh.body.scrollHeight > sh.body.clientHeight + 1;
    sh.grab.setAttribute("aria-expanded", String(tall));
    if (can || ui.root.activeElement === sh.grab) { sh.grab.removeAttribute("aria-hidden"); sh.grab.removeAttribute("tabindex"); }
    else { sh.grab.setAttribute("aria-hidden", "true"); sh.grab.setAttribute("tabindex", "-1"); }
  }
  function setTarget(node) {
    clearTarget();
    if (node) { node.setAttribute("data-hl-target", ""); sh.marked = node; }
  }
  function clearTarget() {
    if (sh.marked) sh.marked.removeAttribute("data-hl-target");
    sh.marked = null;
  }
  function leaveView() {
    var fn = sh.leave;
    sh.leave = null;
    sh.finish = null;
    if (fn) fn();
  }
  /* The page keeps its width minus the panel, so the thing being changed is never under it. */
  function panelRoom(on) {
    var room = on && panelMode() ? "24rem" : "";
    document.documentElement.style.paddingRight = room;
    /* The bar as well: none of its buttons is under the panel. */
    ui.bar.style.right = room;
  }
  /* While the chat stands open beside the page the bar is inside its dialog: everything outside an open dialog is out of the keyboard's reach. */
  function barBeside() {
    var beside = chatOpen() && panelMode() && !!ui.bar.showPopover;
    if (beside === (ui.bar.parentNode === sh.dlg)) return;
    var held = ui.bar.contains(ui.root.activeElement) ? ui.root.activeElement : null;
    if (beside) {
      ui.bar.setAttribute("popover", "manual");
      sh.dlg.appendChild(ui.bar);
      ui.bar.showPopover();
    } else {
      ui.bar.removeAttribute("popover");
      ui.root.insertBefore(ui.bar, sh.dlg);
    }
    if (held) held.focus({ preventScroll: true });
  }
  /* first is "more" or "ask" when the sheet is asked for that screen (from the words being typed); a sheet with no tap behind it (ctx.bare) starts at More. */
  function openSheet(ctx, first) {
    if (session) return;
    if (typedKind(ctx) && !first) first = "more";
    if (ctx.bare && first !== "quick" && first !== "ask") first = "more";
    clearHover();
    if (showBefore && !ctx.list) toggleBefore();
    var was = sh.open;
    if (was) leaveView();
    sh.ctx = ctx;
    setTarget(ctx.mark);
    /* A chat opened from the bar goes on about what the box was about. */
    if (!chat.keepAim && !(ctx.bare && lineHolds())) lineAim(ctx);
    if (!was) {
      sh.opener = ctx.node;
      sh.open = true;
      sheetEntry();
      openDialogs += 1;
      panelRoom(true);
      sh.dlg.showModal();
      lineHome();
      window.requestAnimationFrame(function () { if (sh.open) sh.dlg.classList.add("in"); });
    }
    sh.keepFocus = "";
    sh.lastAct = "";
    sh.tile = "";
    sh.mainId = "";
    sh.picked = "";
    /* More and Ask opened straight away have no screen under them: Back closes the sheet. */
    sh.alone = !!first;
    sh.dlg.classList.remove("tall");
    hintPlace();
    if (first === "goes") { sh.base = "goes"; linkView(ctx); }
    else if (first === "ask") askScreen(ctx);
    else if (first === "quick") quickView(ctx);
    else if (first) moreView(ctx);
    else renderMain();
  }
  /* The open sheet's own history entry, which the phone's Back uses up. A sheet opened while the one before it still steps back over its entry gets its own once that is over. */
  function sheetEntry() {
    if (!sh.open || sh.pushed) return;
    if (sh.ignorePop > 0) { afterPop(sheetEntry); return; }
    window.history.pushState({ hlSheet: 1 }, "");
    sh.pushed = true;
  }
  /* A sheet closes for one of: its Close button, Escape (the dialog's own), the phone's Back (popstate), a swipe down or a tap on the page behind it. */
  function closeSheet(opts) {
    if (sh.dlg.open) sh.dlg.close();
    teardown(opts || {});
  }
  /* Whether something typed on the open screen is not saved; the layers with such screens answer it. */
  function sheetHeld() { return false; }
  function teardown(opts) {
    if (!sh.open) return;
    sh.open = false;
    endPeek(false);
    clearShown();
    leaveView();
    lineHome();
    if (!opts.keepRoom) lineAimEnds();
    clearTarget();
    sh.dlg.classList.remove("in");
    sh.dlg.style.transform = "";
    sh.dlg.style.transition = "";
    sh.dlg.classList.remove("tall");
    sh.drag = null;
    openDialogs -= 1;
    if (!opts.keepRoom) panelRoom(false);
    if (sh.pushed && !opts.keepHistory) dropHistory();
    if (!opts.noFocus) focusBack();
    hintPlace();
    if (!opts.quiet) afterClose();
  }
  function dropHistory() {
    if (!sh.pushed) return;
    sh.pushed = false;
    sh.ignorePop += 1;
    window.history.back();
  }
  function onPop() {
    if (sh.ignorePop > 0) { sh.ignorePop -= 1; return; }
    if (sh.open) {
      /* The entry we pushed is already behind us. */
      sh.pushed = false;
      closeSheet({ fromPop: true });
      return;
    }
    location.reload();
  }
  function focusBack() {
    var n = sh.opener ? stopOf(sh.opener) : null;
    var ok = n && n.isConnected && n.matches && n.matches("a[href],button,input,select,textarea,summary,[tabindex]") && n.getClientRects().length > 0;
    if (ok) { n.focus({ preventScroll: true }); return; }
    var key = sh.ctx && sh.ctx.sectionKey;
    var m = key !== null && key !== undefined ? marks[key] : null;
    if (m && m.btn.isConnected) { m.btn.focus({ preventScroll: true }); return; }
    toBar();
  }
  /* The bar's button at a point. Everything behind an open dialog is out of reach of a hit test, so it is measured. */
  function barButtonAt(x, y) {
    if (ui.bar.contains(sh.dlg) || sh.dlg.contains(ui.bar)) return null;
    return Array.prototype.filter.call(ui.bar.querySelectorAll("button"), function (b) {
      var r = b.getBoundingClientRect();
      return !b.disabled && r.width > 0 && r.height > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    })[0] || null;
  }
  /* A tap behind the sheet closes it and opens it again for what is under the finger, so there is never a second sheet. */
  function retarget(x, y) {
    /* A form with something typed in it is saved first, when the tap goes on to another thing. */
    if (sh.finish && sh.finish.typed()) {
      var go = underPoint(x, y, sh.dlg);
      if (go) { sh.finish.save(go); return; }
    }
    /* One press is enough for the bar's own buttons too. Which one is read before the sheet closes: the ask line goes back to the bar then, and its buttons move. */
    var press = barButtonAt(x, y);
    closeSheet({ keepHistory: true, noFocus: true, keepRoom: true });
    var t = press ? null : document.elementFromPoint(x, y);
    var ctx = t && t !== ui.host ? ctxFor(t) : null;
    if (ctx && !typedKind(ctx)) { openSheet(ctx); return; }
    panelRoom(false);
    dropHistory();
    if (press) { press.focus({ preventScroll: true }); press.click(); return; }
    if (ctx) openThing(ctx);
  }
  /* How far down the site's own bar, or anything else of it that stays at the top of the screen, covers the page. Measured, for any site: a sticky one counts where it will stand. */
  function topCover(node) {
    var cover = 0;
    document.querySelectorAll("body *").forEach(function (n) {
      var cs = window.getComputedStyle(n);
      if ((cs.position !== "fixed" && cs.position !== "sticky") || cs.visibility === "hidden" || n === ui.host || n.hasAttribute("data-hl-strip") || (node && n.contains(node))) return;
      var r = n.getBoundingClientRect();
      if (r.height === 0 || r.height > window.innerHeight / 2 || r.width < window.innerWidth / 2) return;
      var top = cs.position === "sticky" ? parseFloat(cs.top) : r.top;
      if (!(top < window.innerHeight / 4) || (cs.position === "sticky" && n.closest("main") && r.top > top + 1)) return;
      cover = Math.max(cover, top + r.height);
    });
    return cover;
  }
  /* The scroll that puts a thing between the site's bar and bottom: its top when it is taller than that; no scroll for a thing that stays with the screen. */
  function scrollFor(n, bottom, centered) {
    if (fixedAbove(n)) return 0;
    var top = topCover(n) + 8;
    var room = bottom - 8 - top;
    var r = n.getBoundingClientRect();
    if (r.height > room) return r.top - top;
    if (centered) return r.top - top - (room - r.height) / 2;
    return r.bottom > bottom - 8 ? r.bottom - (bottom - 8) : r.top < top ? r.top - top : 0;
  }
  /* Where the page stops being seen while the sheet is open: at the sheet, or beside the panel at the bar. */
  function sheetEdge() {
    return window.innerHeight - (panelMode() ? ui.bar.offsetHeight : sh.dlg.offsetHeight);
  }
  /* The tapped thing sits above the sheet, whatever the sheet's height, and below the site's own bar. */
  function reveal() {
    if (!sh.open || !sh.ctx) return;
    window.requestAnimationFrame(function () {
      if (sh.open) grabState();
      bringNow(sh.ctx && sh.ctx.mark);
    });
    /* Opened right after another sheet closed: once more, when the page has been put back. */
    if (sh.ignorePop > 0) afterPop(function () { bringNow(sh.ctx && sh.ctx.mark); });
  }
  function bringNow(n) {
    if (!sh.open || !n || !n.isConnected) return;
    var dy = scrollFor(n, sheetEdge());
    if (Math.abs(dy) > 1) window.scrollBy({ top: dy, behavior: "instant" });
  }
  function sheetSay(text) {
    if (sh.err === lineErr || (sh.open && sh.err)) sh.err.textContent = text || "";
    else say(text);
  }
  /* ---------- A change you can see: Style and Looks change the page at once, so the sheet gets out of the way (build 9, F4) ---------- */

  function calmMotion() {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }
  function clearShown() {
    if (sh.shown) sh.shown.removeAttribute("data-hl-shown");
    sh.shown = null;
  }
  function isShowable(n) {
    if (!n || n.closest("[hidden]")) return false;
    var r = n.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && n.getClientRects().length > 0;
  }
  function firstShowable(selector, scope) {
    var list = (scope || document).querySelectorAll(selector);
    for (var i = 0; i < list.length; i++) if (isShowable(list[i])) return list[i];
    return null;
  }
  function rgbOf(hex) {
    var probe = document.createElement("span");
    probe.style.color = hex;
    ui.root.appendChild(probe);
    var v = window.getComputedStyle(probe).color;
    probe.remove();
    return v;
  }
  /* The first showable thing on the page that is drawn in this color: its text, fill, border or outline. */
  function drawnIn(hex, scope) {
    var rgb = rgbOf(hex);
    var list = scope.querySelectorAll("*");
    for (var i = 0; i < list.length && i < 1500; i++) {
      var n = list[i];
      if (!isShowable(n)) continue;
      var cs = window.getComputedStyle(n);
      var hit = cs.color === rgb || cs.backgroundColor === rgb || (parseFloat(cs.borderTopWidth) > 0 && cs.borderTopColor === rgb) || (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0 && cs.outlineColor === rgb);
      if (hit && n.tagName !== "SCRIPT" && n.tagName !== "STYLE") return n;
    }
    return null;
  }
  /* The part of the page a pick changes: where the color, the font or the logo shows first. */
  function changedNode(kind, hex) {
    var main = document.querySelector("main") || document.body;
    if (hex && (kind === "brand" || kind === "accent")) {
      var drawn = drawnIn(hex, main);
      if (drawn) return drawn;
    }
    /* "outline-" and "rust" are split: Tailwind scans this file, and the whole word would add an unused rule to every visitor's CSS. */
    var by = {
      brand: 'a[href], [class*="text-green"], [class*="border-green"], [class*="bg-green"], [class*="bg-tint"]',
      accent: '[class*="text-rust"], [class*="bg-rust"], [class*="border-rust"], [class*="outline-' + 'rust"], a[href]',
      display: "h1, h2, h3",
      body: "p, li",
      accentFont: '[class*="font-voice"], blockquote, em, [class*="italic"]',
      look: "h1, h2, h3"
    };
    if (kind === "logo") return firstShowable("header a[data-hl-logo], footer a[data-hl-logo]") || firstShowable("header");
    return firstShowable(by[kind] || "h1, h2, h3", main) || (kind === "accentFont" ? firstShowable(by.accentFont) : null) || firstShowable("h1, h2, h3", main) || firstShowable("h1, h2, h3");
  }
  function fixedAbove(n) {
    for (var a = n; a && a !== document.documentElement; a = a.parentElement) {
      var pos = window.getComputedStyle(a).position;
      if (pos === "fixed" || pos === "sticky") return true;
    }
    return false;
  }
  /* Scrolls so the node sits above the sheet, whatever the sheet's height right now. */
  function bringIntoView(n) {
    if (!n || !sh.open) return;
    window.requestAnimationFrame(function () { bringNow(n); });
  }
  /* After a pick: the changed part is marked and brought above the sheet. Unless motion is switched off, the sheet also lowers to a short peek (its heading, the picked row and Show the sheet) for four seconds or until tapped. */
  function showChange(kind, text, key, hex) {
    if (!sh.open) return;
    clearShown();
    var n = changedNode(kind, hex);
    if (n) { n.setAttribute("data-hl-shown", ""); sh.shown = n; }
    if (!calmMotion()) {
      sh.peekKey = key || "";
      sh.peekText.textContent = text;
      sh.dlg.classList.add("peek");
      if (sh.peekTimer) window.clearTimeout(sh.peekTimer);
      sh.peekTimer = window.setTimeout(function () { endPeek("timer"); }, 4000);
      sh.peekBtn.focus({ preventScroll: true });
    }
    bringIntoView(n);
  }
  /* The sheet comes back up: when restoring, focus returns to the control that was picked and the change is kept above the sheet. */
  function endPeek(restore) {
    if (sh.peekTimer) window.clearTimeout(sh.peekTimer);
    sh.peekTimer = 0;
    if (!sh.dlg || !sh.dlg.classList.contains("peek")) return;
    var held = ui.root.activeElement === sh.peekBtn;
    sh.dlg.classList.remove("peek");
    if (!restore || !sh.open) return;
    /* When the four seconds run out, focus moves only if it is still on Show the sheet; where the owner has gone, the sheet just comes back up. */
    if (restore === "timer" && !held) { bringIntoView(sh.shown); return; }
    var f = (sh.peekKey ? sh.body.querySelector('[data-act="' + sh.peekKey + '"]') : null) || sh.body.querySelector("button:not([aria-disabled=true]),input,textarea,select") || sh.back;
    if (f && f.isConnected) f.focus({ preventScroll: true });
    bringIntoView(sh.shown);
  }
  /* Back: from More or the chat to the thing's own screen (or out, when there is none); from any other screen to the one it was opened from. */
  function backToMain() {
    if (sh.view === "more" || sh.view === "ask") {
      if (sh.alone) { closeSheet({}); return; }
      sh.keepFocus = "more";
      renderMain();
      return;
    }
    sh.keepFocus = sh.tile || "";
    if (sh.base === "more") moreView(sh.ctx);
    else if (sh.base === "ask") askScreen(sh.ctx);
    else renderMain();
  }
  /* Shows one screen in the sheet in place of the one before (never a second dialog). The screen a tap opens (sh.mainId) has no Back and ends with the quiet row. A screen shown again in place (after a move, say) does not slide in a second time. */
  function showView(spec) {
    endPeek(false);
    leaveView();
    var again = sh.view === spec.id;
    sh.view = spec.id;
    sh.dlg.setAttribute("data-view", spec.id);
    sh.leave = spec.onLeave || null;
    sh.err = null;
    var main = sh.base === "main" && sh.mainId === spec.id;
    lineSay("");
    sh.n = 0;
    clear(sh.body);
    sh.body.classList.toggle("slide", !again);
    sh.dlg.classList.remove("own");
    if (sh.grown) sh.dlg.classList.remove("tall");
    sh.grown = false;
    sh.back.hidden = main || (spec.id === "more" && !!sh.ctx.bare) || (sh.base === "goes" && spec.id === "goes");
    sh.title.textContent = spec.title;
    sh.sub.textContent = spec.sub || "";
    sh.sub.hidden = !spec.sub;
    spec.nodes.forEach(function (n) { sh.body.appendChild(n); });
    /* A form with its own Save ends there: More under it would leave with nothing saved. */
    if (main && !spec.form) sh.body.appendChild(quietRow(function () { return sh.ctx; }));
    /* A form that is itself longer than the screen (a piece, the hours) scrolls either way, so it stays half the screen tall and the page shows what it changes. */
    if (main) {
      sh.dlg.classList.add("own");
      if (sh.body.scrollHeight > sh.body.clientHeight + 1) sh.dlg.classList.remove("own");
    }
    if (spec.tall) growSheet();
    sh.body.scrollTop = 0;
    if (!again) announce(spec.title);
    reveal();
    var f = spec.focus || sh.body.querySelector("button:not([aria-disabled=true]),input,textarea,select") || sh.back;
    /* Focus moves now, not a tick later: anything focused in between (a fast tap, a field being filled) would lose it. */
    if (sh.open && f.isConnected) f.focus({ preventScroll: true });
  }

  /* ---------- what was tapped, in plain words ---------- */

  function slotOf(node) {
    for (var i = 0; i < slots.length; i++) if (slots[i].node === node) return slots[i];
    return null;
  }
  function isDoc(slot) {
    return /^(item|settings):/.test(String(slot.target));
  }
  /* The name a change to a field goes by: its place in a list ("Question 2, answer"), else its plain word. */
  function changeName(field) {
    return field.row || field.word;
  }
  /* The thing at the start of a sentence: "This headline", "These words". */
  function thisThing(word) {
    return HLWords.thisThing(word);
  }
  /* The name the sheet gives a field, and which suggestions fit it: both from the word the Worker gives (src/edit-mode/owner-words.ts). */
  function fieldName(slot) {
    var word = slot.field.word;
    return { name: thisThing(word), kind: word === "Headline" || word === "Title" ? "headline" : word === "Button" ? "button" : word === "Photo" ? "photo" : "other" };
  }
  /* A section by its own words, never by its design's title: its heading as the page shows it now, in quotes, cut at 40 letters; "" when it has none. */
  function cutPart(text) {
    return HLWords.partHeading({ heading: String(text) });
  }
  function partWords(heading, which) {
    return HLWords.partOfPage(heading || "", which);
  }
  function sectionName(wrap, key) {
    var words1 = "";
    slots.forEach(function (s) {
      if (s.target === pagePath && (s.full === "/blocks/" + key + "/content/heading" || s.full === "/blocks/" + key + "/content/title")) words1 = visible(s, shown(s));
    });
    var e = entryByKey(key);
    if (!words1 && e && e.heading) words1 = e.heading;
    if (!words1 && !e && wrap) { var h = wrap.querySelector("h1,h2"); words1 = h ? h.textContent : ""; }
    words1 = cutPart(words1);
    /* Two parts of the page with one heading: which of them it is. */
    var which = words1 && e ? HLNames.partNames(entries()).get(e.key) : "";
    return which ? which : words1 ? "\u201c" + words1 + "\u201d" : "";
  }
  function sameSite(link) {
    try { return new URL(link.href, location.href).origin === location.origin; } catch (e) { return false; }
  }
  var WORDS_TAGS = "p,h1,h2,h3,h4,h5,h6,li,span,figcaption,blockquote,dt,dd,label";
  var FIXED_WORDS = "These words are part of the section's design, so they can't be changed here.";
  var FIXED_PHOTO = "This photo is part of the section's design, so it can't be changed here.";
  var EVERY_PAGE = "This is part of every page. Huston Logic can change it for you.";

  /* The marked fields the tap is inside, innermost first (only those the page has a slot for). */
  function markChain(t) {
    var out = [];
    for (var n = t.closest("[data-hl-f]"); n; n = n.parentElement ? n.parentElement.closest("[data-hl-f]") : null) {
      var s = slotOf(n);
      if (s && out.indexOf(s) < 0) out.push(s);
    }
    return out;
  }
  var BLOCK_WORDS = "p,h1,h2,h3,h4,h5,h6,li,figcaption,blockquote,dt,dd";
  /* A mark on a wrapper (a card, a link around a card) holds words that are not its own field: a tap on those words is not a tap on the wrapper (build 10, T2). */
  function holdsOther(node, t) {
    if (t === node || node.classList.contains("hl-rich")) return false;
    var inner = t.closest(BLOCK_WORDS);
    return !!inner && inner !== node && node.contains(inner) && inner.textContent.trim() !== "";
  }
  function cut(text, n) {
    var w = HLMarks.plainText(String(text)).replace(/\s+/g, " ").trim();
    return w.length > n ? w.slice(0, n - 1).trimEnd() + "…" : w;
  }
  /* Words cut back to a whole word, with one ellipsis character and no stray full stop before it. */
  function cutWords(text, n) {
    var w = HLMarks.plainText(String(text)).replace(/\s+/g, " ").trim();
    if (w.length <= n) return w;
    var head = w.slice(0, n - 1);
    var at = head.lastIndexOf(" ");
    if (at > n / 2) head = head.slice(0, at);
    return head.replace(/[\s.,;:!?-]+$/, "") + "…";
  }
  /* A thing under the tap, in plain words with its current words cut to 40 characters (build 10, T3). */
  function altName(a) {
    if (a.kind === "section") return PART;
    if (a.kind === "link") return a.card ? "This card's link" : "This link";
    var word = a.slot.field.word;
    if (a.slot.field.kind !== "text") return word;
    var w = cut(visible(a.slot, shown(a.slot)), 40);
    return w === "" ? word : word + " “" + w + "”";
  }

  /* A control of the site itself (the header's Menu button, a question's arrow, a form's box): it does what it does for a visitor. */
  var CONTROLS = "button,summary,input,select,textarea,label,audio,video,[role=button]:not([data-hl-editable])";
  /* The site's own control under the tap, or null. slot is the marked field under the same point: words or a photo inside a control are still edited. */
  function siteControl(t, slot) {
    var control = t.closest(CONTROLS);
    if (control && !(slot && control.contains(slot.node))) return control;
    /* A player's cover is a link with no words; its round play button plays, and so does the whole cover where it holds no photo to change. */
    var link = t.closest("a[href]");
    if (!link || sameSite(link) || link.textContent.trim() !== "" || !link.closest("[data-hl-b]")) return null;
    var first = t.firstElementChild;
    var onIcon = !!t.closest("svg") || (!!first && first.tagName.toLowerCase() === "svg");
    return !slot || onIcon ? link : null;
  }

  /* Names a tapped element and what the sheet will say about it; null means the tap is left alone (a control of the site, a summary that is not a field). */
  function ctxFor0(t) {
    if (!t || !t.closest) return null;
    var chain = markChain(t);
    var slot = null;
    for (var i = 0; i < chain.length; i++) {
      if (!holdsOther(chain[i].node, t)) { slot = chain[i]; break; }
    }
    if (siteControl(t, slot)) return null;
    var wrap = pageEl ? t.closest("[data-hl-b]") : null;
    if (wrap && !pageEl.contains(wrap)) wrap = null;
    var key = wrap ? wrap.getAttribute("data-hl-b") : null;
    var fresh = function (node) {
      return { node: node, mark: node, kind: "", slot: null, heading: "", note: "", sectionKey: key, sectionName: wrap ? sectionName(wrap, key) : "", href: "", outDoc: null, alts: null };
    };
    var slotCtx = function (s) {
      var c = fresh(s.node);
      c.slot = s;
      c.kind = s.field.kind === "text" ? "text" : s.field.kind === "image" ? "photo" : "date";
      c.heading = fieldName(s).name;
      return c;
    };
    var linkCtx = function (link) {
      var c = fresh(link);
      c.kind = "link";
      c.href = link.href;
      c.heading = "This link";
      if (!wrap) c.note = EVERY_PAGE;
      return c;
    };
    var sectionCtx = function () {
      var c = fresh(wrap);
      c.kind = "section";
      c.heading = PART;
      return c;
    };
    var ctx = fresh(t);
    var outNode = t.closest("[data-hl-docout]");
    var outItem = outNode ? docItemOfNode(outNode) : null;
    if (outItem) {
      ctx.kind = "outdoc";
      ctx.node = chain[0] ? chain[0].node : t;
      ctx.mark = outNode;
      ctx.outDoc = outItem;
      ctx.heading = "This " + outItem.word;
      ctx.note = "This " + outItem.word + " is taken out and not published. It leaves the page when you publish. Take it back to change its words.";
      return ctx;
    }
    var link = t.closest("a[href]");
    var sameLink = link && sameSite(link) && !(slot && slot.node !== link && slot.node.contains(link)) ? link : null;
    var hours = t.closest('[data-hl-doc="settings:business"] [data-hl-f="/hours"],[data-hl-doc="settings:business"] [data-hl-f="/specialHours"]');
    /* A logo picture can have the business name in words beside it, as a field of its own: those words are typed like any others. */
    if (link && link.hasAttribute("data-hl-logo") && link.querySelector("img") && brandOf() && (!slot || slot.node === link)) {
      ctx.kind = "logo";
      ctx.mark = link;
      ctx.node = link;
      ctx.heading = "This logo";
    } else if (hours && st && st.business) {
      ctx.kind = "hours";
      ctx.mark = hours;
      ctx.node = hours;
      ctx.heading = "These hours";
    } else if (slot) ctx = slotCtx(slot);
    else if (t.closest("summary")) return null;
    else if (sameLink) ctx = linkCtx(sameLink);
    else if (wrap) {
      if (t.tagName === "IMG") {
        ctx.kind = "fixed";
        ctx.mark = t;
        ctx.heading = "This photo";
        ctx.note = FIXED_PHOTO;
      } else {
        var words1 = t.closest(WORDS_TAGS);
        if (words1 && wrap.contains(words1) && words1.textContent.trim() !== "") {
          ctx.kind = "fixed";
          ctx.mark = words1;
          ctx.heading = "These words";
          ctx.note = FIXED_WORDS;
        } else ctx = sectionCtx();
      }
    } else {
      ctx.kind = "page";
      ctx.mark = t.closest("a,button,img,p,h1,h2,h3,h4,h5,h6,li,span") || t;
      ctx.heading = "This page";
      ctx.note = placeWord(ctx.mark) === DESIGN_PART ? (t.tagName === "IMG" ? FIXED_PHOTO : FIXED_WORDS) : EVERY_PAGE;
    }
    if (wrap && ctx.kind !== "page") {
      /* Everything changeable under the finger: each marked field it is inside, a link around it that is not the button's own, then the section. The row shows only when there is more than one thing besides the section. */
      var things = chain.map(function (s) { return { kind: "slot", slot: s, ctx: null }; });
      if (sameLink && !chain.some(function (s) { return /\/label$/.test(String(s.ptr)) && s.node.closest("a[href]") === sameLink; })) {
        things.push({ kind: "link", link: sameLink, card: !!sameLink.querySelector(BLOCK_WORDS), ctx: null });
      }
      if (sameLink && ctx.kind === "link" && !things.some(function (a) { return a.kind === "link"; })) things.push({ kind: "link", link: sameLink, card: !!sameLink.querySelector(BLOCK_WORDS), ctx: null });
      if (ctx.kind === "fixed") things.push({ kind: "fixed", ctx: ctx });
      if (things.length > 1) {
        things.push({ kind: "section", ctx: null });
        things.forEach(function (a) {
          if (a.kind === "fixed") { a.ctx.alts = things; a.name = "These words"; return; }
          if (a.kind === "slot") a.ctx = ctx.slot === a.slot ? ctx : slotCtx(a.slot);
          else if (a.kind === "link") a.ctx = ctx.kind === "link" && ctx.node === a.link ? ctx : linkCtx(a.link);
          else a.ctx = ctx.kind === "section" ? ctx : sectionCtx();
          a.ctx.alts = things;
          a.name = altName(a);
        });
        ctx.alts = things;
      }
    }
    return ctx;
  }
  /* A tap inside a catalog piece (a gallery card or the piece's own page) says which piece, so the sheet can offer the Piece tile first. */
  function ctxFor(t) {
    var c = ctxFor0(t);
    if (!c || !BOOT.catalog) return c;
    var n = t.closest('[data-hl-doc^="item:catalog/"]');
    var m = n ? /^item:catalog\/([a-z0-9-]+)$/.exec(String(n.getAttribute("data-hl-doc"))) : null;
    if (!m) return c;
    c.piece = m[1];
    /* Words of the piece are typed like any others; anything else of it opens the piece's own screen. */
    if (c.kind !== "text" && c.kind !== "logo") {
      c.kind = "piece";
      c.note = "";
      c.heading = "This " + catWord();
    }
    if (c.alts) c.alts.forEach(function (a) { if (a.ctx) a.ctx.piece = m[1]; });
    return c;
  }
  /* Words, prices and days open ready to type or pick; everything else has a screen of its own. */
  function typedKind(ctx) {
    return ctx.kind === "text" || ctx.kind === "date";
  }
  function openFor(slot) {
    var ctx = ctxFor(slot.node);
    if (ctx) openThing(ctx);
  }
  /* The one way in for a tap, a key press or a link into the demo: words start typing at once, and everything else opens the sheet on its own screen (build 12). */
  function openThing(ctx) {
    if (session) return;
    clearHover();
    if (typedKind(ctx)) changeWords(ctx.slot, ctx);
    else openSheet(ctx);
  }
  /* With a mouse, the thing a click would pick is outlined before the click (never a change to the site's own styles: one attribute the editor's style reads). */
  var hovered = null;
  function clearHover() {
    if (hovered) hovered.removeAttribute("data-hl-hover");
    hovered = null;
  }
  function onHover(e) {
    if (e.pointerType !== "mouse" || !window.matchMedia || !window.matchMedia(HOVER_QUERY).matches) return;
    var t = e.target;
    if (!t || !t.closest || session || sh.open || dead || !st || t === ui.host || t.closest("#hl-edit-host") || t.hasAttribute("data-hl-strip")) { clearHover(); return; }
    var ctx = ctxFor(t);
    var mark = ctx ? ctx.mark : null;
    if (mark === hovered) return;
    clearHover();
    if (mark && mark.setAttribute) { mark.setAttribute("data-hl-hover", ""); hovered = mark; }
  }
  /* The one click listener: a tap on the page opens what is under the finger. */
  /* Leaving the page from the sheet: its pushed history entry is replaced by the target, so Back from there returns to this page. */
  function leaveTo(href) {
    var replace = sh.pushed;
    closeSheet({ noFocus: true, keepHistory: true, quiet: true });
    if (replace) location.replace(href);
    else location.assign(href);
  }
  /* What Enter on a link opens: its own words (a button's, a post's title), else what a tap on the link itself opens. */
  function linkCtxOf(link) {
    var words1 = slots.filter(function (s) { return s.stop === link && s.node.isConnected; })[0];
    return ctxFor(words1 ? words1.node : link);
  }
  /* The editor's own part of the page: its bar, its sheets and what it draws beside things. */
  function ours(t) { return t === ui.host || (!!t.closest && !!t.closest("#hl-edit-host,[data-hl-strip]")); }
  function onTap(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    if (ours(t)) return;
    /* The finger went down on the editor, and what it was on has moved since: the click the browser gives the page instead is nobody's tap. */
    if (e.detail > 0 && lastDown && ours(lastDown)) { e.preventDefault(); e.stopPropagation(); return; }
    var link = t.closest("a[href]");
    if (dead || !st) { fullNavigation(e, link); return; }
    if (session) {
      /* A click no pointer made (a key's, a script's) is never a tap outside. Typing a Space in a question clicks the summary around it in some browsers: the words stay open, and the answer neither opens nor closes. */
      if (e.detail === 0) { e.preventDefault(); e.stopPropagation(); return; }
      /* A click outside saves, as Done does, and goes on to the thing that was clicked when it can change; a selection dragged out of the words is not a click. */
      e.preventDefault();
      if (session.card || session.slot.node.contains(t)) return;
      e.stopPropagation();
      if (lastDown && session.slot.node.contains(lastDown)) return;
      finishEdit(true, thingUnder(t, e.clientX, e.clientY));
      return;
    }
    if (e.detail === 0 && link && !t.closest("[data-hl-f]")) {
      /* Enter on a link does what a tap on it does. The browser's own ways (Ctrl or Cmd and Enter) and a link to a place on this page are left alone. */
      var opens = e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || (link.hash !== "" && sameSite(link) && link.pathname === location.pathname) ? null : linkCtxOf(link);
      if (opens) { e.preventDefault(); e.stopPropagation(); openThing(opens); }
      else fullNavigation(e, link);
      return;
    }
    var ctx = ctxFor(t);
    if (!ctx) return;
    e.preventDefault();
    e.stopPropagation();
    openThing(ctx);
  }

  /* ---------- the sheet's first screen: the tiles (build 6) ---------- */

  var FROZEN_GOING = "This change is being published, so sections can't change until it is live.";
  var FROZEN = FROZEN_GOING;

  function addAct(parent, label, run, reason, key) {
    var b = button(label, "act", null);
    if (key) b.setAttribute("data-act", key);
    parent.appendChild(b);
    if (reason) {
      var p = el("p", "why", reason);
      sh.n = (sh.n || 0) + 1;
      p.id = "hl-why-" + sh.n;
      b.setAttribute("aria-disabled", "true");
      b.setAttribute("aria-describedby", p.id);
      b.addEventListener("click", function () { announce(reason); });
      parent.appendChild(p);
    } else b.addEventListener("click", function () { sh.lastAct = key || ""; run(); });
    return b;
  }
  /* A big one-word tile: an icon, the word, its own color. One word, so its name is the word. */
  function addTile(parent, label, kind, key, run, hero) {
    var b = button("", "tile t-" + kind + (hero ? " hero" : ""), null);
    b.appendChild(icon(kind));
    b.appendChild(el("span", "", label));
    b.setAttribute("data-act", key);
    b.addEventListener("click", function () { sh.tile = key; sh.lastAct = key; run(); });
    parent.appendChild(b);
    return b;
  }
  function askOn() { return !!ASKHOOK && ASKHOOK.on(); }
  function askCredits() { return askOn() ? ASKHOOK.credits() : null; }
  function askLeft() {
    var c = askCredits();
    return !!c && c.left > 0 && c.dailyLeft > 0;
  }
  function askRowsOk() { return askOn() && askLeft() && !!st && !!st.page && !noAskHere; }
  function suggestOk(slot) {
    if (!askRowsOk() || isDoc(slot) || slot.target !== pagePath) return false;
    return !EXTRA.fileOnly || /^\/blocks\/\d+\//.test(slot.full);
  }
  function lastAddable() {
    var live = liveEntries();
    for (var i = live.length - 1; i >= 0; i--) {
      if ((pieceFor(live[i].type, null) || {}).position !== "last") return live[i];
    }
    return null;
  }
  /* The page-file index of a section (a number), or the id of one the owner added ("@" and six letters or digits), or null. */
  function blockOf(key) {
    if (key === null || key === undefined) return null;
    var k = String(key);
    if (/^\d+$/.test(k)) return parseInt(k, 10);
    return /^@[a-z0-9]{6}$/.test(k) ? k : null;
  }
  function aimFor(ctx) {
    if (ctx.piece) return { block: null, text: "About this " + catWord() };
    var n = blockOf(ctx.sectionKey);
    if (ctx.kind === "text" && n !== null) return { block: n, text: "About " + ctx.heading.toLowerCase() + (ctx.sectionName ? ", in " + ctx.sectionName : "") };
    if (ctx.kind === "text") return { block: null, text: "About the whole page" };
    if (ctx.kind === "page") return { block: null, text: "About the whole page" };
    return { block: n, section: n !== null, text: n === null ? "About the whole page" : "About " + PART.toLowerCase() + (ctx.sectionName ? ": " + ctx.sectionName : "") };
  }
  var DESIGN_PART = "Part of the design";
  /* Where a thing on every page is: what comes before the page's own part, or after it. Anything inside it is part of the design. */
  function placeWord(node) {
    var main = document.querySelector("main");
    if (!main || main.contains(node)) return DESIGN_PART;
    return main.compareDocumentPosition(node) & 2 ? "Top of every page" : "Bottom of every page";
  }
  /* The small heading of the tiles: one or two words for what was tapped. */
  function headWord(ctx) {
    if (ctx.kind === "fixed") return DESIGN_PART;
    if (ctx.kind === "page") return ctx.mark ? placeWord(ctx.mark) : "This page";
    if (ctx.kind === "section") return PART;
    var w = String(ctx.heading).replace(/^(This|These) /, "");
    return w.charAt(0).toUpperCase() + w.slice(1);
  }
  /* What a request to Huston Logic says was tapped: the heading word and the section's name. */
  function whatOf(ctx) {
    if (ctx.kind === "section") return PART + (ctx.sectionName ? ": " + ctx.sectionName : "");
    return (ctx.kind === "fixed" ? ctx.heading : headWord(ctx)) + (ctx.sectionName ? ", in " + ctx.sectionName : "");
  }
  /* Which one it was, for a request: the thing's own pointer, or its place among the same tags of its part of the page, and its picture's
     file. Two pictures of one part go by the same name (whatOf), and only this tells them apart. "" when nothing was tapped. */
  function atOf(ctx) {
    var m = ctx.mark;
    if (!m || !m.closest) return "";
    var at = "";
    if (ctx.slot) at = String(ctx.slot.full);
    else {
      var wrap = m.closest("[data-hl-b]");
      at = wrap ? "/blocks/" + wrap.getAttribute("data-hl-b") : "";
      if (m !== wrap) at += (at ? ", " : "") + m.tagName.toLowerCase() + " " + (Array.prototype.indexOf.call((wrap || document).querySelectorAll(m.tagName), m) + 1);
    }
    var img = m.tagName === "IMG" ? m : ctx.kind === "photo" ? m.querySelector("img") : null;
    var src = img ? img.getAttribute("src") || "" : "";
    if (src && !/^(data|blob):/.test(src)) at += ", " + src;
    return at.slice(0, 160);
  }
  /* A thing that cannot change here: no hero tile, one plain line, and a way to ask Huston Logic. */
  function unchangeable(ctx) {
    return ctx.kind === "fixed" || ctx.kind === "page";
  }
  function creditNote(parent) {
    var c = askCredits();
    if (askOn() && !noAskHere && c && !askLeft() && st && st.page) parent.appendChild(el("p", "quiet", "Asks are back " + c.renews + "."));
  }
  /* More than one changeable thing under the tap: the others, in plain words. Tapping one re-opens the sheet on it (build 10, T3). */
  function altRow(ctx) {
    var group = el("div", "grp");
    group.setAttribute("role", "group");
    group.setAttribute("aria-labelledby", "hl-alts-label");
    var lab = el("p", "cl", "Something else here?");
    lab.id = "hl-alts-label";
    group.appendChild(lab);
    ctx.alts.forEach(function (a, i) {
      if (a.ctx === ctx) return;
      var b = button(a.name, "act", function () { openThing(a.ctx); });
      b.setAttribute("data-act", "alt-" + i);
      group.appendChild(b);
    });
    return group;
  }
  /* ---------- the screen a tap opens: what can be done with that one thing, then Ask and More (build 12) ---------- */

  /* More, the quiet way on at the end of every thing's own screen and under the words being typed. ctxNow answers what it is about; leave runs first when words are being typed. */
  function quietRow(ctxNow, leave) {
    var row = el("div", "quietrow");
    var b = button("More", "quietbtn", function () {
      if (leave) leave("more"); else moreView(ctxNow());
    });
    b.setAttribute("data-act", "more");
    row.appendChild(b);
    return row;
  }
  /* Buttons side by side; each [label, key, run, reason]. A reason switches its button off, and one reason shared by several is said once, under the last row. */
  function pairs(host, rows) {
    var said = {};
    rows.forEach(function (items) {
      var row = el("div", "pair");
      items.forEach(function (it) {
        var b = button(it[0], "act", null);
        b.setAttribute("data-act", it[1]);
        if (it[3]) {
          if (!said[it[3]]) {
            sh.n = (sh.n || 0) + 1;
            said[it[3]] = el("p", "why", it[3]);
            said[it[3]].id = "hl-why-" + sh.n;
          }
          b.setAttribute("aria-disabled", "true");
          b.setAttribute("aria-describedby", said[it[3]].id);
          b.addEventListener("click", function () { announce(it[3]); });
        } else b.addEventListener("click", function () { sh.lastAct = it[1]; sh.tile = it[1]; it[2](); });
        row.appendChild(b);
      });
      host.appendChild(row);
    });
    Object.keys(said).forEach(function (k) { host.appendChild(said[k]); });
  }
  function renderMain() {
    var ctx = sh.ctx;
    if (!ctx) return;
    endPeek(false);
    leaveView();
    sh.base = "main";
    sh.view = "main";
    sh.n = 0;
    lineSay("");
    clear(sh.body);
    sh.body.classList.remove("slide");
    sh.dlg.classList.add("own");
    sh.back.hidden = true;
    sh.title.textContent = headWord(ctx);
    sh.sub.textContent = ctx.kind === "section" ? ctx.sectionName : ctx.kind === "item" ? firstWordsOf(ctx.item) : "";
    sh.sub.hidden = sh.sub.textContent === "";
    sh.err = el("p", "err");
    sh.err.setAttribute("role", "alert");
    /* Two things have a screen of their own already: it is the thing's screen, with the quiet row under it. The hours and the announcement have theirs in the hours layer. */
    if (ctx.kind === "logo") {
      var fixed = brandOf().fixed;
      sh.mainId = fixed ? "style" : "logo";
      if (fixed) styleView(ctx); else logoView(ctx);
      return;
    }
    if (ctx.kind === "piece") {
      sh.mainId = "piece";
      pieceView(ctx.piece);
      return;
    }
    if (ctx.kind === "docform") {
      sh.mainId = "add-doc";
      addDocView(ctx.col, ctx.fresh);
      return;
    }
    var body = sh.body;
    if (ctx.note) body.appendChild(el("p", "snote", ctx.note));
    if (ctx.kind === "photo") photoMain(body, ctx);
    else if (ctx.kind === "section") sectionMain(body, ctx);
    else if (ctx.kind === "item") itemMain(body, ctx);
    else if (ctx.kind === "menulink") menuMain(body, ctx);
    else if (ctx.kind === "link") addAct(body, "Go to this page", function () { leaveTo(ctx.href); }, "", "go");
    else if (ctx.kind === "outdoc") addAct(body, "Take back", function () { restoreDoc(ctx.outDoc); }, lay.frozen ? FROZEN : "", "doc-back");
    else sendRow(body, ctx);
    if (ctx.kind !== "section") dayRow(body, ctx);
    body.appendChild(sh.err);
    body.appendChild(quietRow(function () { return sh.ctx; }));
    body.scrollTop = 0;
    reveal();
    var f = sh.keepFocus ? body.querySelector('[data-act="' + sh.keepFocus + '"]') : null;
    sh.keepFocus = "";
    if (!f) f = body.querySelector("button:not([aria-disabled=true])");
    if (sh.open && f && f.isConnected) f.focus({ preventScroll: true });
  }
  function sendRow(parent, ctx) {
    var send = personButton("act askrow", function () { sh.lastAct = "send"; sh.tile = "send"; sendView(ctx); });
    send.setAttribute("data-act", "send");
    parent.appendChild(send);
  }
  /* A section: move it, hide it, take it out. Its design and the rest are under More. */
  function sectionMain(body, ctx) {
    if (ctx.mark && ctx.mark.querySelectorAll && Array.prototype.some.call(ctx.mark.querySelectorAll("img"), function (i) { return !i.closest("[data-hl-f]"); })) {
      body.appendChild(el("p", "snote", "Some photos in this section are part of its design and can't be changed here."));
    }
    var e = entryByKey(ctx.sectionKey);
    if (!e || e.removed || !st || !st.layout) { body.appendChild(el("p", "snote", "This section can't change here.")); return; }
    partPairs(body, e);
    dayRow(body, ctx);
  }
  /* The five things every part of the page can do, each off with its reason where it cannot. */
  function partPairs(body, e) {
    var why = lay.frozen ? FROZEN : "";
    pairs(body, [
      [["Move up", "up", function () { moveSection(e, "up"); }, why || e.up], ["Move down", "down", function () { moveSection(e, "down"); }, why || e.down]],
      [["Duplicate", "copy", function () { duplicateSection(e); }, why || e.dup]],
      [["Hide", "hide", function () { toggleSection(e, true, true); }, why || hideWhyOf(e)], ["Remove", "remove", function () { removeSection(e); }, why || e.keep]]
    ]);
  }
  /* The first thing in More: the part of the page the tapped thing sits in, by the words at its top, with its five buttons and its design. From the part's own sheet, which has the five, only its design. */
  function partGroup(body, ctx) {
    var e = ctx.sectionKey !== null && !ctx.bare ? entryByKey(ctx.sectionKey) : null;
    if (!e || e.removed || !st || !st.layout) return;
    var group = el("div", "grp");
    group.setAttribute("role", "group");
    group.setAttribute("aria-labelledby", "hl-part-label");
    var head = el("h3", "part", PART);
    head.id = "hl-part-label";
    group.appendChild(head);
    if (ctx.sectionName) group.appendChild(el("p", "partsub", ctx.sectionName));
    if (ctx.kind !== "section") { partPairs(group, e); dayRow(group, ctx); }
    addAct(group, DESIGN_ROW, function () { sh.tile = "design"; designView(ctx); }, lay.frozen ? FROZEN : "", "design");
    body.appendChild(group);
  }
  var DESIGN_ROW = "How this part looks";
  function hideWhyOf(e) {
    return e.keep;
  }
  /* A photo: as it shows, one big button, and its two smaller ones. After a pick the screen asks whether the old description still fits. */
  function photoMain(body, ctx) {
    var slot = ctx.slot;
    var cur = shown(slot) || {};
    var picked = sh.picked === slot.full;
    var frame = el("div", picked ? "pframe small" : "pframe");
    frame.style.aspectRatio = String(slot.field.shape || "4:3").replace(":", " / ");
    var img = el("img", "");
    img.setAttribute("alt", String(cur.alt || ""));
    img.setAttribute("src", previewUrl(cur.src));
    img.style.objectPosition = cur.focus || "center";
    frame.appendChild(img);
    body.appendChild(frame);
    var note = el("p", "help");
    var err = sh.err;
    /* Off while a chosen photo goes in: what they save would be lost under it, or go on the photo before. */
    var small = [];
    var choose = button("Choose a photo", picked ? "act big" : "primary big", null);
    choose.setAttribute("data-act", "choose");
    if (BOOT.uploadsOn) {
      choose.addEventListener("click", function () {
        if (choose.getAttribute("aria-disabled") === "true") return;
        sh.lastAct = "choose";
        chooseFile("image/*", function (input) { placePhoto(ctx, input, note, err, function (on) { [choose].concat(small).forEach(function (b) { busyOf(b)(on); }); }); });
      });
    }
    if (picked) {
      var kept1 = el("p", "snote");
      kept1.setAttribute("role", "status");
      body.appendChild(kept1);
      savedSay(kept1, NOT_YET);
      var ask = el("div", "stillfits");
      ask.appendChild(el("p", "", "Does the description still fit?"));
      ask.id = "hl-still-fits";
      ask.appendChild(el("p", "said", "\u201c" + cutWords(cur.alt, 90) + "\u201d"));
      ask.appendChild(el("p", "help", "It is read aloud to people who can't see the photo."));
      body.appendChild(ask);
    }
    body.appendChild(choose);
    if (!BOOT.uploadsOn) {
      var off = el("p", "why", NO_UPLOADS);
      off.id = "hl-why-choose";
      choose.setAttribute("aria-disabled", "true");
      choose.setAttribute("aria-describedby", off.id);
      choose.addEventListener("click", function () { announce(NO_UPLOADS); });
      body.appendChild(off);
    }
    body.appendChild(note);
    /* One under the other: side by side, "Choose what shows" would wrap on a phone. */
    var row = el("div", "");
    var go = function (label, key, primary, run) {
      var b = button(label, primary ? "primary act mid" : "act mid", function () { if (b.getAttribute("aria-disabled") === "true") return; sh.lastAct = key; sh.tile = key; run(); });
      b.setAttribute("data-act", key);
      if (picked && key === "describe") b.setAttribute("aria-describedby", "hl-still-fits");
      small.push(b);
      row.appendChild(b);
    };
    go("Choose what shows", "focus", false, function () { focusView(slot); });
    go("Describe it", "describe", picked, function () { altView(slot); });
    body.appendChild(row);
  }
  /* A chosen file goes on the page as soon as it is in, with the description and the crop the old photo had. One with no description that says something goes on to Describe it. */
  function placePhoto(ctx, input, note, err, busy) {
    var slot = ctx.slot;
    var chosen = { id: null };
    var here = function () { return sh.open && sh.ctx === ctx && sh.view === "main"; };
    /* A photo can take a while. An error is said on the photo's screen, or in the bar when the owner has gone on. */
    var tell = function (text) { if (here() || !text) err.textContent = text || ""; else say(text); };
    var ctl = {
      error: tell,
      busy: busy,
      close: function () { closeSheet({}); },
      done: function (rec) {
        /* As they are now, not as they were when the upload began. */
        var old = shown(slot) || {};
        var describe = function () {
          if (here()) pickDescribe(slot, rec, input.focus);
          else say(PHOTO_WORDS);
        };
        if (String(old.alt || "").trim() === "") { describe(); return; }
        savePhoto(slot, { src: "upload:" + rec.id, alt: old.alt, focus: input.focus || old.focus || "center" }, err, busy, {
          tell: tell,
          done: function () {
            if (!here()) return;
            sh.picked = slot.full;
            sh.keepFocus = "describe";
            renderMain();
          },
          refused: function (text) {
            if (text !== PHOTO_WORDS) return false;
            describe();
            return true;
          }
        });
      }
    };
    upload(input, ctl, document.createElement("img"), note, chosen);
  }

  /* ---------- More: everything else, on the big tiles (build 6's first screen) ---------- */

  function moreView(ctx) {
    sh.base = "more";
    var body = el("div", "");
    var slot = ctx.slot;
    var enter = function (key, run) { return function () { sh.tile = key; run(); }; };
    var row = function (host, label, key, run, why) { addAct(host, label, enter(key, run), why || "", key); };
    itemGroup(body, ctx);
    partGroup(body, ctx);
    if (ctx.alts) body.appendChild(altRow(ctx));
    if (slot && slot.target === "settings:business") body.appendChild(el("p", "snote", EVERY_LINE));
    if (ctx.kind === "piece" && ctx.href) row(body, "Go to this page", "go", function () { leaveTo(ctx.href); });
    if (ctx.kind === "text" && !SAMPLES && suggestOk(slot)) suggestChips(body, ctx);
    if (ctx.kind === "text" && lookable(slot)) row(body, "How it looks", "looks", function () { lookView(ctx); });
    if (ctx.kind === "photo" && FILES_ON) row(body, "Pick from your files", "pick", function () { filesView(ctx, slot); }, filesOn() ? "" : NO_UPLOADS);
    addRows(ctx).forEach(function (a) { row(body, a.label, a.key, a.run, a.why); });
    moreTiles(ctx, body);
    sendRow(body, ctx);
    var err = el("p", "err");
    err.setAttribute("role", "alert");
    var key = sh.keepFocus;
    sh.keepFocus = "";
    showView({ id: "more", title: "More", nodes: [body, err], focus: key ? body.querySelector('[data-act="' + key + '"]') : null });
    sh.err = err;
  }
  /* The tiles: the foot of More, and of Quick changes (build 12). Each ends with its own way to a person. */
  function moreTiles(ctx, body) {
    var grid = el("div", "tiles");
    if (BOOT.catalog && !CAT.data && !CAT.loading) loadCatalog().catch(function () {});
    if (BOOT.catalog && ctx.piece) addTile(grid, "Piece", "piece", "piece", function () { pieceView(ctx.piece); });
    addTile(grid, "Switch page", "page", "page", function () { pageView(ctx); });
    if ((st && st.layout) || BOOT.catalog) addTile(grid, "New", "new", "new", function () { newView(ctx); });
    if (FILES_ON) addTile(grid, "Files", "files", "files", function () { filesView(ctx); });
    if (!OWN_PAGE) {
      addTile(grid, "Style", "style", "style", function () { styleView(ctx); });
      addTile(grid, "Business", "business", "business", function () { businessView(ctx); });
    }
    if (BOOT.catalog) addTile(grid, "Catalog", "catalog", "catalog", function () { catalogView(ctx); });
    body.appendChild(grid);
  }
  /* What the tapped section can take one more of, straight from More: a team member, a question. A refused one is under New, with its reason. */
  function addRows(ctx) {
    var out = [];
    if (lay.frozen) return out;
    collectionsOf(ctx.sectionKey).forEach(function (c) {
      if (c.canAdd) out.push({ label: "Add " + withA(c.word), key: "add-one", why: "", run: function () { addDocView(c); } });
    });
    listsOf(ctx.sectionKey).forEach(function (l) {
      if (l.canAdd) out.push({ label: addLabel(l), key: "add-" + l.pointer.slice(1), why: "", run: function () { addItem(l); } });
    });
    return out;
  }
  function lookView(ctx) {
    var errBox = { n: null };
    var host = el("div", "");
    host.appendChild(lookGroup(ctx.slot, errBox));
    var nodes = screenNodes(host);
    errBox.n = nodes[1];
    showView({ id: "look", title: "How it looks", sub: quoted(ctx.slot), nodes: nodes });
  }

  /* Ready-made asks for the words that were tapped, under More. */
  function suggestChips(parent, ctx) {
    var kind = fieldName(ctx.slot).kind;
    var all = { punchier: "Punchier", shorter: "Shorter", friendlier: "Friendlier", typos: "Fix typos" };
    var order = kind === "headline" ? ["punchier", "shorter", "friendlier", "typos"] : kind === "button" ? ["punchier", "shorter", "typos"] : ["shorter", "friendlier", "typos"];
    var group = el("div", "chipgroup");
    group.setAttribute("role", "group");
    group.setAttribute("aria-labelledby", "hl-chips-label");
    var lab = el("p", "cl", "Have the AI write it (each uses 1 ask):");
    lab.id = "hl-chips-label";
    group.appendChild(lab);
    var chips = el("div", order.length === 4 ? "chips four" : "chips");
    order.forEach(function (style) {
      var chip = button(all[style], "chip", function () { sh.lastAct = "chip-" + style; sh.tile = "chip-" + style; suggestView(ctx, style, all[style]); });
      chip.setAttribute("data-act", "chip-" + style);
      chips.appendChild(chip);
    });
    group.appendChild(chips);
    parent.appendChild(group);
  }
  /* ---------- the ask box: one box, always on the screen (build 13) ---------- */

  /*HL_FREE*/
  /* One name for each thing (build 13): Send asks the AI; "Send to a person" reaches Huston Logic, always with its own line. */
  var PERSON = "Send to a person";
  var PERSON_LINE = "Goes to Grant at Huston Logic. He replies by email within two business days.";
  var LINE_THIS = "Ask about this…";
  var LINE_PLACE = "Ask for a change…";
  var LINE_SHORT = "Ask…";
  var LINE_LABEL = "Ask for a change";
  var LINE_ANSWER = "Your answer";
  var LINE_WHOLE = "About the whole page";
  var MIC_HELP = "Use the microphone key on your keyboard to speak.";
  var NO_ASKBOX = "That needs the ask box, which isn't on for this site.";
  var LINE_HINT = "Enter sends. Shift+Enter starts a new line.";
  var BUSY_WORDS = "One moment, then try again.";
  var LINE_KEY = "hl-ask-box";
  var LINE_PHOTOS = 12;
  var LINE_PHOTO_TYPES = "image/jpeg,image/png,image/webp,image/heic";
  /* ctx: what the ask is about, from the last tap; tappedNow: it was tapped since the last message was sent. photos: what goes along,
     each { key, id, name, url, state: "reading" | "sending" | "ready" | "bad", why, file }. */
  var line = { wrap: null, chipText: null, chipClear: null, label: null, box: null, mic: null, send: null, add: null, strip: null, status: null, count: null, us: null, usWrap: null, chip: { on: false, text: LINE_WHOLE, block: null, tapped: null }, ctx: null, tappedNow: false, photos: [], going: false, sendAfter: false, rec: null, listening: false, level: 0, busy: false, answering: false, max: 1000, lastHidden: null, attempt: 0, mute: false, also: "", hint: null, folding: 0 };
  /* Sample asks on the chat screen: a function of what was tapped that returns their node, or null (only the demo sets it). */
  var SAMPLES = null;

  function buildAskLine() {
    var wrap = line.wrap = el("div", "askline");
    wrap.setAttribute("role", "group");
    wrap.setAttribute("aria-label", "Ask");
    var chipRow = el("div", "chiphead");
    line.chipText = el("span", "chiptext", LINE_WHOLE);
    line.chipText.id = "hl-line-chip";
    line.chipClear = button("", "chipx", function () { lineClearChip(); });
    line.chipClear.setAttribute("aria-label", "Ask about the whole page instead");
    line.chipClear.appendChild(icon("cross"));
    chipRow.appendChild(line.chipText);
    chipRow.appendChild(line.chipClear);
    chipRow.hidden = true;
    var row = el("div", "linerow");
    line.add = button("", "mic", function () { linePick(); });
    line.add.setAttribute("aria-label", "Add photo");
    line.add.setAttribute("title", "Add photo");
    line.add.setAttribute("data-act", "line-photo");
    line.add.appendChild(icon("image"));
    line.add.hidden = true;
    line.label = el("label", "sr", LINE_LABEL);
    line.label.setAttribute("for", "hl-line-box");
    line.box = el("textarea", "");
    line.box.id = "hl-line-box";
    line.box.setAttribute("rows", "1");
    line.box.setAttribute("placeholder", linePlace(false));
    line.box.setAttribute("enterkeyhint", "send");
    line.box.setAttribute("aria-describedby", "hl-line-hint hl-line-status");
    line.hint = el("span", "sr", LINE_HINT);
    line.hint.id = "hl-line-hint";
    line.mic = button("", "mic", function () { lineMic(); });
    line.mic.setAttribute("aria-label", "Microphone");
    line.mic.setAttribute("title", "Microphone");
    line.mic.setAttribute("aria-pressed", "false");
    line.mic.appendChild(icon("mic"));
    line.send = button("Send", "primary", function () { lineSend(); });
    line.send.setAttribute("data-act", "line-send");
    /* The way back to the conversation, in the bar once there is one. With nothing in the box it stands in Send's place (chatWay). */
    line.see = button("See chat", "seechat", function () { chatSee(); });
    line.see.setAttribute("data-act", "line-chat");
    line.see.setAttribute("aria-haspopup", "dialog");
    line.see.hidden = true;
    [line.add, line.label, line.box, line.mic, line.see, line.send].forEach(function (n) { row.appendChild(n); });
    line.strip = el("ul", "linephotos");
    line.strip.setAttribute("aria-label", "Photos to send");
    line.strip.hidden = true;
    line.status = el("p", "linestatus");
    line.status.id = "hl-line-status";
    line.status.setAttribute("aria-live", "polite");
    line.status.setAttribute("aria-atomic", "true");
    line.count = el("p", "linecount");
    line.us = personButton("", function () {
      var words1 = line.box.value.trim();
      lineLeave(function () {
        var ctx = line.ctx || lineCtx();
        if (!sh.open) openSheet(ctx, "ask");
        sendView(sh.ctx || ctx, null, words1);
      });
    });
    line.usWrap = el("div", "");
    line.usWrap.appendChild(line.us);
    line.usWrap.appendChild(el("p", "help", PERSON_LINE));
    line.chipWrap = chipRow;
    /* What is said stands over the box, so on a phone the keyboard never covers it. */
    [chipRow, line.status, line.strip, row, line.hint, line.count].forEach(function (n) { wrap.appendChild(n); });
    line.box.addEventListener("input", function () {
      line.box.removeAttribute("aria-invalid");
      lineGrow();
      lineCount();
      lineKeep();
      /* Emptied with nothing open, the box is about the page again, as its words say. */
      if (!session && !sh.open) lineAimEnds();
    });
    line.box.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); lineSend(); }
    });
    /* The box opens up while it is used. Its buttons take no focus from it on the way down, so nothing moves under the finger. */
    row.addEventListener("mousedown", function (e) { if (e.target.closest && e.target.closest("button")) e.preventDefault(); });
    wrap.addEventListener("focusin", function () { lineFold(); });
    wrap.addEventListener("focusout", function () { lineFold(); });
    /* A paste or a photo dropped on the box is a photo to send, as the button's are. */
    line.box.addEventListener("paste", function (e) {
      var files = lineFiles(e.clipboardData);
      if (files.length === 0 || !linePhotosOn()) return;
      e.preventDefault();
      lineTake(files);
    });
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", lineLift);
      window.visualViewport.addEventListener("scroll", lineLift);
    }
    return wrap;
  }
  /* A sheet opened with no tap behind it (the bar's count) still has a context. */
  function lineCtx() {
    return { node: ui.changesBtn, mark: null, kind: "page", slot: null, heading: "This page", note: "", sectionKey: null, sectionName: "", href: "", bare: true };
  }
  /* The one way to a person, the same button wherever it stands. */
  function personButton(cls, run) {
    var b = button(PERSON, cls, run);
    b.setAttribute("data-act", "person");
    b.setAttribute("data-person", "");
    return b;
  }
  /* The box's own way to a person, under a "can't" it has just said. A screen that has one of its own puts that away meanwhile, so
     there is never a second. It is there only while it shows. */
  function linePerson(on) {
    if (on) line.status.parentNode.insertBefore(line.usWrap, line.status.nextSibling); else line.usWrap.remove();
    var foot = sh.body ? sh.body.querySelector(".personfoot") : null;
    if (foot) foot.hidden = !!on;
    var own = on && sh.open && !!sh.body.querySelector("[data-person]") && !foot;
    if (own) line.usWrap.remove();
  }

  /* ---------- its three homes: the bar, the foot of a sheet, the phone's words card ---------- */

  /* The box moves only when a screen opens or closes. It keeps what is typed and the photos added, and the focus when it had it. */
  function lineHome() {
    if (!line.wrap) return;
    var card = session && session.card;
    var to = sh.open ? sh.dlg : card || ui.bar;
    if (line.wrap.parentNode !== to) {
      var held = line.wrap.contains(ui.root.activeElement) ? ui.root.activeElement : null;
      lineStopMic();
      to.insertBefore(line.wrap, sh.open ? sh.live : card ? session.live : ui.row);
      if (held) held.focus({ preventScroll: true });
      lineSay(line.sendAfter ? LINE_WAITS : "");
    }
    lineFold();
    fitBody();
  }
  /* Whether the box is in use: then it is as wide as its home, with its buttons under it. */
  function lineOpen() {
    return line.box === ui.root.activeElement || line.box.value !== "" || line.photos.length > 0 || line.listening;
  }
  /* While a finger or a button is down nothing opens or folds: on a phone the box has the focus before the tap is over, and the browser
     looks again at what is under the finger, which would be the page. The press's end calls this again. */
  function lineFold() {
    if (!line.wrap || ui.pressed) return;
    var open = lineOpen();
    if (line.wrap.classList.contains("open") !== open) {
      line.wrap.classList.toggle("open", open);
      lineGrow();
    }
    chatWay();
    lineLift();
  }
  /* A phone's keyboard lies over the page: while the box has the focus its home stands on top of it, and the bar's own buttons (or a form's Save) wait below. */
  function lineLift() {
    if (!line.wrap || !ui.bar || ui.pressed) return;
    var vv = window.visualViewport;
    var typing = line.box === ui.root.activeElement;
    var touch = typing && !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
    var up = vv && typing && vv.scale <= 1.01 ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0;
    var inBar = line.wrap.parentNode === ui.bar;
    var inSheet = line.wrap.parentNode === sh.dlg;
    ui.bar.classList.toggle("typing", touch && inBar);
    ui.bar.style.bottom = inBar && up ? up + "px" : "";
    sh.dlg.classList.toggle("typing", touch && inSheet);
    sh.dlg.classList.toggle("short", (vv && vv.scale <= 1.01 ? vv.height : window.innerHeight) < 430);
    sh.dlg.style.bottom = inSheet && up ? up + "px" : "";
    sh.dlg.style.maxHeight = inSheet && up ? Math.floor(vv.height) - 8 + "px" : "";
    fitBody();
  }

  /* ---------- what it says, and how long it is ---------- */

  /* The one speaker of the box: a refusal, or what a free command did. */
  function lineSay(text, good) {
    if (!line.status) return;
    line.status.textContent = text || "";
    linePerson(false);
    line.status.setAttribute("data-good", good ? "1" : "");
  }
  /* sheetSay and the layout calls write their errors to sh.err.textContent: while a free command runs that is the box's status. */
  var lineErr = { get textContent() { return line.status ? line.status.textContent : ""; }, set textContent(v) { lineSay(v); } };
  function lineGrow() {
    var b = line.box;
    b.style.height = "auto";
    var h = Math.min(b.scrollHeight + (b.offsetHeight - b.clientHeight), 132);
    b.style.height = h > 46 ? h + "px" : "";
  }
  function lineCount() {
    var n = line.box.value.length;
    var max = line.max;
    line.count.textContent = n >= max * 0.8 ? n + " of " + max : "";
    var now = n >= max ? 2 : n >= max * 0.8 ? 1 : 0;
    if (now > line.level) announce(now === 2 ? "That's the most you can ask at once." : n + " of " + max + " characters.");
    line.level = now;
  }
  function lineMax(n) {
    line.max = n;
    line.box.setAttribute("maxlength", String(n));
  }
  /* Empties the box, once what was in it is on its way. */
  function lineClear() {
    line.box.value = "";
    line.box.style.height = "";
    line.level = 0;
    line.count.textContent = "";
    lineKeep();
    lineFold();
  }
  /* Words put in the box for the owner: an ask to change, or one that was never sent. Its photos join the ones that are there. */
  function linePut(text, photos) {
    line.box.value = String(text || "").slice(0, line.max);
    line.photos = photos.filter(lineNew).map(function (p) { return { key: p.id, id: p.id, name: p.name, url: p.url || previewUrl("upload:" + p.id), state: "ready", why: "" }; }).concat(line.photos);
    linePhotosDraw();
    lineCount();
    lineKeep();
    lineFold();
    lineGrow();
  }
  function lineNew(p) { return !line.photos.some(function (x) { return x.id === p.id; }); }
  /* What is typed, and the photos that are up, outlive a change of page in this tab. One still on its way does not: the next page says so. */
  function lineKeep() {
    chatWay();
    var up = line.photos.filter(function (p) { return p.state === "ready"; }).map(function (p) { return { id: p.id, name: p.name }; });
    try {
      if (!lineHolds() && line.box.value === "") sessionStorage.removeItem(LINE_KEY);
      else sessionStorage.setItem(LINE_KEY, JSON.stringify({ words: line.box.value, photos: up, going: line.photos.length - up.length }));
    } catch (e) { /* no storage: only a change of page loses it */ }
  }
  function lineBack() {
    var kept = null;
    try { kept = JSON.parse(sessionStorage.getItem(LINE_KEY) || "null"); } catch (e) { kept = null; }
    if (!kept || typeof kept.words !== "string") return;
    var have = ((st && st.uploads) || []).map(function (u) { return u.id; });
    linePut(kept.words, (Array.isArray(kept.photos) ? kept.photos : []).filter(function (p) { return p && have.indexOf(p.id) >= 0; }));
    if (kept.going > 0) lineSay(kept.going === 1 ? "Your photo didn't get here before the page changed. Add it again, then press Send." : kept.going + " photos didn't get here before the page changed. Add them again, then press Send.");
  }

  /* ---------- what the ask is about ---------- */

  /* On the narrowest phones the box beside Send holds one word. */
  function linePlace(about) {
    return window.matchMedia("(max-width:340px)").matches ? LINE_SHORT : about ? LINE_THIS : LINE_PLACE;
  }
  /* The box says what an ask would be about: in full in its own name ("Ask about this headline"), and in grey words that fit it folded, under a screen that names the thing. */
  function lineLabel() {
    var ctx = line.chip.on ? line.ctx : null;
    var name = line.answering ? LINE_ANSWER : ctx ? "Ask about " + String(ctx.heading || PART).toLowerCase() : LINE_LABEL;
    line.label.textContent = name;
    line.box.setAttribute("placeholder", line.answering ? LINE_ANSWER : linePlace(!!ctx));
  }
  /* While a question waits for words, the box is for the answer. */
  function lineAnswers(on) {
    line.answering = !!on;
    lineLabel();
    lineChipShow();
  }
  /* A Send that waits keeps the focus and says why (aria-disabled), instead of dropping it as a disabled button does. */
  function lineBusy(on) {
    line.busy = !!on;
    if (line.busy) line.send.setAttribute("aria-disabled", "true"); else line.send.removeAttribute("aria-disabled");
  }
  /* Whether something is in the box that was not sent yet. */
  function lineHolds() { return line.box.value.trim() !== "" || line.photos.length > 0; }
  /* A tap says what the next ask is about, in plain words. The whole page when the tap was on the page itself, a link in the menu or a document. */
  function lineAim(ctx) {
    var n = blockOf(ctx ? ctx.sectionKey : null);
    var slot = ctx ? ctx.slot : null;
    var chip = line.chip;
    line.ctx = ctx || null;
    if (!ctx || ctx.kind === "page" || n === null || (slot && slot.target !== pagePath)) {
      chip.on = false;
      chip.text = LINE_WHOLE;
      chip.block = null;
      /* A document's words (a post's title, the phone number): the chip stays on the page, and the ask still says what was tapped. */
      chip.tapped = slot && /^(item|settings):/.test(String(slot.full)) ? slot.full : null;
    } else {
      chip.on = true;
      chip.text = "About " + String(ctx.heading || PART).toLowerCase() + (ctx.kind === "section" && ctx.sectionName ? ": " + ctx.sectionName : "");
      chip.block = n;
      chip.tapped = slot && /^\/blocks\//.test(String(slot.full)) ? slot.full : null;
    }
    line.tappedNow = chip.on || chip.tapped !== null;
    lineChipPaint();
  }
  /* Nothing is open any more: the next ask is about the whole page, unless one is already half written. */
  function lineAimEnds() {
    if (!lineHolds()) lineAim(null);
  }
  function lineChipPaint() {
    line.chipText.textContent = line.chip.text;
    line.chipText.setAttribute("title", line.chip.text);
    lineLabel();
    lineChipShow();
  }
  /* The chip is for the chat screen, where nothing else says what the ask is about; it can be cleared there. */
  function lineChipShow() {
    line.chipWrap.hidden = !(sh.open && sh.view === "ask" && line.chip.on && !line.answering);
  }
  function lineClearChip() {
    var chip = line.chip;
    chip.on = false;
    chip.text = LINE_WHOLE;
    chip.block = null;
    chip.tapped = null;
    line.ctx = null;
    line.tappedNow = false;
    lineChipPaint();
    announce(LINE_WHOLE + ".");
    line.box.focus({ preventScroll: true });
  }

  /* ---------- photos that go along ---------- */

  function linePhotosOn() {
    return filesOn() && (!!ASKHOOK || EXTRA.noAsk !== "") && EXTRA.photos() && !noAskHere;
  }
  /* A photo goes with an ask, so it needs the ask box, or the demo's prepared answers. */
  function lineTools() {
    if (line.add) line.add.hidden = !linePhotosOn();
  }
  function lineFiles(data) {
    return Array.prototype.filter.call((data && data.files) || [], function (f) { return /^image\//.test(f.type || ""); });
  }
  /* The chooser's input stays inside the box's own node, so it goes wherever the box goes. */
  function linePick() {
    lineStopMic();
    if (line.photos.length >= LINE_PHOTOS) { lineSay("One message takes " + LINE_PHOTOS + " photos. Send these first."); return; }
    chooseFile(LINE_PHOTO_TYPES, function (input) { lineTake(Array.prototype.slice.call(input.files)); }, line.wrap, true);
  }
  function lineTake(files) {
    var room = LINE_PHOTOS - line.photos.length;
    lineSay(files.length > room ? "One message takes " + LINE_PHOTOS + " photos, so " + (files.length - room) + (files.length - room === 1 ? " was" : " were") + " left out." : "");
    files.slice(0, room).forEach(function (file) { line.photos.push({ key: requestId(), id: "", name: file.name || "Photo", url: "", state: "reading", why: "", file: file }); });
    linePhotosDraw();
    lineKeep();
    lineFold();
    lineNext();
    /* On a phone the keyboard would hide what was just added. */
    if (useCard()) line.send.focus({ preventScroll: true }); else line.box.focus({ preventScroll: true });
  }
  /* One after another: made ready, then sent up by the one way every file goes. */
  function lineNext() {
    if (line.going) return;
    var p = line.photos.filter(function (x) { return x.state === "reading"; })[0];
    if (!p) { linePhotosReady(); return; }
    line.going = true;
    var here = function () { return line.photos.indexOf(p) >= 0; };
    var over = function () { line.going = false; linePhotosDraw(); lineKeep(); lineNext(); };
    prepPhoto(p.file, "3:2", null).then(function (made) {
      if (!here()) { over(); return; }
      p.url = made.url || "";
      p.state = "sending";
      linePhotosDraw();
      var chosen = { id: null, record: null };
      upload({ files: [made.file], focus: made.focus, view: made.url }, {
        error: function (text) { if (!text) return; p.state = "bad"; p.why = text; over(); },
        busy: function () {},
        stopped: function () { if (here()) return false; over(); return true; },
        close: function () { p.state = "bad"; p.why = "Your sign-in has run out."; over(); },
        done: function (rec) {
          p.id = rec.id;
          if (!p.url) p.url = previewUrl("upload:" + rec.id);
          p.state = "ready";
          p.file = null;
          announce("Added " + p.name + ".");
          over();
        }
      }, el("img", ""), { set textContent(text) { p.says = text; linePhotoSays(p); } }, chosen);
    });
  }
  function linePhotoSays(p) {
    if (p.node && p.state === "sending") p.node.textContent = String(p.says || "Uploading").replace(/^Uploading ?/, "") || "Adding";
  }
  /* Each photo keeps its own node, and only what changed about it is drawn again: the keyboard stays where it is, and nothing is read out twice. */
  function linePhotosDraw() {
    line.strip.hidden = line.photos.length === 0;
    var nodes = line.photos.map(function (p) { linePhotoDraw(p); return p.li; });
    Array.prototype.slice.call(line.strip.children).forEach(function (n) { if (nodes.indexOf(n) < 0) n.remove(); });
    nodes.forEach(function (n, i) { if (line.strip.children[i] !== n) line.strip.insertBefore(n, line.strip.children[i] || null); });
    fitBody();
  }
  function linePhotoDraw(p) {
    if (!p.li) {
      p.li = el("li", "");
      p.pic = p.li.appendChild(el("span", "lineblank"));
      p.out = button("", "lineout", function () { linePhotoOut(p); });
      p.out.setAttribute("aria-label", "Remove " + p.name);
      p.out.setAttribute("data-act", "line-photo-out");
      p.out.appendChild(icon("cross"));
      p.li.appendChild(p.out);
    }
    if (p.url && p.pic.tagName !== "IMG") {
      var img = el("img", "");
      img.setAttribute("alt", p.name);
      p.pic.replaceWith(img);
      p.pic = img;
    }
    if (p.url && p.pic.getAttribute("src") !== p.url) p.pic.setAttribute("src", p.url);
    if (p.li.getAttribute("data-state") === p.state) return;
    var held = p.li.contains(ui.root.activeElement);
    p.li.setAttribute("data-state", p.state);
    Array.prototype.slice.call(p.li.children).forEach(function (n) { if (n !== p.pic && n !== p.out) n.remove(); });
    p.node = null;
    if (p.state === "bad") {
      var why = el("p", "linewhy", p.why);
      why.setAttribute("role", "alert");
      p.li.insertBefore(why, p.out);
      var again = button("Try again", "linkbtn", function () { p.state = "reading"; p.why = ""; linePhotosDraw(); lineNext(); });
      again.setAttribute("aria-label", "Try again: " + p.name);
      if (p.file) p.li.insertBefore(again, p.out);
    } else if (p.state !== "ready") {
      p.node = el("span", "linewait", p.state === "reading" ? "Waiting" : "Adding");
      p.li.insertBefore(p.node, p.out);
    }
    if (held && !p.li.contains(ui.root.activeElement)) p.out.focus({ preventScroll: true });
  }
  function linePhotoOut(p) {
    var at = line.photos.indexOf(p);
    line.photos = line.photos.filter(function (x) { return x !== p; });
    linePhotosDraw();
    lineKeep();
    announce("Took out " + p.name + ".");
    var next = line.strip.querySelectorAll('[data-act="line-photo-out"]')[Math.min(at, line.photos.length - 1)];
    (next || line.add).focus({ preventScroll: true });
    lineFold();
    linePhotosReady();
  }
  /* Send was pressed while photos were still going up: it goes by itself once they are there. What the owner has opened since is theirs: the message waits until it is closed. */
  function linePhotosReady() {
    var waits = line.sendAfter;
    if (!waits || line.photos.some(function (p) { return p.state === "reading" || p.state === "sending"; })) return;
    var bad = line.photos.some(function (p) { return p.state === "bad"; });
    if (!bad && (session || openDialogs > (sh.open ? 1 : 0) || (sh.open && !chatOpen() && (sh.ctx !== waits.ctx || sheetHeld() || (sh.finish && sh.finish.typed()))) || chatSending())) {
      window.clearTimeout(waits.timer);
      waits.timer = window.setTimeout(linePhotosReady, 300);
      return;
    }
    line.sendAfter = null;
    lineBusy(false);
    if (bad) { lineSay(LINE_BAD); return; }
    lineSend(waits.aim);
  }
  var LINE_WAITS = "Your photos are on their way. This goes by itself once they are here.";
  var LINE_BAD = "One photo didn't get here. Try it again or take it out, then press Send.";
  /* ---------- the microphone: the browser listens, the editor never records (build 11, M1 to M3) ---------- */

  function micHelp() {
    lineStopMic();
    lineSay(MIC_HELP);
    line.box.focus({ preventScroll: true });
  }
  /* Ends any listening, and makes a recognition that is still starting (waiting on the on-device check) give up when it is ready. */
  function lineStopMic() {
    var r = line.rec;
    line.attempt += 1;
    line.rec = null;
    line.listening = false;
    if (line.mic) line.mic.setAttribute("aria-pressed", "false");
    if (r && line.status.textContent === "Listening…") lineSay("");
    if (r) { try { r.abort(); } catch (e) { /* already over */ } }
  }
  function lineMic() {
    if (line.listening && line.rec) {
      try { line.rec.stop(); } catch (e) { lineStopMic(); }
      return;
    }
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { micHelp(); return; }
    var rec = null;
    try { rec = new SR(); } catch (e) { micHelp(); return; }
    var lang = document.documentElement.lang || navigator.language || "en-US";
    var base = "";
    var mine = rec;
    line.attempt += 1;
    var attempt = line.attempt;
    try { rec.lang = lang; rec.interimResults = true; rec.continuous = false; } catch (e) { /* a browser may refuse a setting */ }
    rec.onresult = function (ev) {
      if (line.rec !== mine) return;
      var said = "";
      for (var i = 0; i < ev.results.length; i++) said += ev.results[i][0].transcript;
      var joined = base + (base && said && !/\s$/.test(base) ? " " : "") + said.replace(/^\s+/, "");
      line.box.value = joined.slice(0, line.max);
      lineGrow();
      lineCount();
      lineKeep();
    };
    rec.onerror = function (ev) {
      if (line.rec !== mine) return;
      var why = ev && ev.error ? ev.error : "";
      if (why === "no-speech" || why === "aborted") { lineStopMic(); return; }
      micHelp();
    };
    rec.onend = function () {
      if (line.rec !== mine) return;
      lineStopMic();
      line.box.focus({ preventScroll: true });
    };
    var begin = function () {
      /* The check may have taken a moment: only the newest press, with the box still where it was, goes on. */
      if (attempt !== line.attempt || line.rec !== null || dead) return;
      base = line.box.value;
      line.rec = mine;
      line.listening = true;
      line.mic.setAttribute("aria-pressed", "true");
      lineFold();
      lineSay("Listening…");
      try { mine.start(); } catch (e) { micHelp(); }
    };
    /* On-device recognition where the browser can: asked for only when it says this language is available on the device. */
    var avail = null;
    try { avail = typeof SR.available === "function" ? SR.available({ langs: [lang], processLocally: true }) : null; } catch (e) { avail = null; }
    if (avail && typeof avail.then === "function") {
      avail.then(function (answer) {
        if (attempt !== line.attempt) return;
        if (answer === "available") { try { mine.processLocally = true; } catch (e) { /* not supported */ } }
        begin();
      }, function () { begin(); });
    } else begin();
  }

  /* ---------- sending: free commands first, then the ask ---------- */

  /* Whatever is open is put away as its own Done or Save would: words are saved first, and what cannot be saved keeps its screen, with the message still in the box. */
  function lineLeave(next) {
    if (session && session.card) { cardDone(next); return; }
    if (session) { finishEdit(true, next); return; }
    if (sh.open && sh.finish && sh.finish.typed()) { sh.finish.save(next); return; }
    sheetLeave(next);
  }
  /* A screen that holds something unsaved saves it first; the layers with such screens answer it. */
  function sheetLeave(next) { next(); }
  /* aim: what the message is about, when Send was pressed earlier than this. */
  function lineSend(aim) {
    if (line.busy) { if (!line.sendAfter) lineSay(BUSY_WORDS); return; }
    lineStopMic();
    var text = line.box.value.trim();
    lineSay("");
    if (text.length < 2 && line.photos.length === 0) {
      /* Nothing to send: the conversation is what is looked for, while it is not on the screen. */
      if (text === "" && chat.turns.length > 0 && !chatOpen()) { chatSee(); return; }
      lineSay("Type what you would like to change first.");
      line.box.setAttribute("aria-invalid", "true");
      line.box.focus({ preventScroll: true });
      return;
    }
    if (line.photos.some(function (p) { return p.state === "bad"; })) { lineSay(LINE_BAD); return; }
    if (line.photos.some(function (p) { return p.state !== "ready"; })) {
      /* Words being typed are saved now, as Send saves them; the message keeps what it is about. */
      var about = { block: line.chip.on ? line.chip.block : null, tapped: line.chip.tapped, tappedNow: line.tappedNow };
      lineLeave(function () {
        line.sendAfter = { aim: about, ctx: sh.open ? sh.ctx : null, timer: 0 };
        lineBusy(true);
        lineSay(LINE_WAITS);
        linePhotosReady();
      });
      return;
    }
    lineLeave(function () { lineGo(text, aim); });
  }
  function lineGo(text, aim) {
    /* A step back is a step back, whatever waits; other plain words may be the answer to a question. */
    var cmd = line.photos.length === 0 ? freeMatch(text, pageList(), freeParts()) : null;
    if (cmd && (!line.answering || cmd.cmd === "undo" || cmd.cmd === "redo" || cmd.cmd === "start-over") && freeRun(cmd)) return;
    var why = askWhy();
    if (why !== null) {
      lineSay(why);
      if (!ASKHOOK && !EXTRA.noAsk) linePerson(true);
      return;
    }
    chatSay(text, line.photos.map(function (p) { return { id: p.id, name: p.name, url: p.url }; }), aim || null, true);
  }
  /* Why no ask can be sent from here right now; null when one can. The words stay in the box. */
  function askWhy() {
    if (askRowsOk() || (EXTRA.noAsk && !noAskHere)) return null;
    if (!ASKHOOK && !EXTRA.noAsk) return NO_ASKBOX;
    if (askOn() && !askLeft()) {
      var c = askCredits();
      return c ? "Asks are back " + c.renews + "." : "Asking isn't available right now.";
    }
    return "Asking isn't available on this page.";
  }

  /* The thing the chip is about, for a free command: a list item, else its section; null for the whole page. */
  function freeTarget() {
    var ctx = line.ctx;
    if (!line.chip.on || !ctx) return null;
    var it = itemHere(ctx);
    if (it) return { item: it };
    var doc = ctx.kind === "item" ? ctx.item.doc : ctx.kind === "docform" && ctx.fresh ? { kind: ctx.fresh.kind, key: ctx.fresh.key, word: ctx.col.word } : docItemOf(ctx.slot);
    if (doc) return { doc: doc, sectionKey: ctx.sectionKey };
    var e = ctx.sectionKey !== null && ctx.sectionKey !== undefined ? entryByKey(ctx.sectionKey) : null;
    if (e && !e.removed && st && st.layout) return { section: e };
    return null;
  }
  /* The open page's parts by the names an owner has for them: the heading that shows, and what its kind is called. */
  function freeParts() {
    return st && st.layout ? liveEntries().map(function (e) {
      var says = slots.filter(function (s) { return s.target === pagePath && (s.full === "/blocks/" + e.key + "/content/heading" || s.full === "/blocks/" + e.key + "/content/title"); }).map(function (s) { return visible(s, shown(s)); });
      return { key: e.key, hidden: !!e.hidden, names: says.concat(says.length > 0 ? [] : [e.heading || ""], [e.title || ""]) };
    }) : [];
  }
  /* Said after what plain words did, only once asks are running low: before that an owner has no reason to count them. */
  function freeNote() {
    var c = askOn() ? askCredits() : null;
    return c && Math.min(c.left, c.dailyLeft) <= 5 ? " This was free. It didn't use one of your asks." : "";
  }
  /* A free command done: a message of the conversation like any other. Over the bar once nothing is open; beside a side panel, in the chat. */
  function freeDone(what, noStep, words1) {
    var asked = words1 || line.box.value.trim();
    lineClear();
    line.tappedNow = false;
    var t = chatFree(asked, what + freeNote(), noStep ? "" : tourStep());
    if (sh.open && panelMode() && !chatOpen()) askScreen(sh.ctx);
    if (chatOpen() && panelMode()) { chatTell(t); return; }
    if (sh.open) closeSheet({});
    chatLine(t);
  }
  function freeWhy(words) {
    lineSay(words);
    return true;
  }
  /* Runs an action that answers a promise of true or false; while it runs the editor's own announcements are held, so the one result below is the only thing said. */
  function freeAct(start, what) {
    if (lay.busy) return freeWhy(BUSY_WORDS);
    if (lay.frozen) return freeWhy(FROZEN);
    var was = sh.err;
    sh.err = lineErr;
    line.mute = true;
    line.also = "";
    var p;
    try { p = start(); } finally { /* the promise settles below */ }
    Promise.resolve(p).then(function (ok) {
      line.mute = false;
      if (sh.err === lineErr) sh.err = was;
      if (ok) freeDone((what || "Done.") + (line.also ? " " + line.also : ""));
      else if (!line.status.textContent) lineSay(whyNot(null, "That wasn't done"));
    }, function (err) { line.mute = false; if (isSignin(err)) { closeSheet({ noFocus: true }); signedOut(); } else lineSay(lostWords(err)); });
    return true;
  }
  /* The page as visitors will see it, asked for in words (layers/visitor.ts). */
  var freeVisitors = function () { return false; };
  /* Runs the editor's own action and answers true; false hands the words on to the ask box. Never an API call of its own beyond what the button makes. */
  function freeRun(cmd) {
    var name = cmd.cmd;
    if (name === "undo" || name === "redo") {
      var hist = st && st.history ? st.history : {};
      if (!(name === "undo" ? hist.undo : hist.redo)) return freeWhy("There is nothing to " + name + ".");
      if (session || lay.busy || ui.stepping) return freeWhy(BUSY_WORDS);
      line.mute = true;
      stepHistory(name).then(function (r) {
        line.mute = false;
        if (r && r.ok) {
          freeDone(r.text || "Done.", name === "undo");
        } else if (r && r.message) lineSay(r.message);
      });
      return true;
    }
    if (name === "start-over") {
      if (chatSending()) return freeWhy(BUSY_WORDS);
      lineClear();
      chatClear();
      return true;
    }
    if (name === "visitors") return freeVisitors();
    if (name === "page") {
      var target = null;
      pageList().forEach(function (p) { if (p.path === cmd.path) target = p; });
      if (!target) return false;
      if (target.path === pagePath) return freeWhy("You are already on this page.");
      chatFree(line.box.value.trim(), "Opened " + (target.name || target.path) + "." + freeNote(), "");
      lineClear();
      if (target.isNew) gotoNewPage(target.path); else leaveTo(pageHref(target.path));
      return true;
    }
    if (name === "show") return freeShow(cmd.key);
    if (name === "button-out" || (name === "remove" && !cmd.section)) {
      var gone = freeButton(cmd.name || "", name === "button-out");
      if (gone !== null) return gone;
    }
    var t = cmd.key !== undefined ? { section: entryByKey(cmd.key) } : freeTarget();
    if (!t) return false;
    if (t.item) {
      var list = t.item.list;
      var ref = t.item.ref;
      var thing = itemCalled(list, ref);
      if (name === "hide") {
        if (typeof ref !== "number") return freeWhy("This new item isn't published yet, so it can't be hidden. Take it out instead.");
        return freeAct(function () { return toggleItem(list, ref, true, true); }, "Hid " + thing + ".");
      }
      if (name === "up" || name === "down") {
        var why = moveWhy(list, ref, name);
        return why ? freeWhy(why) : freeAct(function () { return moveItem(list, ref, name); }, "Moved " + thing + " " + name + ".");
      }
      if (name === "duplicate") {
        if (list.row) return freeWhy("A button isn't duplicated. Add another with its own words and where it goes.");
        if (list.canAdd) return freeAct(function () { return duplicateItem(list, ref); }, "Duplicated " + thing + ".");
        /* Nothing is added while a publish is on its way, so a list that only waits for that is not called full. */
        if (lay.frozen) return freeWhy(FROZEN);
        lineClear();
        fullView(list);
        return true;
      }
      if (!list.canRemove) return freeWhy(fewWhy(list, "taken out"));
      return freeAct(function () { return removeItem(list, ref); }, "Took out " + thing + ".");
    }
    if (t.doc) {
      if (name === "duplicate" && t.doc.kind === "testimonials") return freeWhy(HLLimits.NO_REVIEW_COPY);
      if (name === "duplicate" && t.doc.kind !== "catalog") return freeAct(function () { return duplicateDoc(t.doc); }, "Duplicated the " + t.doc.word + ".");
      if (name !== "remove") return freeWhy("That only works on a section or a list item. Use Remove to take this out.");
      return freeAct(function () { return takeOutDoc(t.doc, t.sectionKey); }, "Took out the " + t.doc.word + ".");
    }
    var e = t.section;
    var sname = nameOf(e);
    if (name === "hide") {
      var hideWhy = hideWhyOf(e);
      return hideWhy ? freeWhy(hideWhy) : freeAct(function () { return toggleSection(e, true, true); }, "Hid the section: " + sname + ".");
    }
    if (name === "duplicate") return e.dup ? freeWhy(e.dup) : freeAct(function () { return duplicateSection(e); }, "Duplicated the section: " + sname + ".");
    if (name === "up" || name === "down") return e[name] ? freeWhy(e[name]) : freeAct(function () { return moveSection(e, name); }, "Moved the section " + sname + " " + name + ".");
    return e.keep ? freeWhy(e.keep) : freeAct(function () { return removeSection(e); }, "Took out the section: " + sname + ".");
  }
  /* A button by its words, or the tapped one, taken out as its own Remove does it (layers/buttons.ts). null: these words are not about one of its buttons. */
  function freeButton() { return null; }
  /* Show again: the tapped thing when it is hidden; with the chip cleared (the whole page), the last thing hidden on this page. */
  function freeShow(key) {
    var found = null;
    if (key !== undefined) found = { section: entryByKey(key) };
    else if (line.chip.on) {
      var t = freeTarget();
      if (t && t.section && t.section.hidden) found = { section: t.section };
      if (t && t.item && typeof t.item.ref === "number" && (t.item.list.hidden || []).indexOf(t.item.ref) >= 0) found = { list: t.item.list, ref: t.item.ref };
      if (!found) return freeWhy("This isn't hidden.");
    } else {
      var last = line.lastHidden;
      if (last) {
        if (last.key !== undefined) {
          var se = entryByKey(last.key);
          if (se && se.hidden && !se.removed) found = { section: se };
        } else {
          ((st && st.lists) || []).forEach(function (l) { if (l.block === last.block && l.pointer === last.pointer && (l.hidden || []).indexOf(last.ref) >= 0) found = { list: l, ref: last.ref }; });
        }
      }
      if (!found) return freeWhy("Nothing is hidden right now.");
    }
    if (found.section) {
      var sec = found.section;
      return freeAct(function () { return toggleSection(sec, false, true); }, "Showed the section: " + nameOf(sec) + " again.");
    }
    return freeAct(function () { return toggleItem(found.list, found.ref, false, true); }, "Showed " + itemCalled(found.list, found.ref) + " again.");
  }


  /* ---------- the screens: one for each tile ---------- */

  function screenNodes(host) {
    var err = el("p", "err");
    err.setAttribute("role", "alert");
    return [host, err];
  }
  function linkable(slot) {
    return /\/label$/.test(String(slot.ptr)) && slot.target === pagePath && slot.hrefOrig !== null;
  }
  /* The button looks this site has, each shown at once when picked. */
  function lookGroup(slot, errBox) {
    var group = el("div", "grp");
    group.setAttribute("role", "group");
    group.setAttribute("aria-labelledby", "hl-look-label");
    var lab = el("p", "cl", "Style");
    lab.id = "hl-look-label";
    group.appendChild(lab);
    var sp = stylePointer(slot);
    var pick = function (name, control) {
      var before = edits[sp] ? edits[sp].before : pubs[sp] ? pubs[sp].value : "";
      var post = name === slot.lookOrig && before === "" ? "" : name;
      if (errBox.n) errBox.n.textContent = "";
      control.setAttribute("aria-disabled", "true");
      var done = function () {
        control.removeAttribute("aria-disabled");
        paintAll();
        update();
        pop(slot.node);
        announce(CHANGED);
        Array.prototype.forEach.call(group.querySelectorAll("button"), function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-look") === lookNow(slot))); });
        bringIntoView(slot.node);
      };
      var fail = function (message) { control.removeAttribute("aria-disabled"); if (errBox.n) errBox.n.textContent = message; };
      /* The other places are offered only when this button holds its look in the file (or the draft): other buttons count when they hold the same one. */
      var cur = lookNow(slot);
      var explicit = slot.lookSet || (edits[sp] ? edits[sp].value !== "" : false) || (!edits[sp] && !!pubs[sp] && pubs[sp].value !== "");
      api("POST", "/owner/edit/draft", { page: slot.target, pointer: sp, value: post }).then(function (res) {
        if (!res.ok) { fail(whyNot(res, "That wasn't saved")); return; }
        if (same(post, before)) delete edits[sp];
        else edits[sp] = { page: slot.target, pointer: sp, value: post, before: before, label: changeName(slot.field) + " look" };
        st.draft.count = res.count;
        done();
        if (explicit && cur !== name) offerSame({ page: slot.target, pointer: sp }, cur, name);
      }).catch(function (e) {
        control.removeAttribute("aria-disabled");
        if (isSignin(e)) { closeSheet({ noFocus: true }); signedOut(); } else if (errBox.n) errBox.n.textContent = lostWords(e);
      });
    };
    Object.keys(looks()).forEach(function (name) {
      var b = button(LOOK_NAMES[name] || name, "act", function () { pick(name, b); });
      b.setAttribute("data-act", "look-" + name);
      b.setAttribute("data-look", name);
      b.setAttribute("aria-pressed", String(lookNow(slot) === name));
      group.appendChild(b);
    });
    return group;
  }
  /* A screen names the words it is about, or what its photo shows. */
  function quoted(slot) {
    var v = slot.field.kind === "text" ? visible(slot, shown(slot)) : (shown(slot) || {}).alt || "";
    var w = HLMarks.plainText(String(v)).trim();
    return w === "" ? slot.field.word : "\u201c" + (w.length > 48 ? w.slice(0, 47).trimEnd() + "\u2026" : w) + "\u201d";
  }
  function currentHref(slot) {
    var e = edits[hrefPointer(slot)];
    return e ? e.value : slot.hrefOrig;
  }
  /* Where it goes, for a button and for a link in words: layers/buttons.ts draws it. */
  function linkView() {}
  function newView(ctx) {
    var host = el("div", "");
    newAdds(host, ctx, false);
    var entry = ctx.sectionKey !== null ? entryByKey(ctx.sectionKey) : null;
    var after = entry && !entry.removed && (pieceFor(entry.type, null) || {}).position !== "last" ? entry : lastAddable();
    var why = lay.frozen ? FROZEN : "";
    /* A page with no sections of its own (the catalog's example) offers only what a catalog can add. */
    if (st && st.layout) {
      if (after) addAct(host, "Section", function () { openPickerView(after, !entry); }, why, "section");
      else addAct(host, "Section", null, "There is no place to add a section on this page.", "section");
      addAct(host, "Page", function () { newPageView(); }, why, "page");
    }
    collectionsOf(ctx.sectionKey).forEach(function (c) {
      if (c.canAdd) addAct(host, "Add " + withA(c.word), function () { addDocView(c); }, why, "doc-add");
      else {
        addAct(host, "Add " + withA(c.word), null, c.why || "That can't be added here.", "doc-add");
        if (c.kind === "testimonials") addAct(host, PERSON, function () { sendView(ctx); }, "", "doc-send");
      }
    });
    if (BOOT.catalog) {
      var pieceAdd = addAct(host, cap(catWord()), function () { newPieceView(); }, "", "piece-add");
      if (!CAT.data) loadCatalog().then(function () { if (pieceAdd.isConnected) pieceAdd.textContent = cap(catWord()); }).catch(function () {});
    }
    /* A row of buttons has its own Add, in the part's own screen and More (layers/buttons.ts). */
    var lists = listsOf(ctx.sectionKey).filter(function (l) { return !l.row; });
    lists.forEach(function (l) {
      var label = lists.length === 1 ? "Item in this list" : "New " + itemOne(l);
      addAct(host, label, function () { if (l.canAdd) addItem(l); else fullView(l); }, why, "item-" + l.pointer.slice(1));
      if (!why && bendNote(l, 1)) host.appendChild(el("p", "why", bendNote(l, 1)));
    });
    newAdds(host, ctx, true);
    var nodes = screenNodes(host);
    showView({ id: "new", title: "New", nodes: nodes });
    sh.err = nodes[1];
  }

  /* ---------- Catalog: the Piece screen, the Catalog screen and the new piece form (docs/superpowers/specs/2026-12-20-catalog-editing-design.md, E1 to E3, P1, P2, P4) ---------- */

  var CAT = { data: null, loading: null };
  var PIECE_KEYS = {};
  var CAT_URL = "/owner/edit/catalog";
  var DRAFT_URL = "/owner/edit/draft";
  var PIECE_WORDS = { "/name": { label: "Name", min: 1, max: 80, long: false }, "/description": { label: "Description", min: 1, max: 600, long: true } };
  var PIECE_MAX_PHOTOS = 6;
  function pieceKey(slug) { return "item:catalog/" + slug; }
  function catWord() { return CAT.data && CAT.data.itemWord ? CAT.data.itemWord.singular : "piece"; }
  /* The catalog's item word, its filters and its pieces (the draft applied), asked of the Worker; null while catalog editing is off. */
  function loadCatalog() {
    var run = api("GET", CAT_URL).then(function (res) {
      CAT.loading = null;
      if (res && res.ok && res.itemWord) CAT.data = res;
      return CAT.data;
    }, function (e) { CAT.loading = null; throw e; });
    CAT.loading = run;
    return run;
  }
  function pieceDoc(slug) {
    var found = null;
    ((st && st.docs) || []).forEach(function (d) { if (d.key === pieceKey(slug)) found = d; });
    return found;
  }
  /* A field of the piece's document with the draft's words on it (the Worker lists the field as the site holds it; the draft's edits come beside). */
  function docField(doc, pointer) {
    var found = null;
    doc.fields.forEach(function (f) { if (f.pointer === pointer) found = f; });
    if (!found) return null;
    var edit = edits[doc.key + pointer];
    return edit && typeof edit.value === "string" ? Object.assign({}, found, { value: edit.value }) : found;
  }
  function catFail(e) {
    if (isSignin(e)) { closeSheet({ noFocus: true }); signedOut(); } else sheetSay(lostWords(e));
  }
  /* A group with its own heading, as the Business screen's parts. */
  function catPart(nodes, id, title) {
    var g = el("div", "");
    g.setAttribute("role", "group");
    var h = el("h3", "part", title);
    h.id = "hl-cat-" + id;
    g.setAttribute("aria-labelledby", h.id);
    g.appendChild(h);
    nodes.push(g);
    return g;
  }
  var CAT_ERR_N = 0;
  function catErr() {
    var e = el("p", "err");
    e.setAttribute("role", "alert");
    e.id = "hl-cat-e" + (++CAT_ERR_N);
    return e;
  }
  /* A refusal is tied to its field: the field is invalid and the message describes it (with the ids it already had), until the next attempt clears it. */
  function catBad(bad, input, err, text, keep) {
    err.textContent = text;
    input.setAttribute("aria-invalid", "true");
    input.setAttribute("aria-describedby", (keep ? keep + " " : "") + err.id);
    bad.push({ input: input, keep: keep || "" });
    input.focus({ preventScroll: true });
  }
  function catClear(bad, err) {
    err.textContent = "";
    bad.forEach(function (b) {
      b.input.removeAttribute("aria-invalid");
      if (b.keep) b.input.setAttribute("aria-describedby", b.keep);
      else b.input.removeAttribute("aria-describedby");
    });
    bad.length = 0;
  }
  function catThumb(src) {
    var frame = el("div", "fthumb");
    var img = el("img", "");
    img.setAttribute("alt", "");
    img.setAttribute("src", previewUrl(src));
    img.setAttribute("loading", "lazy");
    frame.appendChild(img);
    return frame;
  }

  /* The Piece screen: asks for the piece (and the catalog's words) and draws it. */
  function pieceView(slug, note, focusAct) {
    PIECE_KEYS[pieceKey(slug)] = true;
    Promise.all([loadCatalog(), refresh()]).then(function () {
      if (sh.open) showPiece(slug, note, focusAct);
    }).catch(catFail);
  }
  function showPiece(slug, note, focusAct) {
    var doc = pieceDoc(slug);
    if (!doc || !doc.piece || !CAT.data) {
      showView({ id: "piece", title: cap(catWord()), nodes: [el("p", "snote", "This " + catWord() + " can't be changed here.")] });
      return;
    }
    var p = doc.piece;
    var word = catWord();
    var nodes = [];
    var host = el("div", "");
    var err = catErr();
    var nameF = docField(doc, "/name");
    var descF = docField(doc, "/description");
    /* The sheet's title is the word for the thing; its full name is the first line of the screen, so a long name is never cut. */
    if (nameF) host.appendChild(el("p", "pname", String(nameF.value)));
    if (note) {
      var noteNode = el("p", "snote", note);
      noteNode.setAttribute("role", "status");
      host.appendChild(noteNode);
    }
    if (p.status === "draft") host.appendChild(el("p", "snote", "Draft: not on your site yet"));
    if (p.status === "archived") host.appendChild(el("p", "snote", "Hidden from your site"));
    if (p.available === false) host.appendChild(el("p", "snote", CAT.data && CAT.data.words && CAT.data.words.unavailable ? CAT.data.words.unavailable : "Not available right now"));
    if (p.shown) host.appendChild(el("p", "snote", "Visitors see: " + p.shown));
    nodes.push(host);
    var gw = catPart(nodes, "words", "Words");
    if (nameF) addAct(gw, "Name: " + cutWords(nameF.value, 40), function () { pieceWordsView(slug, "/name"); }, "", "name");
    if (descF) addAct(gw, "Description: " + cutWords(descF.value, 40), function () { pieceWordsView(slug, "/description"); }, "", "description");

    piecePrices(nodes, slug, p);

    var gp = catPart(nodes, "photos", "Photos");
    var list = el("ul", "frows");
    var total = p.photos.length;
    p.photos.forEach(function (ph, i) {
      var li = el("li", "frow");
      var frame = el("div", "fthumb");
      var img = el("img", "");
      img.setAttribute("alt", ph.alt);
      img.setAttribute("src", previewUrl(ph.src));
      frame.appendChild(img);
      li.appendChild(frame);
      var acts = el("div", "ftext");
      acts.setAttribute("role", "group");
      acts.setAttribute("aria-label", "Photo " + (i + 1) + " of " + total + (i === 0 ? ", the cover" : ""));
      var make = function (label, key, run) {
        var b = button(label, "", function () { run(); });
        b.setAttribute("data-act", key + "-" + i);
        acts.appendChild(b);
      };
      var put = function (at, to) {
        var next = p.photos.slice();
        var moved = next.splice(at, 1)[0];
        next.splice(to, 0, moved);
        return next;
      };
      if (i > 0) make("Make cover", "cover", function () { pieceSave(slug, "/photos", put(i, 0), "cover-0", null, "Photo 1 of " + total + ", the cover"); });
      if (i > 0) make("Earlier", "earlier", function () { pieceSave(slug, "/photos", put(i, i - 1), "earlier-" + (i - 1), null, "Photo " + i + " of " + total); });
      if (i < total - 1) make("Later", "later", function () { pieceSave(slug, "/photos", put(i, i + 1), "later-" + (i + 1), null, "Photo " + (i + 2) + " of " + total); });
      if (total > 1) make("Remove", "remove", function () { pieceSave(slug, "/photos", p.photos.filter(function (x, at) { return at !== i; }), "remove-" + Math.min(i, total - 2), null, "Photo removed. " + (total - 1) + " left."); });
      li.appendChild(acts);
      list.appendChild(li);
    });
    gp.appendChild(list);
    var addWhy = !BOOT.uploadsOn ? NO_UPLOADS : total >= PIECE_MAX_PHOTOS ? "A " + word + " can have at most " + PIECE_MAX_PHOTOS + " photos. Remove one to add another." : "";
    addAct(gp, "Add a photo", function () { chooseFile("image/*", function (input) { pieceAddPhotoView(slug, input); }); }, addWhy, "add-photo");

    var filters = CAT.data.filters || [];
    if (filters.length > 0) {
      var gf = catPart(nodes, "filters", "Filters");
      var boxes = [];
      filters.forEach(function (f) {
        var fs = el("fieldset", "");
        fs.appendChild(el("legend", "fld", f.name));
        var have = Array.isArray(p.filters[f.id]) ? p.filters[f.id] : [];
        f.values.forEach(function (v) {
          var lab = el("label", "opt");
          var box = el("input", "");
          box.setAttribute("type", "checkbox");
          box.value = v.id;
          box.checked = have.indexOf(v.id) >= 0;
          lab.appendChild(box);
          lab.appendChild(document.createTextNode(v.label));
          fs.appendChild(lab);
          boxes.push({ filter: f.id, box: box });
        });
        gf.appendChild(fs);
      });
      var saveF = button("Save filters", "primary", function () {
        if (saveF.getAttribute("aria-disabled") === "true") return;
        var value = {};
        filters.forEach(function (f) { value[f.id] = []; });
        boxes.forEach(function (b) { if (b.box.checked) value[b.filter].push(b.box.value); });
        pieceSave(slug, "/filters", value, "save-filters", saveF);
      });
      saveF.setAttribute("data-act", "save-filters");
      var af = el("div", "acts");
      af.appendChild(saveF);
      gf.appendChild(af);
    }

    var gs = catPart(nodes, "state", "This " + word);
    addAct(gs, p.available === false ? "Mark available" : "Mark unavailable", function () { pieceSave(slug, "/available", p.available === false ? null : false, "available"); }, "", "available");
    if (p.status === "live") addAct(gs, "Hide from the site", function () { pieceStatus(slug, "archived", "Hidden. It leaves your site when you publish. Find it under Catalog, Not on your site."); }, "", "status");
    else if (p.status === "archived") addAct(gs, "Show on the site again", function () { pieceStatus(slug, "live", "Shown again. It is on your site when you publish."); }, "", "status");
    else addAct(gs, "Show on the site", function () { pieceStatus(slug, "live", "Shown. It is on your site when you publish."); }, "", "status");
    nodes.push(err);
    showView({ id: "piece", title: cap(word), nodes: nodes });
    sh.err = err;
    if (focusAct) {
      var f = sh.body.querySelector('[data-act="' + focusAct + '"]');
      /* A photo that moved or lost a button keeps the focus in its own row. */
      var at = /-(\d+)$/.exec(focusAct);
      if (!f && at) {
        var row = sh.body.querySelectorAll('[role="group"][aria-label^="Photo "]')[Number(at[1])];
        f = row ? row.querySelector("button") : null;
      }
      if (!f) f = sh.body.querySelector("button:not([aria-disabled=true])");
      if (f && f.isConnected) f.focus({ preventScroll: true });
    }
  }
  /* One change to one part of the piece, through the draft like every other change; the screen is drawn again from what the Worker holds. */
  function pieceSave(slug, pointer, value, focusAct, busyBtn, said) {
    sheetSay("");
    if (busyBtn) busyBtn.setAttribute("aria-disabled", "true");
    return api("POST", DRAFT_URL, { page: pieceKey(slug), pointer: pointer, value: value }).then(function (res) {
      if (busyBtn) busyBtn.removeAttribute("aria-disabled");
      if (!res.ok) { sheetSay(whyNot(res, "That wasn't saved")); return false; }
      return refresh().then(function () {
        announce(said || CHANGED);
        if (sh.open) showPiece(slug, "", focusAct);
        return true;
      });
    }).catch(function (e) { if (busyBtn) busyBtn.removeAttribute("aria-disabled"); catFail(e); return false; });
  }
  function pieceStatus(slug, status, note) {
    sheetSay("");
    api("POST", CAT_URL + "/status", { slug: slug, status: status }).then(function (res) {
      if (!res.ok) { sheetSay(whyNot(res, "That wasn't changed")); return; }
      return Promise.all([refresh(), loadCatalog()]).then(function () {
        announce(note);
        if (sh.open) showPiece(slug, note, "status");
      });
    }).catch(catFail);
  }
  /* A piece's name or description: one field, its count, and Save. */
  function pieceWordsView(slug, pointer) {
    var doc = pieceDoc(slug);
    var rule = PIECE_WORDS[pointer];
    var f = doc ? docField(doc, pointer) : null;
    if (!rule || !f) return;
    var input = el(rule.long ? "textarea" : "input", "");
    input.id = "hl-piece-words";
    if (rule.long) input.setAttribute("rows", "5");
    else input.setAttribute("type", "text");
    input.setAttribute("maxlength", String(rule.max));
    input.value = String(f.value === null || f.value === undefined ? "" : f.value);
    var label = el("label", "fld", rule.label);
    label.setAttribute("for", input.id);
    var count = el("p", "help");
    count.id = "hl-piece-count";
    var n = function () { count.textContent = input.value.length + " of " + rule.max; };
    input.addEventListener("input", n);
    n();
    input.setAttribute("aria-describedby", count.id);
    var err = catErr();
    var bad = [];
    var back = pointer === "/name" ? "name" : "description";
    var save = button("Save", "primary", function () {
      if (save.getAttribute("aria-disabled") === "true") return;
      var v = input.value.trim();
      catClear(bad, err);
      if (v.length < rule.min || v.length > rule.max) {
        catBad(bad, input, err, rule.label + " needs " + rule.min + " to " + rule.max + " characters. It has " + v.length + ".", count.id);
        return;
      }
      if (v === String(f.value || "")) { showPiece(slug, "", back); return; }
      pieceSave(slug, pointer, v, back, save);
    });
    var cancel = button("Cancel", "", function () { showPiece(slug, "", back); });
    var acts = el("div", "acts");
    acts.appendChild(save);
    acts.appendChild(cancel);
    showView({ id: "piece-words", title: rule.label, sub: cap(catWord()), nodes: [label, input, count, err, acts], focus: input });
    sh.err = err;
  }
  /* A photo for the piece: the file is read, then its words are asked for, then it joins the end of the list. */
  function pieceAddPhotoView(slug, input) {
    var chosen = { id: null };
    var prev = el("img", "prev");
    prev.setAttribute("alt", "");
    var note = el("p", "help");
    note.setAttribute("role", "status");
    var err = catErr();
    var block = altBlock({ field: { altMax: BOOT.altMax } }, "");
    var uploading = false;
    var ctl = {
      error: function (text) { err.textContent = text || ""; },
      busy: function (on) { uploading = on; },
      close: function () { closeSheet({}); }
    };
    var save = button("Add photo", "primary", function () {
      if (save.getAttribute("aria-disabled") === "true") return;
      if (!chosen.id) { err.textContent = uploading ? "The photo is still being added." : "Choose a photo first."; return; }
      var text = needAlt(block.alt, err);
      if (!text) return;
      var doc = pieceDoc(slug);
      var photos = doc && doc.piece ? doc.piece.photos.slice() : [];
      photos.push({ src: "upload:" + chosen.id, alt: text });
      pieceSave(slug, "/photos", photos, "add-photo", save);
    });
    var cancel = button("Cancel", "", function () { showPiece(slug, "", "add-photo"); });
    var acts = el("div", "acts");
    acts.appendChild(save);
    acts.appendChild(cancel);
    showView({ id: "piece-photo", title: "Add a photo", sub: cap(catWord()), nodes: [prev, note].concat(block.nodes, [err, acts]), focus: block.alt });
    sh.err = err;
    upload(input, ctl, prev, note, chosen);
  }

  /* The Catalog screen: a way to a new piece, and the pieces that are not on the site (drafts and hidden ones). */
  function catalogView(ctx) {
    loadCatalog().then(function (data) {
      if (!sh.open) return;
      if (!data) {
        showView({ id: "catalog", title: "Catalog", nodes: [el("p", "snote", "The catalog can't be changed here.")] });
        return;
      }
      var word = data.itemWord.singular;
      var nodes = [];
      var host = el("div", "");
      var err = catErr();
      if (data.pricing) addAct(host, "Prices", function () { pricesView(); }, "", "prices");
      addAct(host, "New " + word, function () { newPieceView(); }, "", "new-piece");
      nodes.push(host);
      var gn = catPart(nodes, "off", "Not on your site");
      var off = data.pieces.filter(function (x) { return x.status !== "live"; });
      if (off.length === 0) gn.appendChild(el("p", "snote", "Nothing here. A new " + word + " starts here as a draft, and a hidden one waits here."));
      var list = el("ul", "frows");
      off.slice(0, 40).forEach(function (x, i) {
        var li = el("li", "frow");
        if (x.cover) li.appendChild(catThumb(x.cover.src));
        var text = el("div", "ftext");
        var open = button(x.name, "act", function () { sh.lastAct = "piece-" + x.slug; pieceView(x.slug); });
        open.setAttribute("data-act", "piece-" + x.slug);
        var state = el("p", "fdesc", x.status === "draft" ? "Draft" : "Hidden");
        state.id = "hl-cat-st" + i;
        open.setAttribute("aria-describedby", state.id);
        text.appendChild(open);
        text.appendChild(state);
        li.appendChild(text);
        list.appendChild(li);
      });
      if (off.length > 0) gn.appendChild(list);
      if (off.length > 40) gn.appendChild(el("p", "snote", "And " + (off.length - 40) + " more."));
      nodes.push(err);
      showView({ id: "catalog", title: "Your " + data.itemWord.plural, nodes: nodes });
      sh.err = err;
    }).catch(catFail);
  }

  /* The short form for a new piece: it starts as a draft, nothing is on the site until it is shown and published. */
  function newPieceView() {
    var make = function () {
      var data = CAT.data;
      if (!sh.open) return;
      if (!data) { showView({ id: "piece-new", title: "New", nodes: [el("p", "snote", "The catalog can't be changed here.")] }); return; }
      var word = data.itemWord.singular;
      var nodes = [];
      var nameLab = el("label", "fld", "Name");
      nameLab.setAttribute("for", "hl-new-name");
      var nameIn = el("input", "");
      nameIn.id = "hl-new-name";
      nameIn.setAttribute("type", "text");
      nameIn.setAttribute("maxlength", "80");
      var descLab = el("label", "fld", "Description");
      descLab.setAttribute("for", "hl-new-desc");
      var descIn = el("textarea", "");
      descIn.id = "hl-new-desc";
      descIn.setAttribute("rows", "3");
      descIn.setAttribute("maxlength", "600");
      nodes.push(nameLab, nameIn, descLab, descIn);
      var chosen = { id: null };
      var prev = el("img", "prev");
      prev.setAttribute("alt", "");
      prev.hidden = true;
      var note = el("p", "help");
      note.setAttribute("role", "status");
      var err = catErr();
      var block = altBlock({ field: { altMax: BOOT.altMax } }, "");
      var uploading = false;
      var ctl = {
        error: function (text) { err.textContent = text || ""; },
        busy: function (on) { uploading = on; },
        close: function () { closeSheet({}); },
        done: function () { prev.hidden = false; }
      };
      var gph = el("div", "");
      gph.setAttribute("role", "group");
      var phh = el("h3", "part", "Photo");
      phh.id = "hl-new-photo";
      gph.setAttribute("aria-labelledby", phh.id);
      gph.appendChild(phh);
      var choose;
      if (BOOT.uploadsOn) choose = addAct(gph, "Choose a photo", function () { chooseFile("image/*", function (input) { upload(input, ctl, prev, note, chosen); }); }, "", "new-photo");
      else choose = addAct(gph, "Choose a photo", null, NO_UPLOADS, "new-photo");
      gph.appendChild(prev);
      gph.appendChild(note);
      block.nodes.forEach(function (n) { gph.appendChild(n); });
      nodes.push(gph);
      var gpr = el("fieldset", "");
      gpr.appendChild(el("legend", "fld", "Price"));
      var lowLab = el("label", "fld", "Lowest price");
      lowLab.setAttribute("for", "hl-new-low");
      var low = el("input", "");
      low.id = "hl-new-low";
      low.setAttribute("type", "text");
      low.setAttribute("inputmode", "numeric");
      var highLab = el("label", "fld", "Highest price");
      highLab.setAttribute("for", "hl-new-high");
      var high = el("input", "");
      high.id = "hl-new-high";
      high.setAttribute("type", "text");
      high.setAttribute("inputmode", "numeric");
      var askLab = el("label", "opt");
      var ask = el("input", "");
      ask.setAttribute("type", "checkbox");
      askLab.appendChild(ask);
      askLab.appendChild(document.createTextNode("Price on request"));
      ask.addEventListener("change", function () {
        low.disabled = ask.checked;
        high.disabled = ask.checked;
      });
      [lowLab, low, highLab, high, askLab].forEach(function (n) { gpr.appendChild(n); });
      nodes.push(gpr);
      /* The price table's option groups, ticked for the groups at least half of the live pieces use (at most four). */
      var optBoxes = [];
      var groups = data.pricing && data.pricing.groups ? data.pricing.groups : [];
      if (groups.length > 0) {
        var live = data.pieces.filter(function (x) { return x.status === "live"; });
        var go = el("fieldset", "");
        go.appendChild(el("legend", "fld", "Option groups"));
        var ticks = 0;
        groups.forEach(function (gr) {
          var lab = el("label", "opt");
          var ob = el("input", "");
          ob.setAttribute("type", "checkbox");
          ob.value = gr.id;
          var uses = live.filter(function (x) { return Array.isArray(x.options) && x.options.indexOf(gr.id) >= 0; }).length;
          if (live.length > 0 && uses * 2 >= live.length && ticks < 4) { ob.checked = true; ticks += 1; }
          lab.appendChild(ob);
          lab.appendChild(document.createTextNode(gr.name));
          go.appendChild(lab);
          optBoxes.push(ob);
        });
        nodes.push(go);
      }
      var boxes = [];
      if (data.filters.length > 0) {
        var gf = catPart(nodes, "new-filters", "Filters, if you know them");
        data.filters.forEach(function (f) {
          var fs = el("fieldset", "");
          fs.appendChild(el("legend", "fld", f.name));
          f.values.forEach(function (v) {
            var lab = el("label", "opt");
            var box = el("input", "");
            box.setAttribute("type", "checkbox");
            box.value = v.id;
            lab.appendChild(box);
            lab.appendChild(document.createTextNode(v.label));
            fs.appendChild(lab);
            boxes.push({ filter: f.id, box: box });
          });
          gf.appendChild(fs);
        });
      }
      var bad = [];
      var add = button("Add as a draft", "primary", function () {
        if (add.getAttribute("aria-disabled") === "true") return;
        catClear(bad, err);
        var nm = nameIn.value.trim();
        var ds = descIn.value.trim();
        if (nm.length < 1 || nm.length > 80) { catBad(bad, nameIn, err, "Give the " + word + " a name of 1 to 80 characters."); return; }
        if (ds.length < 1 || ds.length > 600) { catBad(bad, descIn, err, "Describe the " + word + " in 1 to 600 characters."); return; }
        if (!chosen.id) { catBad(bad, choose, err, uploading ? "The photo is still being added." : "Choose a photo first."); return; }
        var text = needAlt(block.alt, err);
        if (!text) { block.alt.setAttribute("aria-describedby", "hl-alt-help hl-alt-count " + err.id); bad.push({ input: block.alt, keep: "hl-alt-help hl-alt-count" }); return; }
        var price = "ask";
        if (!ask.checked) {
          var lowText = low.value.trim();
          var highText = high.value.trim();
          if (!/^[0-9]{1,7}$/.test(lowText)) { catBad(bad, low, err, "Give the lowest price as a whole number."); return; }
          if (!/^[0-9]{1,7}$/.test(highText)) { catBad(bad, high, err, "Give the highest price as a whole number."); return; }
          if (parseInt(highText, 10) < parseInt(lowText, 10)) { catBad(bad, high, err, "The highest price can't be below the lowest."); return; }
          price = { low: parseInt(lowText, 10), high: parseInt(highText, 10) };
        }
        var chosenFilters = {};
        boxes.forEach(function (b) { if (b.box.checked) (chosenFilters[b.filter] = chosenFilters[b.filter] || []).push(b.box.value); });
        add.setAttribute("aria-disabled", "true");
        api("POST", CAT_URL + "/new", { name: nm, description: ds, photo: { src: "upload:" + chosen.id, alt: text }, price: price, filters: chosenFilters, options: optBoxes.length > 0 ? optBoxes.filter(function (ob) { return ob.checked; }).map(function (ob) { return ob.value; }) : undefined }).then(function (res) {
          add.removeAttribute("aria-disabled");
          if (!res.ok) { err.textContent = whyNot(res, "That wasn't added"); return; }
          announce("Added as a draft. Choose Show on the site, then publish, when it's ready.");
          loadCatalog().catch(function () {});
          pieceView(res.slug, "Added as a draft. Choose Show on the site, then publish, when it's ready.", "status");
        }).catch(function (e) { add.removeAttribute("aria-disabled"); catFail(e); });
      });
      var cancel = button("Cancel", "", function () { backToMain(); });
      var acts = el("div", "acts");
      acts.appendChild(add);
      acts.appendChild(cancel);
      nodes.push(err, acts);
      showView({ id: "piece-new", title: "New " + word, nodes: nodes, focus: nameIn });
      sh.err = err;
    };
    if (CAT.data) make();
    else loadCatalog().then(make).catch(catFail);
  }

  /* ---------- Prices: a piece's base price and amounts, the Prices screen, and the check that runs before every save (spec P1, P3, R1 to R4) ---------- */

  var PRICING_PAGE = "settings:pricing";
  var CHECK_URL = "/owner/edit/catalog/check";
  var SAVE_URL = "/owner/edit/catalog/save";
  var PRICE_ROUNDING = [1, 5, 10, 25, 50, 100, 500, 1000];
  var PRICE_N = 0;
  function stable(v) {
    if (Array.isArray(v)) return "[" + v.map(stable).join(",") + "]";
    if (v && typeof v === "object") return "{" + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ":" + stable(v[k]); }).join(",") + "}";
    return JSON.stringify(v === undefined ? null : v);
  }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  /* A number as typed: whole, or with up to two decimals where the site takes cents; null when it is not one. */
  function readNumber(text, step) {
    var t = String(text).trim();
    return (step < 1 ? /^[0-9]{1,7}(\.[0-9]{1,2})?$/ : /^[0-9]{1,7}$/).test(t) ? Number(t) : null;
  }
  function priceLabel(host, text) {
    var id = "hl-pr-" + (++PRICE_N);
    var lab = el("label", "fld", text);
    lab.setAttribute("for", id);
    host.appendChild(lab);
    return id;
  }
  function priceField(host, text, value, extra) {
    var id = priceLabel(host, text);
    var input = el("input", "");
    input.id = id;
    input.setAttribute("type", "text");
    input.setAttribute("inputmode", "decimal");
    input.value = value === null || value === undefined ? "" : String(value);
    if (extra) input.setAttribute("data-act", extra);
    host.appendChild(input);
    return input;
  }
  function warnNode(role) {
    var box = el("div", "warnbox");
    if (role) box.setAttribute("role", role);
    var ic = icon("warn");
    box.appendChild(ic);
    var text = el("div", "");
    box.appendChild(text);
    box.hidden = true;
    return { box: box, text: text };
  }
  /* The sign the table's currency is written with (USD is "$"); the code itself when the browser does not know it. */
  function currencySign(code) {
    try {
      var parts = new Intl.NumberFormat("en-US", { style: "currency", currency: code }).formatToParts(0);
      for (var i = 0; i < parts.length; i++) if (parts[i].type === "currency") return parts[i].value;
    } catch (e) { /* the code stands in */ }
    return code ? String(code) : "";
  }

  /* One group of controls and the check behind them. collect() answers { edits, local }: the edits the controls now hold (only what differs from the table) and what is wrong with a typed value before the Worker is asked, each as { text, input } so the problem is tied to its own field. Only one short sentence is a live region; the details (the problems and the impact) are plain text, so a pause between keystrokes does not read them all again. */
  function priceForm(slug, collect, done) {
    var f = { seq: 0, timer: null, ok: false, checking: false, edits: [], inputs: [], said: "", key: "", last: "", firstBad: null };
    var problems = warnNode("");
    problems.box.id = "hl-pr-box" + (++PRICE_N);
    problems.box.setAttribute("tabindex", "-1");
    var summary = el("p", "snote");
    summary.setAttribute("role", "status");
    var shownNode = el("p", "snote");
    shownNode.hidden = true;
    var impact = el("div", "");
    var lots = warnNode("");
    lots.text.appendChild(el("p", "", "That's a lot of prices. Look at the preview before you publish."));
    var err = catErr();
    var save = button("Save prices", "primary", function () { f.save(); });
    save.setAttribute("aria-disabled", "true");
    save.setAttribute("data-act", "save-prices");
    var acts = el("div", "acts");
    acts.appendChild(save);
    var help = el("p", "help", "Prices are checked as you change them. Nothing is saved until you press Save.");
    f.nodes = [help, summary, problems.box, shownNode, impact, lots.box, err, acts];
    f.err = err;
    /* The one live sentence: it changes only when its words do. */
    var say = function (text) {
      if (text === f.said) return;
      f.said = text;
      summary.textContent = text;
    };
    /* name: the words a refusal from the Worker uses for this field (a choice's label), so the refusal can be tied to it. */
    f.add = function (input, changed, name) {
      f.inputs.push({ input: input, changed: changed, name: name || "", keep: input.getAttribute("aria-describedby") || "" });
      /* A change event on leaving a field (pressing Save does) is not a new value: only a different value asks for a new check. */
      var read = function () { return input.type === "checkbox" ? String(input.checked) : input.value; };
      var last = read();
      var again = function () {
        var now = read();
        if (now === last) return;
        last = now;
        f.last = input.getAttribute("data-act") || "";
        f.touch();
      };
      input.addEventListener("input", again);
      input.addEventListener("change", again);
    };
    f.touch = function () {
      f.ok = false;
      f.checking = true;
      save.setAttribute("aria-disabled", "true");
      err.textContent = "";
      if (f.timer) clearTimeout(f.timer);
      f.timer = setTimeout(f.run, 350);
    };
    /* Only the fields a problem names are invalid, each described by its own problem. */
    var tie = function (items) {
      var mine = [];
      items.forEach(function (it, i) { if (it.input) mine.push({ input: it.input, id: problems.box.id + "-" + i }); });
      f.inputs.forEach(function (x) {
        var hit = null;
        mine.forEach(function (m) { if (m.input === x.input && !hit) hit = m; });
        if (hit) {
          x.input.setAttribute("aria-invalid", "true");
          x.input.setAttribute("aria-describedby", (x.keep ? x.keep + " " : "") + hit.id);
        } else {
          x.input.removeAttribute("aria-invalid");
          if (x.keep) x.input.setAttribute("aria-describedby", x.keep);
          else x.input.removeAttribute("aria-describedby");
        }
      });
      return mine.length ? mine[0].input : null;
    };
    f.show = function (res, focusProblem) {
      shownNode.hidden = true;
      lots.box.hidden = true;
      clear(impact);
      save.textContent = "Save prices";
      save.setAttribute("aria-disabled", "true");
      f.ok = false;
      f.checking = false;
      var finish = function (items) {
        var first = tie(items);
        f.firstBad = first || (items.length ? problems.box : null);
        if (focusProblem && f.firstBad && f.firstBad.isConnected) f.firstBad.focus({ preventScroll: true });
      };
      if (!res) {
        problems.box.hidden = true;
        f.key = "";
        clear(problems.text);
        say("");
        finish([]);
        return;
      }
      var list = res.problems && res.problems.length ? res.problems : res.ok === false ? [whyNot(res, "Your changes weren't checked")] : [];
      var items = list.map(function (t) {
        if (typeof t !== "string") return t;
        var hit = null;
        f.inputs.forEach(function (x) { if (!hit && x.name && x.changed() && t.indexOf(x.name) >= 0) hit = x.input; });
        return { text: t, input: hit };
      });
      if (items.length) {
        var key = items.map(function (it) { return it.text; }).join("\n");
        /* The problem text is filled again only when it is different. */
        if (key !== f.key) {
          f.key = key;
          clear(problems.text);
          items.forEach(function (it, i) {
            var line = el("p", "", it.text);
            line.id = problems.box.id + "-" + i;
            problems.text.appendChild(line);
          });
        }
        problems.box.hidden = false;
        say("Not saved yet: " + items[0].text);
        finish(items);
        return;
      }
      problems.box.hidden = true;
      f.key = "";
      clear(problems.text);
      finish([]);
      if (res.shown) {
        shownNode.textContent = "Visitors see: " + res.shown;
        shownNode.hidden = false;
      }
      var imp = res.impact || { total: 0, lines: [], more: 0 };
      var word = res.itemWord ? (imp.total === 1 ? res.itemWord.singular : res.itemWord.plural) : "pieces";
      var said = "";
      if (imp.total > 0) {
        said = "This changes the price of " + imp.total + " " + word + ". ";
        impact.appendChild(el("p", "snote", "This changes the price of " + imp.total + " " + word + "."));
        var ul = el("ul", "nowlist");
        imp.lines.forEach(function (l) { ul.appendChild(el("li", "", l.name + " (" + l.choice + "): was " + l.was + ", now " + l.now)); });
        impact.appendChild(ul);
        if (imp.more > 0) impact.appendChild(el("p", "help", "and " + imp.more + " more."));
      }
      if (res.warn) {
        lots.box.hidden = false;
        save.textContent = "Change " + imp.total + " prices";
      }
      say(said + "Ready to save.");
      save.removeAttribute("aria-disabled");
      f.ok = true;
    };
    f.run = function () {
      f.timer = null;
      var c = collect();
      f.edits = c.edits;
      if (c.local.length) { f.show({ ok: true, problems: c.local }); return; }
      if (c.edits.length === 0) { f.show(null); return; }
      var mine = ++f.seq;
      api("POST", CHECK_URL, { edits: c.edits, slug: slug || undefined }).then(function (res) {
        if (mine === f.seq && sh.open) f.show(res);
      }).catch(function (e) { f.checking = false; catFail(e); });
    };
    f.save = function () {
      if (f.checking) { announce("Still checking. Try again in a moment."); return; }
      if (!f.ok || save.getAttribute("aria-disabled") === "true") {
        /* A refused check already says why: take the owner to it. */
        if (f.firstBad && f.firstBad.isConnected) f.firstBad.focus({ preventScroll: true });
        else announce("Nothing has changed yet.");
        return;
      }
      save.setAttribute("aria-disabled", "true");
      var mine = ++f.seq;
      api("POST", SAVE_URL, { edits: f.edits, slug: slug || undefined }).then(function (res) {
        if (!res.ok) { f.show(res, true); return; }
        return Promise.all([refresh(), loadCatalog()]).then(function () {
          if (mine !== f.seq) return;
          announce(CHANGED);
          if (sh.open) done(res, f.last);
        });
      }).catch(function (e) { save.removeAttribute("aria-disabled"); catFail(e); });
    };
    return f;
  }

  /* The Prices part of a piece's screen: its base price, and the amounts it has of its own. */
  function piecePrices(nodes, slug, p) {
    var pricing = CAT.data && CAT.data.pricing;
    var g = catPart(nodes, "prices", "Prices");
    if (!pricing) { g.appendChild(el("p", "snote", "Prices can't be changed here.")); return; }
    var step = CAT.data.step || 1;
    var ask = p.price === "ask";
    var low = priceField(g, "Lowest price", ask ? "" : p.price && p.price.low, "price-low");
    var high = priceField(g, "Highest price", ask ? "" : p.price && p.price.high, "price-high");
    var askLab = el("label", "opt");
    var askBox = el("input", "");
    askBox.setAttribute("type", "checkbox");
    askBox.checked = ask;
    askBox.setAttribute("data-act", "price-ask");
    askLab.appendChild(askBox);
    askLab.appendChild(document.createTextNode("Price on request"));
    g.appendChild(askLab);
    var sync = function () { low.disabled = askBox.checked; high.disabled = askBox.checked; };
    askBox.addEventListener("change", sync);
    sync();
    var rows = [];
    var form;
    var used = Array.isArray(p.options) ? p.options : [];
    var boxes = [];
    /* The table's option groups as tick boxes; a ticked group shows a row for each of its choices, empty where the piece has no amount yet. */
    if (pricing.groups.length > 0) {
      var og = el("fieldset", "");
      og.appendChild(el("legend", "fld", "Option groups"));
      pricing.groups.forEach(function (group) {
        var lab = el("label", "opt");
        var box = el("input", "");
        box.setAttribute("type", "checkbox");
        box.checked = used.indexOf(group.id) >= 0;
        box.setAttribute("data-act", "price-opt-" + group.id);
        lab.appendChild(box);
        lab.appendChild(document.createTextNode(group.name));
        og.appendChild(lab);
        boxes.push({ gid: group.id, box: box, was: box.checked });
      });
      g.appendChild(og);
    }
    var ticked = function (gid) {
      var on = false;
      boxes.forEach(function (b) { if (b.gid === gid && b.box.checked) on = true; });
      return on;
    };
    pricing.groups.forEach(function (group) {
      var gid = group.id;
      var exact = pricing.exact && pricing.exact[slug] && pricing.exact[slug][gid] ? pricing.exact[slug][gid] : null;
      var amounts = pricing.amounts && pricing.amounts[slug] && pricing.amounts[slug][gid] ? pricing.amounts[slug][gid] : null;
      var kind = exact ? "exact" : "amounts";
      var table = exact || amounts || {};
      var fs = el("fieldset", "");
      fs.appendChild(el("legend", "fld", group.name));
      var choices = [];
      group.choices.forEach(function (c) {
        var text = (kind === "exact" ? "Price with " : "Adds with ") + c.label;
        var input = priceField(fs, text, Object.prototype.hasOwnProperty.call(table, c.id) ? table[c.id] : "", "price-" + gid + "-" + c.id);
        choices.push({ id: c.id, input: input, name: c.label, label: text, was: Object.prototype.hasOwnProperty.call(table, c.id) ? String(table[c.id]) : "" });
      });
      fs.appendChild(el("p", "help", kind === "exact" ? "Leave an amount empty to not offer that choice." : "Leave these empty to use the price table's rule for " + group.name + "."));
      fs.hidden = !ticked(gid);
      boxes.forEach(function (b) { if (b.gid === gid) b.box.addEventListener("change", function () { fs.hidden = !b.box.checked; }); });
      g.appendChild(fs);
      rows.push({ kind: kind, gid: gid, choices: choices });
    });
    var collect = function () {
      var local = [];
      var out = [];
      var value = "ask";
      if (!askBox.checked) {
        var l = readNumber(low.value, 1);
        var h = readNumber(high.value, 1);
        if (l === null) local.push({ text: "Give the lowest price as a whole number.", input: low });
        else if (h === null) local.push({ text: "Give the highest price as a whole number.", input: high });
        else if (h < l) local.push({ text: "The highest price can't be below the lowest.", input: high });
        else value = { low: l, high: h };
      }
      if (!local.length && stable(value) !== stable(p.price)) out.push({ page: pieceKey(slug), pointer: "/price", value: value });
      var nextOptions = pricing.groups.filter(function (x) { return ticked(x.id); }).map(function (x) { return x.id; });
      var wasOptions = pricing.groups.filter(function (x) { return used.indexOf(x.id) >= 0; }).map(function (x) { return x.id; });
      if (stable(nextOptions) !== stable(wasOptions)) out.push({ page: pieceKey(slug), pointer: "/options", value: nextOptions });
      ["amounts", "exact"].forEach(function (kind) {
        var current = pricing[kind] && pricing[kind][slug] ? pricing[kind][slug] : {};
        var next = clone(current);
        rows.forEach(function (r) {
          if (!ticked(r.gid)) { delete next[r.gid]; return; }
          if (r.kind !== kind) return;
          var obj = {};
          r.choices.forEach(function (c) {
            var t = c.input.value.trim();
            if (t === "") return;
            var n = readNumber(t, step);
            if (n === null) local.push({ text: c.label + " needs " + (step < 1 ? "a number, such as 12 or 12.50." : "a whole number."), input: c.input });
            else obj[c.id] = n;
          });
          if (Object.keys(obj).length) next[r.gid] = obj;
          else delete next[r.gid];
        });
        if (stable(next) !== stable(current)) out.push({ page: PRICING_PAGE, pointer: "/" + kind + "/" + slug, value: Object.keys(next).length ? next : null });
      });
      return { edits: out, local: local };
    };
    form = priceForm(slug, collect, function (res, key) { pieceView(slug, CHANGED, key || "price-low"); });
    var changedOf = function (input, was) { return function () { return input.value.trim() !== was; }; };
    form.add(low, changedOf(low, ask ? "" : String(p.price && p.price.low)));
    form.add(high, changedOf(high, ask ? "" : String(p.price && p.price.high)));
    form.add(askBox, function () { return askBox.checked !== ask; });
    boxes.forEach(function (b) { form.add(b.box, function () { return b.box.checked !== b.was; }); });
    rows.forEach(function (r) { r.choices.forEach(function (c) { form.add(c.input, changedOf(c.input, c.was), c.name); }); });
    form.nodes.forEach(function (n) { g.appendChild(n); });
  }

  /* The Prices screen: the options, the estimate, and a way to each piece's own prices. */
  function pricesView(said, focusAct) {
    sheetSay("");
    loadCatalog().then(function (data) {
      if (!sh.open) return;
      var pricing = data && data.pricing;
      if (!pricing) { showView({ id: "prices", title: "Prices", nodes: [el("p", "snote", "Prices can't be changed here.")] }); return; }
      var step = data.step || 1;
      var nodes = [];
      if (said) {
        var noted = el("p", "snote", said);
        noted.setAttribute("role", "status");
        nodes.push(noted);
      }
      var inputs = [];
      var groupsOut = [];
      var sign = currencySign(pricing.currency);
      var go = catPart(nodes, "options", "Options");
      pricing.groups.forEach(function (group) {
        var fs = el("fieldset", "");
        fs.appendChild(el("legend", "fld", group.name));
        var rows = [];
        group.choices.forEach(function (c) {
          var row = el("fieldset", "chrow");
          row.appendChild(el("legend", "cn", c.label));
          var ctl = el("div", "chctl");
          var kind = "add" in c ? "add" : "multiply";
          var key = "pr-" + group.id + "-" + c.id;
          var sel = el("select", "");
          sel.setAttribute("aria-label", "How it changes the price");
          sel.setAttribute("data-act", key + "-kind");
          [["add", "Adds"], ["multiply", "Multiplies by"]].forEach(function (pair) {
            var o = el("option", "", pair[1]);
            o.value = pair[0];
            if (pair[0] === kind) o.selected = true;
            sel.appendChild(o);
          });
          var unit = el("span", "unit");
          unit.setAttribute("aria-hidden", "true");
          var hint = el("p", "help");
          hint.id = "hl-pr-hint" + (++PRICE_N);
          var num = el("input", "");
          num.setAttribute("type", "text");
          num.setAttribute("inputmode", "decimal");
          num.setAttribute("aria-label", "Amount");
          num.setAttribute("aria-describedby", hint.id);
          num.setAttribute("data-act", key + "-num");
          num.value = String(kind === "add" ? c.add : c.multiply);
          var unitSync = function () {
            var mul = sel.value === "multiply";
            unit.textContent = mul ? "\u00d7" : sign;
            hint.textContent = mul ? "The price is multiplied by this" : "Added to the base price";
          };
          sel.addEventListener("change", unitSync);
          unitSync();
          ctl.appendChild(sel);
          ctl.appendChild(unit);
          ctl.appendChild(num);
          row.appendChild(ctl);
          row.appendChild(hint);
          fs.appendChild(row);
          var was = { kind: kind, text: num.value };
          rows.push({ c: c, sel: sel, num: num, was: was });
          inputs.push({ input: sel, name: c.label, changed: function () { return sel.value !== was.kind; } });
          inputs.push({ input: num, name: c.label, changed: function () { return num.value.trim() !== was.text; } });
        });
        groupsOut.push({ group: group, rows: rows });
        go.appendChild(fs);
      });
      var ge = catPart(nodes, "estimate", "Estimate");
      var roundId = priceLabel(ge, "Round estimates to a multiple of");
      var round = el("select", "");
      round.id = roundId;
      round.setAttribute("data-act", "pr-round");
      PRICE_ROUNDING.forEach(function (n) { var o = el("option", "", String(n)); o.value = String(n); if (n === pricing.rounding) o.selected = true; round.appendChild(o); });
      ge.appendChild(round);
      var spread = priceField(ge, "Spread, in percent (0 to 50)", pricing.spread, "pr-spread");
      var fee = pricing.perPerson;
      var feeIn = null;
      if (fee) {
        feeIn = {
          amount: priceField(ge, fee.label + ": amount per person", fee.amount, "pr-fee-amount"),
          min: priceField(ge, fee.label + ": fewest", fee.min, "pr-fee-min"),
          max: priceField(ge, fee.label + ": most", fee.max, "pr-fee-max")
        };
      }
      var noteId = priceLabel(ge, "Note under every estimate");
      var note = el("textarea", "");
      note.id = noteId;
      note.setAttribute("data-act", "pr-note");
      note.setAttribute("rows", "3");
      note.setAttribute("maxlength", "160");
      note.value = pricing.note;
      ge.appendChild(note);

      var collect = function () {
        var local = [];
        var out = [];
        var next = clone(pricing.groups);
        groupsOut.forEach(function (go2, gi) {
          go2.rows.forEach(function (r, ci) {
            var txt = r.num.value.trim();
            var entry = { id: r.c.id, label: r.c.label };
            if (r.sel.value === "multiply") {
              var m = Number(txt);
              if (txt === "" || isNaN(m) || m <= 0) { local.push({ text: r.c.label + " needs a multiplier above 0, such as 1.5.", input: r.num }); return; }
              entry.multiply = m;
            } else {
              var n = readNumber(txt, step);
              if (n === null) { local.push({ text: r.c.label + " needs " + (step < 1 ? "a number, such as 12 or 12.50." : "a whole number."), input: r.num }); return; }
              entry.add = n;
            }
            next[gi].choices[ci] = entry;
          });
        });
        if (!local.length && stable(next) !== stable(pricing.groups)) out.push({ page: PRICING_PAGE, pointer: "/groups", value: next });
        var rv = Number(round.value);
        if (rv !== pricing.rounding) out.push({ page: PRICING_PAGE, pointer: "/rounding", value: rv });
        var sv = Number(spread.value.trim());
        if (spread.value.trim() === "" || isNaN(sv) || sv < 0 || sv > 50) local.push({ text: "Spread needs a number from 0 to 50.", input: spread });
        else if (sv !== pricing.spread) out.push({ page: PRICING_PAGE, pointer: "/spread", value: sv });
        if (feeIn) {
          var a = readNumber(feeIn.amount.value, step);
          var mn = readNumber(feeIn.min.value, 1);
          var mx = readNumber(feeIn.max.value, 1);
          if (a === null) local.push({ text: fee.label + " needs an amount as a number.", input: feeIn.amount });
          else if (mn === null || mx === null) local.push({ text: fee.label + " needs a fewest and a most, as whole numbers.", input: mn === null ? feeIn.min : feeIn.max });
          else if (mx < mn) local.push({ text: fee.label + ": the most can't be below the fewest.", input: feeIn.max });
          else if (a !== fee.amount || mn !== fee.min || mx !== fee.max) out.push({ page: PRICING_PAGE, pointer: "/perPerson", value: Object.assign({}, fee, { amount: a, min: mn, max: mx }) });
        }
        var nv = note.value.trim();
        if (nv.length < 1 || nv.length > 160) local.push({ text: "The note needs 1 to 160 characters. It has " + nv.length + ".", input: note });
        else if (nv !== pricing.note) out.push({ page: PRICING_PAGE, pointer: "/note", value: nv });
        return { edits: out, local: local };
      };
      var form = priceForm(null, collect, function (res, key) { pricesView(CHANGED, key); });
      inputs.forEach(function (x) { form.add(x.input, x.changed, x.name); });
      form.add(round, function () { return Number(round.value) !== pricing.rounding; });
      form.add(spread, function () { return spread.value.trim() !== String(pricing.spread); });
      if (feeIn) {
        form.add(feeIn.amount, function () { return feeIn.amount.value.trim() !== String(fee.amount); });
        form.add(feeIn.min, function () { return feeIn.min.value.trim() !== String(fee.min); });
        form.add(feeIn.max, function () { return feeIn.max.value.trim() !== String(fee.max); });
      }
      form.add(note, function () { return note.value.trim() !== pricing.note; });
      var word = data.itemWord.singular;
      var gs = catPart(nodes, "each", "Each " + word + "'s prices");
      var findId = priceLabel(gs, "Find a " + word);
      var find = el("input", "");
      find.id = findId;
      find.setAttribute("type", "text");
      find.setAttribute("autocomplete", "off");
      gs.appendChild(find);
      var found = el("p", "help");
      found.setAttribute("role", "status");
      var results = el("ul", "frows");
      gs.appendChild(found);
      gs.appendChild(results);
      /* The count and the list follow the typing after a pause, and only when the words differ. */
      var asked = "";
      var searching = null;
      var search = function () {
        searching = null;
        var q = find.value.trim().toLowerCase();
        if (q === asked) return;
        asked = q;
        clear(results);
        if (!q) { found.textContent = ""; return; }
        var hits = data.pieces.filter(function (x) { return x.name.toLowerCase().indexOf(q) >= 0; });
        found.textContent = hits.length === 0 ? "Nothing found." : hits.length > 8 ? "Showing 8 of " + hits.length + ". Type more to narrow it down." : hits.length + " found.";
        hits.slice(0, 8).forEach(function (x) {
          var li = el("li", "frow");
          var text = el("div", "ftext");
          var open = button(x.name, "act", function () { pieceView(x.slug, "", "price-low"); });
          open.setAttribute("data-act", "price-" + x.slug);
          text.appendChild(open);
          li.appendChild(text);
          results.appendChild(li);
        });
      };
      find.addEventListener("input", function () {
        if (searching) clearTimeout(searching);
        searching = setTimeout(search, 400);
      });
      nodes.splice.apply(nodes, [said ? 3 : 2, 0].concat(form.nodes));
      showView({ id: "prices", title: "Prices", nodes: nodes });
      sh.err = form.err;
      if (focusAct) {
        var back = sh.body.querySelector('[data-act="' + focusAct + '"]');
        if (back && back.isConnected) back.focus({ preventScroll: true });
      }
    }).catch(catFail);
  }

  /* ---------- the Page screen: your pages, and this page's name and search words ---------- */

  var META_LIMITS = { "/title": { min: 1, max: 60 }, "/description": { min: 50, max: 160 }, "/menu/label": { min: 1, max: 24 } };
  function metaFields() {
    return st && st.meta && Array.isArray(st.meta.fields) ? st.meta.fields : [];
  }
  function pageHref(path) {
    return path;
  }
  function pageList() {
    var list = [];
    ((st && st.pages) || []).forEach(function (p) { list.push({ path: p.path, name: p.name, isNew: false }); });
    ((st && st.newPages) || []).forEach(function (p) { list.push({ path: p.path, name: p.name + " (new, not published)", isNew: true }); });
    return list;
  }
  function pageView(ctx) {
    var host = el("div", "");
    var list = pageList();
    if (list.length > 0) {
      var group = el("div", "grp");
      group.setAttribute("role", "group");
      group.setAttribute("aria-labelledby", "hl-pages-label");
      var lab = el("p", "cl", "Your pages");
      lab.id = "hl-pages-label";
      group.appendChild(lab);
      list.forEach(function (p) {
        var here = p.path === pagePath;
        var b = button(p.name, "act", null);
        b.setAttribute("data-act", "go");
        if (here) {
          b.setAttribute("aria-current", "page");
          b.setAttribute("aria-disabled", "true");
          var tag = el("span", "tag", "You are here");
          tag.setAttribute("aria-hidden", "true");
          b.appendChild(tag);
        } else b.addEventListener("click", function () { if (p.isNew) gotoNewPage(p.path); else leaveTo(pageHref(p.path)); });
        group.appendChild(b);
      });
      host.appendChild(group);
    }
    var fields = metaFields();
    if (fields.length > 0) {
      var meta = el("div", "grp");
      meta.setAttribute("role", "group");
      meta.setAttribute("aria-labelledby", "hl-meta-label");
      var ml = el("p", "cl", "This page");
      ml.id = "hl-meta-label";
      meta.appendChild(ml);
      fields.forEach(function (f) {
        var text = String(f.value === null || f.value === undefined ? "" : f.value);
        var shownText = text.length > 40 ? text.slice(0, 40).trimEnd() + "..." : text;
        addAct(meta, f.label + ": " + shownText, function () { metaView(ctx, f.pointer); }, "", "meta" + f.pointer);
      });
      host.appendChild(meta);
    }
    if (st && st.menuPages !== undefined) addAct(host, "Your menu", function () { menuScreen(""); }, "", "your-menu");
    if (EXTRA.ownerHome) addAct(host, "Owner home", function () { leaveTo("/owner"); }, "", "owner-home");
    var nodes = screenNodes(host);
    showView({ id: "page", title: "Switch page", nodes: nodes });
    sh.err = nodes[1];
  }
  /* One form for the page's name in the menu, its title and its description for search. Each changed field is saved through the draft route, one after another. one asks for a single field, maybe of another page: { page, field, title, done }, done giving the cursor its place after Save. */
  function metaView(ctx, focusPtr, one) {
    var fields = one ? [one.field] : metaFields();
    var rows = [];
    var nodes = [];
    var err = el("p", "err");
    err.setAttribute("role", "alert");
    fields.forEach(function (f, i) {
      var lim = META_LIMITS[f.pointer] || { min: 0, max: 200 };
      var min = typeof f.min === "number" ? f.min : lim.min;
      var max = typeof f.max === "number" ? f.max : lim.max;
      var long = f.pointer === "/description";
      var input = el(long ? "textarea" : "input", "");
      input.id = "hl-meta-" + i;
      if (!long) input.setAttribute("type", "text");
      else input.setAttribute("rows", "3");
      input.setAttribute("maxlength", String(max));
      input.value = String(f.value === null || f.value === undefined ? "" : f.value);
      var label = el("label", "fld", f.label);
      label.setAttribute("for", input.id);
      var count = el("p", "help");
      count.id = "hl-meta-n" + i;
      var describedBy = [count.id];
      var help = f.help ? el("p", "help", String(f.help)) : null;
      if (help) { help.id = "hl-meta-h" + i; describedBy.push(help.id); }
      var why = f.why ? el("p", "help", String(f.why)) : null;
      var n = function () {
        count.textContent = input.value.length + " of " + max + (min > 1 ? ", at least " + min : "");
        if (!why) return;
        var out = input.value.trim().length < min || input.value.trim().length > max;
        why.hidden = !out;
        input.setAttribute("aria-describedby", describedBy.concat(out ? [why.id] : []).join(" "));
      };
      if (why) { why.id = "hl-meta-w" + i; why.hidden = true; }
      input.addEventListener("input", n);
      nodes.push(label);
      if (help) nodes.push(help);
      if (f.pointer === "/menu/label") {
        var every = el("p", "help", EVERY_LINE);
        every.id = "hl-meta-every";
        describedBy.push(every.id);
        nodes.push(every);
      }
      input.setAttribute("aria-describedby", describedBy.join(" "));
      nodes.push(input);
      nodes.push(count);
      if (why) nodes.push(why);
      n();
      rows.push({ f: f, input: input, min: min, max: max });
    });
    var save = button("Save", "primary", function () {
      if (save.getAttribute("aria-disabled") === "true") return;
      hrClear(err, rows.map(function (r) { return r.input; }));
      var todo = [];
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        var v = r.input.value.trim();
        if (v === String(r.f.value === null || r.f.value === undefined ? "" : r.f.value)) continue;
        if (v.length < r.min || v.length > r.max) {
          hrRefuse(err, r.input, r.f.label + " needs " + (r.min === r.max ? r.min : r.min + " to " + r.max) + " characters. It has " + v.length + "." + (r.f.why ? " " + r.f.why : ""));
          return;
        }
        todo.push({ r: r, v: v });
      }
      if (todo.length === 0) { if (one && one.stay) one.done(); else closeSheet({}); return; }
      save.setAttribute("aria-disabled", "true");
      var next = function () {
        var t = todo.shift();
        if (!t) return refresh().then(function () {
          save.removeAttribute("aria-disabled");
          if (!one || !one.stay) closeSheet({ noFocus: true });
          if (one) one.done();
          else toBar();
          announce(CHANGED);
        });
        return api("POST", "/owner/edit/draft", { page: one ? one.page : pagePath, pointer: t.r.f.pointer, value: t.v }).then(function (res) {
          if (!res.ok) {
            save.removeAttribute("aria-disabled");
            hrRefuse(err, t.r.input, whyNot(res, "That wasn't saved"));
            return refresh();
          }
          if (st) st.draft.count = res.count;
          return next();
        });
      };
      next().catch(function (e) {
        save.removeAttribute("aria-disabled");
        if (isSignin(e)) { closeSheet({ noFocus: true }); signedOut(); } else err.textContent = lostWords(e);
      });
    });
    var bar = el("div", "savebar");
    bar.appendChild(save);
    bar.appendChild(err);
    var focus = null;
    rows.forEach(function (r) { if (r.f.pointer === focusPtr) focus = r.input; });
    hrShow({ id: "meta", title: one ? one.title : "This page", sub: one ? "" : "Its name and how it looks on Google", nodes: nodes.concat([bar]), focus: focus }, {}, err);
  }


  /* ---------- what the Business screens share (the screens are in layers/business.ts) ---------- */

  var DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
  var FACT_MAX = { name: 80, phone: 20, email: 120, address: 80, serviceArea: 120, hoursNote: 120, social: 300 };
  function cap(w) { return w.charAt(0).toUpperCase() + w.slice(1); }
  function hasToken(node, id) { return (node.getAttribute("aria-describedby") || "").split(" ").indexOf(id) >= 0; }
  function setToken(node, id, on) {
    var list = (node.getAttribute("aria-describedby") || "").split(" ").filter(function (t) { return t && t !== id; });
    if (on) list.push(id);
    if (list.length) node.setAttribute("aria-describedby", list.join(" "));
    else node.removeAttribute("aria-describedby");
  }
  /* What is wrong with a box, right under it and tied to it, so it is read with the box: "" once it is typed in again. */
  function boxErr(box, err, text) {
    if (!err.id) err.id = box.id + "-err";
    err.textContent = text;
    setToken(box, err.id, text !== "");
    if (text === "") { box.removeAttribute("aria-invalid"); return; }
    box.setAttribute("aria-invalid", "true");
    box.focus({ preventScroll: true });
    showNear(err);
  }
  function errLine() {
    var err = el("p", "err");
    err.setAttribute("role", "alert");
    return err;
  }
  function showNear(node) {
    if (node && node.scrollIntoView) node.scrollIntoView({ block: "nearest", behavior: "auto" });
  }
  function normHours(h) {
    if (!h || typeof h !== "object") return null;
    var out = {};
    DAYS.forEach(function (d) {
      var v = h[d];
      out[d] = v && typeof v === "object" ? { opens: String(v.opens), closes: String(v.closes) } : "closed";
    });
    return out;
  }
  /* ---------- the Style screen: colors, fonts and the logo ---------- */

  function brandOf() {
    return st && st.brand ? st.brand : null;
  }
  function swatchHex(s) {
    return typeof s === "string" ? s : s && (s.hex || s.value || s.color) ? String(s.hex || s.value || s.color) : "";
  }
  function fontName(role) {
    var b = brandOf();
    var cur = b && b.fonts ? b.fonts[role] : null;
    var id = cur && typeof cur === "object" ? cur.id : cur;
    var opts = b && b.fontOptions && b.fontOptions[role] ? b.fontOptions[role] : [];
    for (var i = 0; i < opts.length; i++) if (opts[i].id === id) return opts[i].name;
    return cur && typeof cur === "object" && cur.name ? cur.name : String(id || "");
  }
  /* A refused color answers with its reason and, when one exists, the nearest shade that is readable: refused(res) is told, otherwise the words show in err. */
  function saveBrand(pointer, value, err, control, after, refused) {
    /* A save can come back after the owner has moved to another screen: it then only says so, and never redraws or moves focus. */
    var from = sh.view;
    err.textContent = "";
    if (control) control.setAttribute("aria-disabled", "true");
    api("POST", "/owner/edit/draft", { page: "settings:brand", pointer: pointer, value: value }).then(function (res) {
      if (control) control.removeAttribute("aria-disabled");
      if (!res.ok) {
        if (refused && Object.prototype.hasOwnProperty.call(res, "nearest")) { refused(res); return null; }
        err.textContent = whyNot(res, "That wasn't saved");
        if (err.scrollIntoView) err.scrollIntoView({ block: "nearest" });
        return null;
      }
      if (st) st.draft.count = res.count;
      return refresh().then(function () { if (sh.open && sh.view === from) after(); else announce("Saved, not published."); });
    }).catch(function (e) {
      if (control) control.removeAttribute("aria-disabled");
      if (isSignin(e)) { closeSheet({ noFocus: true }); signedOut(); } else err.textContent = lostWords(e);
    });
  }
  /* A swatch is named by a plain color word, so a screen reader (or anyone who can't tell the colors apart) knows which it is. */
  var COLOR_WORDS = { "#1e4fa3": "blue", "#1f6b3a": "forest green", "#0f766e": "teal", "#6d28d9": "violet", "#be123c": "crimson", "#334155": "slate", "#9a3412": "rust", "#f5e663": "pale yellow",
    "#b91c1c": "red", "#a21caf": "magenta", "#1d4ed8": "bright blue", "#166534": "green", "#7c2d12": "brown", "#fb923c": "light orange" };
  /* A color with no name above is named by its hue, light or dark: "dark blue", never just numbers. */
  function guessWord(hex) {
    var r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
    var tone = l < 0.3 ? "dark " : l > 0.75 ? "light " : "";
    if (d < 0.08) return l < 0.15 ? "black" : l > 0.9 ? "white" : tone + "gray";
    var h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
    var name = h < 15 || h >= 345 ? "red" : h < 40 ? "orange" : h < 70 ? "yellow" : h < 160 ? "green" : h < 195 ? "teal" : h < 255 ? "blue" : h < 290 ? "violet" : "pink";
    return tone + name;
  }
  function colorName(hex) {
    var h = String(hex).toLowerCase();
    return /^#[0-9a-f]{6}$/.test(h) ? COLOR_WORDS[h] || guessWord(h) : h;
  }
  function colorWord(hex) {
    var h = String(hex).toLowerCase();
    if (!/^#[0-9a-f]{6}$/.test(h)) return h;
    return (COLOR_WORDS[h] || guessWord(h)) + " (" + h + ")";
  }
  var OUTSIDE = "This color isn't one of your brand's approved colors. It moves your site away from your brand, and it changes every page.";
  var NO_NEAREST = "No shade of that color is readable here. Pick one of your approved colors.";
  function isApproved(b, role) {
    var cur = String(b.colors && b.colors[role] ? b.colors[role] : "").toLowerCase();
    var list = b.approved && b.approved[role] ? b.approved[role] : [];
    return list.some(function (s) { return swatchHex(s).toLowerCase() === cur; });
  }
  /* A color that is hard to read is not saved. Its reason is said, with one button for the nearest shade that is readable. */
  function unreadable(box, role, title, reason, nearest, err, ctx) {
    clear(box);
    var said = reason || "That color is hard to read on this site.";
    /* The button below names the readable shade, so the sentence does not repeat it. */
    if (typeof nearest === "string") said = said.replace(/\s*Try #[0-9a-fA-F]{6}\.?$/, "");
    var why = el("p", "err", said);
    why.id = "hl-why-" + role;
    why.setAttribute("role", "alert");
    box.appendChild(why);
    var go = null;
    if (typeof nearest === "string" && /^#[0-9a-fA-F]{6}$/.test(nearest)) {
      var hex = nearest.toLowerCase();
      go = button("Use " + colorWord(hex) + " instead", "act", function () {
        saveBrand("/colors/" + role, hex, err, go, function () { styleView(ctx, "sw-" + role + hex); showChange(role === "accent" ? "accent" : "brand", title + ": " + colorName(hex), "sw-" + role + hex, hex); announce(title + " changed, not published."); });
      });
      go.setAttribute("data-act", "near-" + role);
      go.setAttribute("aria-describedby", why.id);
      box.appendChild(go);
      go.focus({ preventScroll: true });
    } else box.appendChild(el("p", "help", NO_NEAREST));
    if (box.scrollIntoView) box.scrollIntoView({ block: "nearest" });
  }
  function colorGroup(host, role, title, err, ctx) {
    var b = brandOf();
    var group = el("div", "grp");
    group.setAttribute("role", "group");
    group.setAttribute("aria-labelledby", "hl-col-" + role);
    var lab = el("p", "cl rl", title);
    lab.id = "hl-col-" + role;
    group.appendChild(lab);
    var current = String(b.colors && b.colors[role] ? b.colors[role] : "").toLowerCase();
    var box = el("div", "");
    var chose = function (hex, control, key) {
      saveBrand("/colors/" + role, hex, err, control, function () {
        sh.lastAct = key;
        styleView(ctx, key);
        showChange(role === "accent" ? "accent" : "brand", title + ": " + colorName(hex), key, hex);
        var b2 = brandOf();
        announce(title + " changed, not published." + (b2 && !isApproved(b2, role) ? " " + OUTSIDE : ""));
      }, function (res) { unreadable(box, role, title, words(res.problems, res.message), res.nearest, err, ctx); });
    };
    var swatchRow = function (list, approved) {
      var row = el("div", "swatches");
      var anyHard = false;
      list.forEach(function (s) {
        var hex = swatchHex(s).toLowerCase();
        if (!/^#[0-9a-f]{6}$/.test(hex)) return;
        var ok = !(s && typeof s === "object" && s.ok === false);
        var key = "sw-" + role + hex;
        var sw = button("", "swatch" + (ok ? "" : " hard"), function () {
          if (!ok) { unreadable(box, role, title, s.reason, s.nearest, err, ctx); return; }
          chose(hex, sw, key);
        });
        sw.style.background = hex;
        sw.setAttribute("aria-label", title + ": " + colorWord(hex) + (approved ? ", approved" : "") + (ok ? "" : ", hard to read"));
        sw.setAttribute("aria-pressed", String(hex === current));
        sw.setAttribute("data-act", key);
        if (!ok) {
          anyHard = true;
          var x = icon("cross");
          x.style.color = "#ffffff";
          x.style.filter = "drop-shadow(0 0 1px #000) drop-shadow(0 0 1px #000)";
          sw.appendChild(x);
        } else if (hex === current) {
          var mark = icon("check");
          mark.style.color = "#ffffff";
          mark.style.filter = "drop-shadow(0 0 1px #000)";
          sw.appendChild(mark);
        }
        row.appendChild(sw);
      });
      return { row: row, hard: anyHard };
    };
    var approvedList = b.approved && b.approved[role] ? b.approved[role] : [];
    var otherList = b.swatches && b.swatches[role] ? b.swatches[role] : [];
    var anyHard = false;
    if (approvedList.length > 0) {
      group.appendChild(el("p", "sub", "Approved colors"));
      group.appendChild(el("p", "help", "From your brand's style guide"));
      var a = swatchRow(approvedList, true);
      anyHard = anyHard || a.hard;
      group.appendChild(a.row);
    }
    if (otherList.length > 0) {
      group.appendChild(el("p", "sub", "Other colors"));
      var o = swatchRow(otherList, false);
      anyHard = anyHard || o.hard;
      group.appendChild(o.row);
    }
    if (anyHard) group.appendChild(el("p", "help", "A crossed-out color is hard to read on your site. Tap it to see why."));
    var other = el("input", "");
    other.id = "hl-other-" + role;
    other.setAttribute("type", "color");
    other.value = /^#[0-9a-fA-F]{6}$/.test(current) ? current : "#000000";
    var ol = el("label", "fld sub", "Any " + title.toLowerCase());
    ol.setAttribute("for", other.id);
    var use = button("Use this color", "", function () { chose(other.value.toLowerCase(), use, "other-" + role); });
    use.setAttribute("data-act", "other-" + role);
    use.setAttribute("aria-label", "Use this color for " + title.toLowerCase());
    group.appendChild(ol);
    var line = el("div", "row");
    line.appendChild(other);
    line.appendChild(use);
    group.appendChild(line);
    group.appendChild(box);
    host.appendChild(group);
  }
  /* ---------- Looks: whole brand looks to try, drawn from real page parts in each look's own colors and fonts ---------- */

  var HEX6 = /^#[0-9a-fA-F]{6}$/;
  function lookFamily(b, role, id) {
    var opts = b.fontOptions && b.fontOptions[role] ? b.fontOptions[role] : [];
    for (var i = 0; i < opts.length; i++) {
      if (opts[i].id !== id) continue;
      if (opts[i].file && typeof window.FontFace === "function") loadEditFont(role, opts[i]);
      return '"HL Edit ' + opts[i].name + '", ' + FONT_FALLBACK[role];
    }
    return FONT_FALLBACK[role];
  }
  function lookColor(look, token, fallback) {
    var v = look.palette && look.palette[token];
    return typeof v === "string" && HEX6.test(v) ? v : fallback;
  }
  /* The picture is decoration (aria-hidden); the button's name carries the look's name and fonts. */
  function lookPicture(b, look) {
    var fonts = look.fonts || {};
    var pic = el("span", "lookpic");
    pic.setAttribute("aria-hidden", "true");
    /* The hero's soft glow in the look's brand colors sits behind the words, as it does at the top of the site's pages. */
    pic.style.background = "radial-gradient(circle at 100% 0, " + lookColor(look, "glow", "#ffffff") + " 0, " + lookColor(look, "tint", "#ffffff") + " 38%, " + lookColor(look, "silver", "#ffffff") + " 72%)";
    var eye = el("span", "lk-eye", "Welcome");
    eye.style.color = lookColor(look, "green", C.ink);
    eye.style.fontFamily = lookFamily(b, "body", fonts.body);
    var head = el("span", "lk-head", "Plain words, ");
    head.style.color = lookColor(look, "ink", C.ink);
    head.style.fontFamily = lookFamily(b, "display", fonts.display);
    var em = el("em", "", "done");
    em.style.fontFamily = lookFamily(b, "accent", fonts.accent);
    head.appendChild(em);
    var para = el("span", "lk-para", "Clear and calm.");
    para.style.color = lookColor(look, "ink2", C.ink);
    para.style.fontFamily = lookFamily(b, "body", fonts.body);
    var go = el("span", "lk-go", "Get in touch");
    go.style.background = lookColor(look, "ink", C.ink);
    go.style.color = lookColor(look, "silver", "#ffffff");
    go.style.outline = "2px solid " + lookColor(look, "rust", C.ink);
    go.style.fontFamily = lookFamily(b, "body", fonts.body);
    [eye, head, para, go].forEach(function (n) { pic.appendChild(n); });
    return pic;
  }
  function lookCard(b, look, now, ctx, err) {
    var names = look.fontNames || {};
    var fontsLine = (names.display || "") + " and " + (names.body || "");
    var tried = b.look && b.look.id ? b.look.id : "now";
    var pressed = look.id === tried || (now && !(b.looks.offers || []).some(function (o) { return o.id === tried; }));
    var card = button("", "look", function () {
      if (card.getAttribute("aria-disabled") === "true") return;
      if (now) { announce("This is your look now."); return; }
      saveBrand("/look", look.id, err, card, function () {
        /* The tried look is the look now, so it leaves the offers: focus goes to Your look now, which is pressed. */
        sh.lastAct = "look-now";
        styleView(ctx, "look-now");
        showChange("look", "Look: " + look.name, "look-now");
        announce(look.name + " is on every page, not published.");
      });
    });
    card.setAttribute("data-act", now ? "look-now" : "look-" + look.id);
    card.setAttribute("aria-pressed", String(pressed));
    card.appendChild(lookPicture(b, look));
    if (!now) card.appendChild(el("span", "lk-vh", "Try the look "));
    card.appendChild(el("span", "lk-name", look.name));
    card.appendChild(el("span", "lk-fonts", fontsLine));
    if (pressed) {
      var mark = icon("check");
      mark.setAttribute("aria-hidden", "true");
      mark.setAttribute("class", "lk-check");
      card.appendChild(mark);
    }
    return card;
  }
  function looksGroup(host, err, ctx) {
    var b = brandOf();
    var looks = b && b.looks && b.looks.now ? b.looks : null;
    if (!looks) return;
    var group = el("div", "grp");
    group.setAttribute("role", "group");
    group.setAttribute("aria-labelledby", "hl-looks-label");
    var lab = el("p", "cl rl", "Looks");
    lab.id = "hl-looks-label";
    group.appendChild(lab);
    var grid = el("div", "looks");
    grid.appendChild(lookCard(b, looks.now, true, ctx, err));
    (looks.offers || []).forEach(function (look) { grid.appendChild(lookCard(b, look, false, ctx, err)); });
    /* While a look is tried, the line that says so and Take it back come first, where they are seen without scrolling. */
    var status = el("div", "");
    status.setAttribute("role", "status");
    if (b.look && b.look.name) {
      status.appendChild(el("p", "snote", b.look.name + " is on every page, not published."));
      var back = button("", "act", function () {
        if (back.getAttribute("aria-disabled") === "true") return;
        back.setAttribute("aria-disabled", "true");
        api("POST", "/owner/edit/revert", { page: "settings:brand", pointer: "/look" }).then(function (res) {
          if (!res.ok) { back.removeAttribute("aria-disabled"); err.textContent = whyNot(res, "That wasn't taken back"); return null; }
          if (st) st.draft.count = res.count;
          return refresh().then(function () { sh.lastAct = "look-now"; styleView(ctx, "look-now"); showChange("look", "Your look is back as it was", "look-now"); announce("Your look is back as it was."); });
        }).catch(function (e) {
          back.removeAttribute("aria-disabled");
          if (isSignin(e)) { closeSheet({ noFocus: true }); signedOut(); } else err.textContent = lostWords(e);
        });
      });
      back.appendChild(el("span", "", "Take it back"));
      back.appendChild(el("span", "lk-vh", ": " + b.look.name));
      back.setAttribute("data-act", "look-back");
      status.appendChild(back);
    }
    group.appendChild(status);
    group.appendChild(grid);
    addAct(group, PERSON, function () { sendView(ctx, undefined, "A new look: "); }, "", "look-ask");
    host.appendChild(group);
  }
  /* Your style now: each brand color and each font in plain words, with where it shows. No design terms, at most twelve words a line. */
  function yourStyle(host, b) {
    var group = el("div", "grp");
    group.setAttribute("role", "group");
    group.setAttribute("aria-labelledby", "hl-now-label");
    var lab = el("p", "cl rl", "Your style now");
    lab.id = "hl-now-label";
    group.appendChild(lab);
    var list = el("ul", "nowlist");
    var cap = function (t) { return t.charAt(0).toUpperCase() + t.slice(1); };
    [
      "Brand color, " + colorName(b.colors && b.colors.brand) + ": links, small headings and soft backgrounds.",
      "Second color, " + colorName(b.colors && b.colors.accent) + ": focus ring, link underlines and warnings.",
      fontName("display") + " is for headings.",
      fontName("body") + " is for body text.",
      fontName("accent") + " is for quotes and accents."
    ].forEach(function (line) { list.appendChild(el("li", "", cap(line))); });
    group.appendChild(list);
    host.appendChild(group);
  }
  function styleView(ctx, focusKey) {
    var b = brandOf();
    var host = el("div", "");
    var err = el("p", "err");
    err.setAttribute("role", "alert");
    if (!b) host.appendChild(el("p", "snote", "Colors and fonts can't be changed on this page."));
    else if (b.fixed) {
      host.appendChild(el("p", "snote", "Your brand is set by Huston Logic."));
      sendRow(host, ctx);
    }
    else {
      yourStyle(host, b);
      host.appendChild(el("p", "snote", EVERY_LINE));
      if (!isApproved(b, "brand") || !isApproved(b, "accent")) {
        var warn = el("div", "warnbox");
        warn.setAttribute("role", "status");
        warn.appendChild(icon("warn"));
        warn.appendChild(el("p", "", OUTSIDE));
        warn.firstChild.setAttribute("aria-hidden", "true");
        host.appendChild(warn);
      }
      /* A refusal shows up here, under the warning and above the swatches, where it is seen; a long screen scrolls to it. */
      host.appendChild(err);
      looksGroup(host, err, ctx);
      colorGroup(host, "brand", "Brand color", err, ctx);
      colorGroup(host, "accent", "Accent color", err, ctx);
      var fonts = el("div", "grp");
      fonts.setAttribute("role", "group");
      fonts.setAttribute("aria-labelledby", "hl-fonts-label");
      var fl = el("p", "cl rl", "Fonts");
      fl.id = "hl-fonts-label";
      fonts.appendChild(fl);
      [["display", "Headings"], ["body", "Body"], ["accent", "Accent"]].forEach(function (pair) {
        addAct(fonts, pair[1] + ": " + fontName(pair[0]), function () { fontsView(ctx, pair[0], pair[1]); }, "", "font-" + pair[0]);
      });
      host.appendChild(fonts);
      addAct(host, "Logo: " + (b.logo && b.logo.alt ? b.logo.alt : "your business name, as text"), function () { logoView(ctx); }, "", "logo");
    }
    var nodes = err.parentNode ? [host] : [host, err];
    var tail = el("div", "");
    nodes.splice(1, 0, tail);
    /* A shade that is in no list (the nearest readable one) has no swatch to return to: focus goes to its role's color picker instead. */
    var back = focusKey ? host.querySelector('[data-act="' + focusKey + '"]') : null;
    var role = focusKey ? /^sw-(brand|accent)/.exec(focusKey) : null;
    if (!back && role) back = host.querySelector('[data-act="other-' + role[1] + '"]');
    showView({ id: "style", title: "Style", nodes: nodes, focus: back });
    sh.err = err;
  }
  function fontsView(ctx, role, title) {
    var b = brandOf();
    var opts = b && b.fontOptions && b.fontOptions[role] ? b.fontOptions[role] : [];
    var cur = b && b.fonts ? b.fonts[role] : null;
    var id = cur && typeof cur === "object" ? cur.id : cur;
    var err = el("p", "err");
    err.setAttribute("role", "alert");
    var host = el("div", "");
    opts.forEach(function (o) {
      var btn = button(o.name, "act", function () {
        saveBrand("/fonts/" + role, o.id, err, btn, function () { styleView(ctx, "font-" + role); showChange(role === "display" ? "display" : role === "body" ? "body" : "accentFont", title + " font: " + o.name, "font-" + role); announce(title + " font changed, not published."); });
      });
      btn.setAttribute("aria-pressed", String(o.id === id));
      host.appendChild(btn);
    });
    showView({ id: "fonts", title: title + " font", nodes: [host, err] });
  }

  /* ---------- the Logo screen: choose a file, check it here, describe it, use it ---------- */

  var HEIC_BRANDS = ["heic", "heix", "hevc", "hevx", "heim", "heis", "hevm", "hevs", "mif1", "msf1"];
  function fillWords(text, w, h) {
    return String(text).split("{w}").join(String(w)).split("{h}").join(String(h));
  }
  function readHead(file) {
    return new Promise(function (resolve) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result instanceof ArrayBuffer ? new Uint8Array(reader.result) : new Uint8Array(0)); };
      reader.onerror = function () { resolve(new Uint8Array(0)); };
      reader.readAsArrayBuffer(file.slice(0, 512));
    });
  }
  /* What the first bytes say the file is, never its name: "svg", "pdf", "jpeg", "png", "webp", "heic" or "" for anything else. */
  function sniff(bytes, file) {
    var at = function (i, text) { for (var k = 0; k < text.length; k++) if (bytes[i + k] !== text.charCodeAt(k)) return false; return true; };
    if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
    if (bytes.length >= 4 && bytes[0] === 0x89 && at(1, "PNG")) return "png";
    if (at(0, "RIFF") && at(8, "WEBP")) return "webp";
    if (at(4, "ftyp") && HEIC_BRANDS.indexOf(String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11])) >= 0) return "heic";
    if (at(0, "%PDF")) return "pdf";
    var head = "";
    for (var i = 0; i < bytes.length; i++) head += bytes[i] > 8 && bytes[i] < 127 ? String.fromCharCode(bytes[i]) : " ";
    if (/<svg[\s>]/i.test(head) || /^\s*<\?xml/i.test(head)) return "svg";
    if (/\.svg$/i.test(file.name || "") || /svg/i.test(file.type || "")) return "svg";
    return "";
  }
  function pixelSize(file) {
    var done = function (w, h) { return { w: w, h: h }; };
    if (typeof createImageBitmap === "function") {
      return createImageBitmap(file).then(function (bmp) { var out = done(bmp.width, bmp.height); if (bmp.close) bmp.close(); return out; }).catch(function () { return null; });
    }
    return Promise.resolve(null);
  }
  function sizeProblem(rules, w, h) {
    var W = rules.words || {};
    if (w < rules.minWidth || h < rules.minHeight) return fillWords(W.tooSmall, w, h);
    if (h > w) return fillWords(W.tooTall, w, h);
    if (w / h > rules.maxRatio) return fillWords(W.tooWide, w, h);
    return "";
  }
  /* Resolves to the sentence for the first rule the file breaks, or "" when it can be a logo. */
  function logoFileProblem(file, rules) {
    var W = rules.words || {};
    return readHead(file).then(function (bytes) {
      var kind = sniff(bytes, file);
      if (kind === "svg") return W.svg;
      if (kind === "pdf") return W.notPhoto;
      if (kind === "") return W.notImage;
      if (file.size > rules.photoBytes) return "That file is " + megabytes(file.size) + ". The most is " + megabytes(rules.photoBytes) + ".";
      if (kind === "heic") return "";
      return pixelSize(file).then(function (size) { return size ? sizeProblem(rules, size.w, size.h) : ""; });
    });
  }
  function logoView(ctx) {
    var b = brandOf();
    var rules = b && b.logoRules;
    var W = rules && rules.words ? rules.words : {};
    var host = el("div", "");
    host.appendChild(el("p", "snote", EVERY_LINE));
    if (!rules) { host.appendChild(el("p", "snote", "The logo can't be changed on this page.")); showView({ id: "logo", title: "Logo", nodes: [host] }); return; }
    if (b.logo && b.logo.src) {
      var cur = el("img", "logoprev");
      cur.setAttribute("alt", b.logo.alt ? "Your logo: " + b.logo.alt : "Your logo");
      cur.setAttribute("src", previewUrl(String(b.logo.src)));
      host.appendChild(cur);
    } else host.appendChild(el("p", "snote", "Your logo is your business name, as text."));
    var tips = el("ul", "tips");
    (rules.tips || []).forEach(function (t) { tips.appendChild(el("li", "", t)); });
    host.appendChild(tips);
    var note = el("p", "help");
    note.setAttribute("role", "status");
    var fileErr = el("p", "err");
    fileErr.setAttribute("role", "alert");
    var altErr = el("p", "err");
    altErr.setAttribute("role", "alert");
    var saveErr = el("p", "err");
    saveErr.setAttribute("role", "alert");
    var chosen = { id: null };
    var busy = false;
    var prev = el("img", "logoprev");
    prev.setAttribute("alt", "The logo file you chose");
    prev.hidden = true;
    var pick = addAct(host, "Choose a logo file", function () {
      if (busy) return;
      chooseFile("image/png,image/jpeg,image/webp,image/heic,image/heif,.heic,.heif,.svg,image/svg+xml", function (input) {
        var file = input.files[0];
        fileErr.textContent = "";
        chosen.id = null;
        prev.hidden = true;
        note.textContent = "Checking the file";
        busy = true;
        pick.setAttribute("aria-disabled", "true");
        logoFileProblem(file, rules).then(function (problem) {
          if (!sh.open || sh.view !== "logo") { busy = false; return; }
          if (problem) { busy = false; pick.removeAttribute("aria-disabled"); note.textContent = ""; fileErr.textContent = problem; input.value = ""; return; }
          var ctl = {
            error: function (text) { fileErr.textContent = text || ""; },
            busy: function (on) { busy = on; if (on) pick.setAttribute("aria-disabled", "true"); else pick.removeAttribute("aria-disabled"); },
            close: function () { closeSheet({}); },
            done: function (rec) {
              var bad = rec && rec.width && rec.height ? sizeProblem(rules, rec.width, rec.height) : "";
              if (bad) { chosen.id = null; note.textContent = ""; fileErr.textContent = bad; return; }
              prev.hidden = false;
              note.textContent = "Logo file added. Describe it, then choose Use this logo.";
            }
          };
          upload(input, ctl, prev, note, chosen);
        });
      });
    }, "", "choose");
    host.appendChild(note);
    host.appendChild(fileErr);
    host.appendChild(prev);
    var altLabel = el("label", "fld", "Describe your logo");
    altLabel.setAttribute("for", "hl-logo-alt");
    var alt = el("input", "");
    alt.id = "hl-logo-alt";
    alt.setAttribute("type", "text");
    alt.value = b.logo && b.logo.alt ? b.logo.alt : businessName();
    var help = el("p", "help", "Type your business name as the logo shows it. Screen readers read it out.");
    help.id = "hl-logo-help";
    var count = el("p", "help");
    count.id = "hl-logo-count";
    var n = function () { count.textContent = alt.value.length + " of " + rules.altMax; };
    alt.addEventListener("input", function () {
      n();
      if (alt.getAttribute("aria-invalid") === "true") { alt.removeAttribute("aria-invalid"); altErr.textContent = ""; }
    });
    n();
    altErr.id = "hl-logo-alt-err";
    alt.setAttribute("aria-describedby", "hl-logo-help hl-logo-count hl-logo-alt-err");
    host.appendChild(altLabel);
    host.appendChild(alt);
    host.appendChild(help);
    host.appendChild(count);
    host.appendChild(altErr);
    var done = function () { styleView(ctx, "logo"); showChange("logo", "Logo changed", "logo"); announce("Logo changed, not published."); };
    var use = button("Use this logo", "primary", function () {
      if (use.getAttribute("aria-disabled") === "true") return;
      altErr.textContent = "";
      saveErr.textContent = "";
      var text = alt.value.trim();
      var src = chosen.id ? "upload:" + chosen.id : b.logo && /^(upload:|\/images\/uploads\/|data:image\/)/.test(String(b.logo.src)) ? String(b.logo.src) : "";
      if (!src) { saveErr.textContent = busy ? "The file is still being added." : "Choose a logo file first."; return; }
      if (text === "") { altErr.textContent = W.noAlt; alt.setAttribute("aria-invalid", "true"); alt.focus({ preventScroll: true }); return; }
      if (text.length > rules.altMax) { altErr.textContent = W.altTooLong; alt.setAttribute("aria-invalid", "true"); alt.focus({ preventScroll: true }); return; }
      alt.removeAttribute("aria-invalid");
      saveBrand("/logo", { src: src, alt: text }, saveErr, use, done);
    });
    var acts = el("div", "acts");
    acts.appendChild(use);
    host.appendChild(acts);
    if (b.logo) {
      var none = button("Use my business name instead", "", function () {
        if (none.getAttribute("aria-disabled") === "true") return;
        saveBrand("/logo", null, saveErr, none, done);
      });
      host.appendChild(none);
    }
    host.appendChild(saveErr);
    /* A drawing file (SVG) is only ever added by Huston Logic: the tips above point at this row. */
    sendRow(host, ctx);
    showView({ id: "logo", title: "Logo", nodes: [host], focus: pick, form: true });
    sh.err = saveErr;
  }
  /* ---------- Files: the upload inbox, and the same list as a picker for a photo (build 6, PR 2) ---------- */

  /* The Worker's sentence for a description that says nothing (own-rules.ts). */
  var PHOTO_WORDS = "Say what the photo shows in a few words, like 'A baker shaping loaves'.";
  var NO_UPLOADS = "Photo uploads aren't set up on this site yet.";
  var FILE_TYPES = "image/jpeg,image/png,image/webp,image/heic,application/pdf";
  function filesOn() {
    return !!BOOT.uploadsOn && !!st && Array.isArray(st.uploads);
  }
  /* host: the card the file is for; without one it is for the open sheet. many: several at once. */
  function chooseFile(accept, onFile, host, many) {
    if (sh.file) sh.file.remove();
    var input = el("input", "");
    input.setAttribute("type", "file");
    input.setAttribute("accept", accept);
    if (many) input.setAttribute("multiple", "");
    input.setAttribute("tabindex", "-1");
    input.hidden = true;
    (host || sh.body).appendChild(input);
    sh.file = input;
    input.addEventListener("change", function () {
      if (!input.files || !input.files[0] || !(host ? host.isConnected : sh.open)) return;
      onFile(input);
    });
    input.click();
  }
  function thumb(rec, pick) {
    var li = el("li", "");
    var frame = el(pick ? "button" : "div", pick ? "thumb" : "tfig");
    if (pick) frame.setAttribute("type", "button");
    var img = el("img", "");
    img.setAttribute("alt", rec.name);
    img.setAttribute("src", previewUrl("upload:" + rec.id));
    img.setAttribute("loading", "lazy");
    frame.appendChild(img);
    if (rec.onSite) frame.appendChild(el("span", "ontag", "On the site"));
    li.appendChild(frame);
    return { li: li, button: pick ? frame : null };
  }
  /* One upload as the Files screen lists it: its picture (or a file mark), its name, its description and where it is used. */
  function fileRow(rec) {
    var li = el("li", "frow");
    var mark;
    if (rec.kind === "pdf") {
      mark = el("span", "fmark", "PDF");
      mark.setAttribute("aria-hidden", "true");
    } else {
      mark = el("span", "fthumb");
      var img = el("img", "");
      img.setAttribute("alt", "");
      img.setAttribute("src", previewUrl("upload:" + rec.id));
      img.setAttribute("loading", "lazy");
      mark.appendChild(img);
    }
    li.appendChild(mark);
    var text = el("div", "ftext");
    text.appendChild(el("p", "fname", rec.name));
    if (rec.description) text.appendChild(el("p", "fdesc", rec.description));
    var pages = Array.isArray(rec.usedOn) ? rec.usedOn : [];
    text.appendChild(el("p", "fused", pages.length > 0 ? "Used on " + pages.join(", ") : "Not used yet"));
    li.appendChild(text);
    return li;
  }
  function fillFiles(host, pickSlot, onPick) {
    clear(host);
    var all = filesOn() ? st.uploads : [];
    var photos = all.filter(function (u) { return u.kind !== "pdf"; });
    if (pickSlot ? photos.length === 0 : all.length === 0) {
      host.appendChild(el("p", "quiet", pickSlot ? "You have no photos yet. Add one from the Files tile, or choose a photo." : "Nothing here yet. Add a photo or file."));
      return null;
    }
    if (!pickSlot) {
      var rows = el("ul", "frows");
      rows.setAttribute("aria-label", "Your files");
      all.forEach(function (rec) { rows.appendChild(fileRow(rec)); });
      host.appendChild(rows);
      return null;
    }
    var first = null;
    if (photos.length > 0) {
      var lab = el("p", "cl", "Photos");
      lab.id = "hl-files-photos";
      host.appendChild(lab);
      var ul = el("ul", "thumbs");
      ul.setAttribute("aria-labelledby", lab.id);
      photos.forEach(function (rec) {
        var t = thumb(rec, !!pickSlot);
        if (t.button) {
          t.button.addEventListener("click", function () { onPick(rec); });
          if (!first) first = t.button;
        }
        ul.appendChild(t.li);
      });
      host.appendChild(ul);
    }
    return first;
  }
  function filesView(ctx, pickSlot) {
    var host = el("div", "");
    var title = pickSlot ? "Pick from your files" : "Files";
    if (!filesOn()) {
      host.appendChild(el("p", "snote", NO_UPLOADS));
      var off = screenNodes(host);
      showView({ id: "files", title: title, nodes: off });
      sh.err = off[1];
      return;
    }
    var note = el("p", "help");
    note.setAttribute("role", "status");
    var err = el("p", "err");
    err.setAttribute("role", "alert");
    var listHost = el("div", "");
    var busy = false;
    var onPick = function (rec) {
      var current = shown(pickSlot);
      if (String(current.alt || "").trim() === "") { pickDescribe(pickSlot, rec); return; }
      savePhoto(pickSlot, { src: "upload:" + rec.id, alt: current.alt, focus: current.focus || "center" }, err, function (on) { busy = on; });
    };
    var addBtn = null;
    if (!pickSlot) {
      host.appendChild(el("p", "help", EXTRA.filesLine));
      addBtn = addAct(host, "Add a photo or file", function () {
        if (busy) return;
        chooseFile(FILE_TYPES, function (input) {
          var chosen = { id: null };
          var ctl = {
            error: function (text) { err.textContent = text || ""; },
            busy: function (on) { busy = on; if (on) addBtn.setAttribute("aria-disabled", "true"); else addBtn.removeAttribute("aria-disabled"); },
            close: function () { closeSheet({}); },
            done: function (rec) {
              note.textContent = (rec.kind === "pdf" ? "File added: " : "Photo added: ") + rec.name;
              fillFiles(listHost, null, null);
            }
          };
          upload(input, ctl, document.createElement("img"), note, chosen);
        });
      }, "", "add");
    }
    host.appendChild(note);
    host.appendChild(listHost);
    var first = fillFiles(listHost, pickSlot || null, onPick);
    /* Where each upload is used can have changed since the state was read (a photo just placed): read it again, and redraw the list in place. */
    if (!pickSlot) {
      api("GET", stateUrl(pagePath)).then(function (res) {
        if (!res || !res.ok || !Array.isArray(res.uploads) || !sh.open || sh.view !== "files" || !listHost.isConnected) return;
        st.uploads = res.uploads;
        fillFiles(listHost, null, null);
      }).catch(function () { /* the list stays as it was */ });
    }
    showView({ id: pickSlot ? "pick" : "files", title: title, sub: pickSlot ? quoted(pickSlot) : "", nodes: [host, err], focus: pickSlot ? first : addBtn });
    sh.err = err;
  }
  /* A picked photo whose place has no description yet: the same required step a new photo gets. */
  function pickDescribe(slot, rec, focus) {
    var prev = el("img", "prev");
    prev.setAttribute("alt", "");
    prev.setAttribute("src", previewUrl("upload:" + rec.id));
    var current = shown(slot);
    var block = altBlock(slot, "");
    var err = el("p", "err");
    err.setAttribute("role", "alert");
    var save = button("Save", "primary", function () {
      var text = needAlt(block.alt, err);
      if (!text) return;
      savePhoto(slot, { src: "upload:" + rec.id, alt: text, focus: focus || current.focus || "center" }, err, busyOf(save));
    });
    var acts = el("div", "acts");
    acts.appendChild(save);
    showView({ id: "pickalt", title: "Describe the photo", sub: quoted(slot), nodes: [prev].concat(block.nodes, [err, acts]), focus: block.alt });
  }

  /* ---------- Send to a person: one screen, one button; it reaches Huston Logic and never changes the site (build 13) ---------- */

  var SEND_HELP = "Goes to Grant at Huston Logic. He replies by email within two business days.";
  var SEND_MAX = 1000;
  function sendRequest(text, what, at) {
    return api("POST", "/owner/edit/request", { words: text, page: pagePath, what: what, at: at });
  }
  /* The one request screen, from every way in: a box with the words (the ask, or the part that was left) and one button. Once sent,
     the box and the button give way to what the answer says. send(words, what) replaces the sheet's own request route for an ask. */
  function sendView(ctx, whatOverride, prefill, send) {
    var what = whatOverride || whatOf(ctx);
    var at = atOf(ctx);
    var box = el("textarea", "");
    box.id = "hl-send-text";
    box.setAttribute("maxlength", String(SEND_MAX));
    box.setAttribute("rows", "4");
    box.setAttribute("aria-describedby", "hl-send-help hl-send-count");
    /* Never cut: what is longer than one request holds is all here, with its count, for the owner to shorten. */
    if (prefill) box.value = prefill;
    var label = el("label", "fld", "What do you need? Say it in your own words.");
    label.setAttribute("for", box.id);
    var help = el("p", "help", SEND_HELP);
    help.id = "hl-send-help";
    var count = el("p", "help");
    count.id = "hl-send-count";
    var status = el("p", "snote");
    status.setAttribute("role", "status");
    var err = el("p", "err");
    err.setAttribute("role", "alert");
    var level = 0;
    var boxWhy = errLine();
    function counted() {
      count.textContent = box.value.length >= SEND_MAX * 0.8 ? box.value.length + " of " + SEND_MAX : "";
    }
    counted();
    box.addEventListener("input", function () {
      boxErr(box, boxWhy, "");
      var n = box.value.length;
      counted();
      var now = n >= SEND_MAX ? 2 : n >= SEND_MAX * 0.8 ? 1 : 0;
      if (now > level) announce(now === 2 ? "That's the most you can send." : n + " of " + SEND_MAX + " characters.");
      level = now;
    });
    var busy = false;
    var acts = el("div", "acts");
    /* The answer is said once, by the status line, and the keyboard goes to it. */
    function sent(message) {
      [label, box, boxWhy, help, count, acts].forEach(function (n) { n.hidden = true; });
      status.textContent = message || "Sent to Huston Logic.";
      status.setAttribute("tabindex", "-1");
      status.focus({ preventScroll: true });
    }
    var go = personButton("primary", function () {
      if (busy) return;
      var text = box.value.trim();
      err.textContent = "";
      if (text.length < 1 || text.length > SEND_MAX) { boxErr(box, boxWhy, "Type what you need, in up to " + SEND_MAX + " characters."); return; }
      busy = true;
      go.setAttribute("aria-disabled", "true");
      status.textContent = "Sending";
      var done = function () { busy = false; go.removeAttribute("aria-disabled"); };
      (send ? send(text, what) : sendRequest(text, what, at)).then(function (res) {
        done();
        if (res && res.ok) { sent(res.message); return; }
        status.textContent = "";
        err.textContent = whyNot(res, "That wasn't sent");
      }).catch(function (e) {
        done();
        status.textContent = "";
        if (isSignin(e)) { closeSheet({ noFocus: true }); signedOut(); } else err.textContent = lostWords(e);
      });
    });
    acts.appendChild(go);
    showView({ id: "send", title: PERSON, sub: what, nodes: [label, box, boxWhy, acts, help, count, status, err], focus: box });
    if (prefill) box.setSelectionRange(box.value.length, box.value.length);
  }

  /* ---------- the same words elsewhere (build 10, E1; since build 12 an offer after the save, never a question before it) ---------- */

  var SAME_MAX = 40;
  var SAME_ERR = "Those words weren't changed everywhere";
  /* waiting: an offer not shown yet goes too. A tap takes away only one that shows. */
  function dropAlso(waiting) {
    if (waiting) ui.alsoWaits = null;
    if (!ui.also) return;
    var held = ui.also.contains(ui.root.activeElement);
    ui.also.remove();
    ui.also = null;
    fitBody();
    if (held) toBar();
  }
  /* Behind an open sheet or card nobody could press it, so like the saved line it waits until that is closed. */
  function showAlso() {
    if (!ui.alsoWaits) return;
    window.setTimeout(function () {
      if (!ui.alsoWaits || session || sh.open || dead) return;
      dropAlso();
      ui.also = ui.alsoWaits;
      ui.alsoWaits = null;
      ui.over.appendChild(ui.also);
      fitBody();
      announce(ui.also.firstChild.textContent);
    }, 0);
  }
  /* Nothing to offer after a save of words: a layer may have a line of its own to show there. */
  function offerNone(target) { void target; }
  /* The offer is about to show: a layer may add to it. */
  function offerWith(target, box) { void target; void box; }
  /* The words (or a button's look) that were just replaced: where else they still stand exactly, offered in one quiet line above the bar. It goes at the next tap. */
  function offerSame(target, old, next) {
    dropAlso(true);
    var oldText = typeof old === "string" ? old.trim() : "";
    if (oldText === "" || typeof next !== "string" || next.trim() === "" || oldText === next.trim()) { offerNone(target); return; }
    api("POST", "/owner/edit/same", { value: oldText, page: target.page, pointer: target.pointer }).then(function (res) {
      if (!res || !res.ok || !Array.isArray(res.places) || res.places.length === 0 || res.total > SAME_MAX || dead) { offerNone(target); return; }
      var places = res.places;
      var one = places.length === 1;
      var box = el("div", "ol");
      var p = el("p", "", "Also in " + (one ? "1 other place. Change that too?" : places.length + " other places. Change those too?"));
      p.id = "hl-also-q";
      var go = button(one ? "Change it too" : "Change them too", "", function () {
        if (go.getAttribute("aria-disabled") === "true") return;
        go.setAttribute("aria-disabled", "true");
        changeOthers(places, oldText, next).then(function (message) {
          dropAlso();
          if (message) say(message);
          else say(one ? "Changed in the other place too." : "Changed in the other " + places.length + " places too.", true);
        }).catch(function (err) { dropAlso(); failed(err); });
      });
      go.setAttribute("data-act", "also");
      go.setAttribute("aria-describedby", p.id);
      box.appendChild(p);
      box.appendChild(go);
      offerWith(target, box);
      ui.alsoWaits = box;
      showAlso();
    }).catch(function () { /* the save itself is done; the offer is only a help */ });
  }
  /* All or none, as one step the editor can undo. Answers the reason when it was refused. */
  function changeOthers(places, old, next) {
    var body = { targets: places.map(function (x) { return { page: x.page, pointer: x.pointer }; }), value: next, was: old };
    return api("POST", "/owner/edit/draft", body).then(function (res) {
      if (!res.ok) return whyNot(res, SAME_ERR);
      st.draft.count = res.count;
      return refresh().then(function () { return ""; });
    });
  }
  /* Every save of words goes through here, so the offer follows wherever they are typed. */
  /* more: what goes along with the words (the section a link in them goes to). */
  function commitText(slot, typed, more) {
    /* The words are shown as they are kept: tidied, unless they are what the site has now (the draft route does the same). */
    var posted = typed === slot.field.value ? typed : HLPristine.tidyWords(typed, marksOf(slot.field).indexOf("newline") >= 0);
    var current = edits[slot.full] ? edits[slot.full].value : pubs[slot.full] ? pubs[slot.full].value : slot.field.value;
    return commitTextOne(slot, posted, session && session.tick ? { consent: session.tick.checked } : more || null).then(function (r) {
      /* Words in an item or section the owner added start as a copy, so the copy's own words are never asked about. The offer waits a moment: the words are still open now. */
      if (r.ok && slot.field.kind === "text" && !/\/@[A-Za-z0-9]+\//.test(String(slot.full))) window.setTimeout(function () { offerSame({ page: slot.target, pointer: slot.ptr }, current, r.value === undefined ? posted : r.value); }, 0);
      return r;
    });
  }

  /* ---------- words: the card on a touch screen, in place with a mouse and keyboard ---------- */

  /* ctx is what the tap was about: the ask box is aimed at it, and More under the words opens on it. */
  function changeWords(slot, ctx) {
    var card = useCard();
    /* The edit starts before a waiting reload may run, so the tap is not lost. */
    closeSheet({ noFocus: true, quiet: true });
    if (openValue(slot)) { /* a price or a day has its own card, with a mouse too */ }
    else if (card) openCard(slot);
    else startEdit(slot);
    if (session) { session.ctx = ctx || ctxFor(slot.node); lineAim(session.ctx); }
    afterClose();
  }
  /* More under the words: the words are saved first, as Done saves them. Words that cannot be saved stay where they are, with the reason. */
  function leaveWords(which) {
    if (!session) return;
    var ctx = session.ctx;
    var next = function () { if (ctx) openSheet(ctx, which); };
    if (session.card) cardDone(next);
    else finishEdit(true, next);
  }

  /* ---------- suggestions: the AI proposes, the owner picks, nothing is saved until then ---------- */

  function stripArrow(slot, text) {
    var s = String(text).trim();
    if (!slot.arrow) return s;
    var a = slot.arrow;
    if (s.slice(-a.length) === a) s = s.slice(0, s.length - a.length).trimEnd();
    return s;
  }
  function suggestView(ctx, style, styleName) {
    var slot = ctx.slot;
    var status = el("p", "snote", "Asking the AI\u2026");
    status.setAttribute("role", "status");
    var list = el("div", "");
    var err = el("p", "err");
    err.setAttribute("role", "alert");
    var spec = { id: "suggest", title: styleName, sub: ctx.heading + (ctx.sectionName ? ", in " + ctx.sectionName : ""), nodes: [status, list, err], focus: null };
    showView(spec);
    sh.err = err;
    if (!ASKHOOK) return;
    var mineView = sh.view;
    ASKHOOK.suggest(slot, style).then(function (res) {
      if (!sh.open || sh.view !== mineView || sh.ctx !== ctx) return;
      status.textContent = whyNot(res, "That wasn't done");
      if (!res || res.outcome !== "options" || !Array.isArray(res.options)) return;
      var opts = [];
      var now = String(visible(slot, shown(slot))).trim();
      res.options.forEach(function (o) {
        if (typeof o !== "string") return;
        var words2 = stripArrow(slot, o);
        if (words2 === "" || words2 === now || HLMarks.visibleLength(words2, marksOf(slot.field)) > room(slot) || opts.indexOf(words2) >= 0) return;
        opts.push(words2);
      });
      if (opts.length === 0) { status.textContent = "Those suggestions didn't fit here. Try another."; return; }
      status.textContent = "Pick one";
      clear(list);
      opts.forEach(function (words2) {
        var b = button(words2, "opt2", function () {
          b.setAttribute("aria-disabled", "true");
          err.textContent = "";
          commitText(slot, postedFor(slot, words2)).then(function (r) {
            if (!r.ok) { err.textContent = r.message; b.removeAttribute("aria-disabled"); return; }
            closeSheet({ noFocus: true });
            paintSame(slot);
            update();
            slot.node.focus({ preventScroll: true });
            if (!r.changed) { announce("Nothing changed."); return; }
            pop(slot.node);
            announce(CHANGED);
          }).catch(function (e2) {
            b.removeAttribute("aria-disabled");
            if (isSignin(e2)) { closeSheet({ noFocus: true }); signedOut(); } else err.textContent = lostWords(e2);
          });
        });
        list.appendChild(b);
      });
      list.appendChild(button("Keep mine", "opt2", function () { backToMain(); }));
      var first = list.querySelector("button");
      if (first) first.focus({ preventScroll: true });
    }).catch(function (e3) {
      if (!sh.open || sh.view !== mineView) return;
      if (isSignin(e3)) { closeSheet({ noFocus: true }); signedOut(); } else status.textContent = lostWords(e3);
    });
  }

  /* ---------- dialogs (review, discard and the like: centered, asked from the bar) ---------- */

  function dialog(title, body, buttons) {
    var d = el("dialog", "m");
    var back = ui.root.activeElement || document.activeElement;
    var h = el("h2", "", title);
    h.id = "hl-dlg-title";
    d.setAttribute("aria-labelledby", "hl-dlg-title");
    d.appendChild(h);
    body.forEach(function (n) { d.appendChild(n); });
    var err = el("p", "err");
    err.id = "hl-dlg-err";
    err.setAttribute("role", "alert");
    d.appendChild(err);
    var acts = el("div", "acts");
    d.appendChild(acts);
    var ctl = {
      dlg: d,
      buttons: [],
      invalid: null,
      /* The message goes in the alert; a field it is about (field) is marked invalid and described by it until the message clears. */
      error: function (text, field) {
        err.textContent = text || "";
        if (ctl.invalid) {
          ctl.invalid.removeAttribute("aria-invalid");
          ctl.invalid.setAttribute("aria-describedby", ctl.invalid.getAttribute("data-base") || "");
          ctl.invalid = null;
        }
        if (text && field) {
          field.setAttribute("aria-invalid", "true");
          field.setAttribute("aria-describedby", (field.getAttribute("data-base") || "") + " hl-dlg-err");
          ctl.invalid = field;
        }
      },
      busy: function (on) { ctl.buttons.forEach(function (b) { b.disabled = on; }); },
      close: function () { d.close(); }
    };
    buttons.forEach(function (spec) {
      var b = button(spec.label, spec.cls, function () { spec.run(ctl); });
      ctl.buttons.push(b);
      acts.appendChild(b);
    });
    d.addEventListener("close", function () {
      d.remove();
      openDialogs -= 1;
      var usable = back && back.isConnected && back.focus && !back.disabled && back.getClientRects().length > 0;
      var target = ctl.focusAfter ? ctl.focusAfter() : null;
      if (target || usable) (target || back).focus(); else toBar();
      if (ctl.then) ctl.then();
      afterClose();
    });
    ui.root.appendChild(d);
    openDialogs += 1;
    d.showModal();
    buttons.forEach(function (spec, i) { if (spec.first) ctl.buttons[i].focus(); });
    return ctl;
  }

  var BRAND_LABELS = { "/colors/brand": "Brand color", "/colors/accent": "Accent color", "/logo": "Logo", "/fonts/display": "Heading font", "/fonts/body": "Body font", "/fonts/accent": "Accent font" };
  /* D4: the changes that show on every page (the business details, the menu names and the brand), in one line above the change list. */
  function everyPageLine() {
    var all = [];
    var add = function (e) { if (e) all.push(e); };
    ((st && st.draft && st.draft.edits) || []).forEach(add);
    Object.keys(edits).forEach(function (k) { add(edits[k]); });
    Object.keys(brandEdits).forEach(function (k) { add(brandEdits[k]); });
    var labels = [];
    all.forEach(function (e) {
      var every = e.page === "settings:business" || e.page === "settings:brand" || /\/menu\/label$/.test(String(e.pointer));
      if (!every) return;
      var inLook = e.page === "settings:brand" && /^\/(colors|fonts)\//.test(String(e.pointer)) && st && st.brand && st.brand.look;
      var name = inLook ? "New look" : e.label || BRAND_LABELS[e.pointer] || (/\/menu\/label$/.test(String(e.pointer)) ? "Name in the menu" : "");
      if (name && labels.indexOf(name) < 0) labels.push(name);
    });
    return labels.length ? "Shows on every page: " + labels.join(", ") + "." : "";
  }
  /* ---------- the change list and Undo and Redo (build 9, F1 and F2) ---------- */

  /* One builder for the sheet's list and the Review dialog's: a list of rows. With opts.links a row on a page is a link to it; with opts.back each row has Take back. */
  function renderChangeList(rows, opts) {
    var list = el("ul", "crows");
    list.setAttribute("aria-label", opts.label || "The changes");
    rows.forEach(function (row) {
      var li = el("li", "crow");
      var main = el("div", "ctext");
      if (opts.links && row.href && drawnHere(row.href)) {
        /* No link: its address is not this page's, and on the sample it can be a page of another site. */
        var lead = button(row.text, "linkbtn", function () { showRow(row); });
        lead.setAttribute("aria-label", row.text + ", on " + row.where);
        main.appendChild(lead);
      } else if (opts.links && row.href) {
        var a = el("a", "", row.text);
        a.setAttribute("href", pageHref(row.href));
        a.setAttribute("aria-label", row.text + ", on " + row.where);
        a.addEventListener("click", function (e) { e.preventDefault(); showRow(row); });
        main.appendChild(a);
      } else main.appendChild(el("span", "cmain", row.text));
      if (row.note) main.appendChild(el("span", "cnote", row.note));
      (row.parts || []).forEach(function (part) { main.appendChild(el("span", "cpart", part)); });
      main.appendChild(el("span", "cwhere", row.where));
      li.appendChild(main);
      if (opts.back && row.back) {
        var b = button("Take back", "", function () { opts.back(row, b); });
        b.setAttribute("aria-label", "Take back: " + row.text);
        li.appendChild(b);
      }
      list.appendChild(li);
    });
    return list;
  }
  function changeRows() {
    return st && st.draft && Array.isArray(st.draft.changes) ? st.draft.changes : [];
  }
  function foundNode(target) {
    if (!target) return null;
    if (target.indexOf("section:") === 0) {
      var key = target.slice(8);
      var wrap = wrapOf(key);
      /* A part that is taken out or hidden has a bar where it was. */
      return isShowable(wrap) || !lay.bars[key] ? wrap : lay.bars[key].host;
    }
    var drawn = slots.filter(function (s) { return s.full === target && s.node.isConnected; }).map(function (s) { return s.node; });
    var doc = /^(item:[a-z]+\/[a-z0-9-]+|settings:[a-z-]+)(\/.+)?$/.exec(target);
    if (doc) {
      /* Things that are no words (the hours, a list of days off) and whole items carry only the document's mark. */
      var marks1 = doc[2] === "/specialHours" ? ["/specialHours", "/hours"] : [doc[2] || ""];
      marks1.forEach(function (ptr) {
        document.querySelectorAll('[data-hl-doc="' + doc[1] + '"]').forEach(function (n) {
          if (ptr === "") drawn.push(n);
          else if (n.getAttribute("data-hl-f") === ptr) drawn.push(n);
          else n.querySelectorAll('[data-hl-f="' + ptr + '"]').forEach(function (f) { drawn.push(f); });
        });
      });
      if (doc[1].indexOf("item:") === 0) document.querySelectorAll('[data-hl-doc="' + doc[1] + '"],[data-hl-newdoc="' + doc[1].slice(5) + '"]').forEach(function (n) { drawn.push(n); });
    }
    /* What is in the page itself goes before the same thing in the footer. */
    var shows = drawn.filter(isShowable);
    return shows.filter(function (n) { return !!pageEl && pageEl.contains(n); })[0] || shows[0] || (doc ? null : drawn[0]) || null;
  }
  /* Where a change shows when the thing itself is not marked here: its part of the page, or a place of the site's frame. */
  function nearNode(row) {
    var near = String(row.near || "");
    if (near === "footer") return firstShowable("footer");
    if (near === "logo") return firstShowable("[data-hl-logo]");
    if (near === "catalog") return firstShowable('[data-hl-doc^="item:catalog/"]');
    if (row.href !== pagePath) return null;
    if (near === "menu") {
      /* A phone's menu is folded away, so there the header stands for it. */
      var links = Array.prototype.filter.call(document.querySelectorAll('header a[href="' + pagePath + '"]:not([data-hl-logo]),footer nav a[href="' + pagePath + '"]'), function (a) {
        var r = a.getBoundingClientRect();
        return isShowable(a) && r.right > 0 && r.left < window.innerWidth && (!a.checkVisibility || a.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
      });
      return links[0] || firstShowable("header");
    }
    if (near === "page") return pageEl ? firstShowable("[data-hl-b]", pageEl) : null;
    return near.indexOf("section:") === 0 ? foundNode(near) : null;
  }
  function clearFound() {
    if (ui.foundTimer) window.clearTimeout(ui.foundTimer);
    ui.foundTimer = 0;
    if (ui.found) ui.found.removeAttribute("data-hl-found");
    ui.found = null;
  }
  /* The announcement on a page built without one, words in a field that was empty: there is nothing to outline yet. */
  var SHOWS_LATER = "That shows on the page once you publish.";
  /* Where the page stops being seen with no sheet open: at the editor's bar, or the line above it. */
  function pageEnd() {
    return window.innerHeight - Math.max(ui.bar.offsetHeight, parseFloat(document.documentElement.style.scrollPaddingBottom) || 0);
  }
  /* Whether the owner sees a thing now: all of it, or for one taller than the room, half the room or more. At the very top of the page nothing is under the site's bar yet. */
  function inSight(n) {
    var end = pageEnd();
    var r = n.getBoundingClientRect();
    if (r.bottom <= 0 || r.top >= end) return false;
    var dy = scrollFor(n, end);
    if (Math.abs(dy) <= 1 || (dy < 0 && window.scrollY === 0)) return true;
    var top = topCover(n);
    return r.height > end - top - 16 && Math.min(r.bottom, end) - Math.max(r.top, top) >= (end - top) / 2;
  }
  /* Scrolls a thing into sight, between the site's own top bar and the editor's line. After a sheet has closed it is called through afterPop, or the browser would undo it. */
  function bringTo(n) {
    glide(scrollFor(n, pageEnd(), true));
  }
  /* The changed thing is scrolled into view and outlined until the next tap or key, or eight seconds. */
  function showFound(target) {
    var n = target && target.nodeType === 1 ? target : foundNode(target);
    if (!n) return false;
    clearFound();
    n.setAttribute("data-hl-found", "");
    ui.found = n;
    bringTo(n);
    ui.foundTimer = window.setTimeout(clearFound, 8000);
    var off = function () {
      document.removeEventListener("pointerdown", off, true);
      document.removeEventListener("keydown", off, true);
      clearFound();
    };
    document.addEventListener("pointerdown", off, true);
    document.addEventListener("keydown", off, true);
    return true;
  }
  /* In the demo a new page is drawn in place, so its address leads nowhere. */
  function drawnHere(path) {
    return !!lay.inPlace && ((st && st.newPages) || []).some(function (p) { return p.path === path; });
  }
  /* A sheet that closes steps back over its own history entry, and the browser then puts the page's scroll back where it was when the sheet opened. What scrolls after a sheet has closed runs here: once that is over, or at once when no step is under way. */
  function afterPop(run) {
    if (sh.ignorePop === 0) { run(); return; }
    var done = false;
    var go = function () {
      if (done) return;
      done = true;
      window.removeEventListener("popstate", go);
      window.setTimeout(run, 50);
    };
    window.addEventListener("popstate", go);
    window.setTimeout(go, 600);
  }
  function showHere(here) {
    var shown = !!here && showFound(here);
    var node = shown ? ui.found : null;
    if (!node) say(SHOWS_LATER, true);
    if (node) {
      if (!node.matches("a[href],button,input,select,textarea,summary,[tabindex]")) node.setAttribute("tabindex", "-1");
      node.focus({ preventScroll: true });
    } else toBar();
  }
  /* A row opens its page with Edit mode on; on this page the sheet closes and the thing is outlined. */
  function rowNode(row) {
    var here = (row.href === pagePath || /^(item|settings):/.test(String(row.target || "")) ? foundNode(row.target) : null) || nearNode(row);
    return here && isShowable(here) ? here : null;
  }
  function showRow(row) {
    var here = rowNode(row);
    if (!here && lay.home && row.href === lay.home.path) {
      closeSheet({ noFocus: true });
      leaveNewPage();
      showRow(row);
      return;
    }
    if (here || row.href === pagePath) {
      closeSheet({ noFocus: true });
      afterPop(function () { showHere(rowNode(row)); });
      return;
    }
    /* In the demo a new page is drawn here, not loaded. */
    if (drawnHere(row.href)) {
      Promise.resolve(gotoNewPage(row.href)).then(function () { if (pagePath === row.href) showRow(row); });
      return;
    }
    try { sessionStorage.setItem("hl-edit-show", JSON.stringify({ path: row.href, target: row.target, near: row.near })); } catch (e) { /* no storage */ }
    leaveTo(pageHref(row.href));
  }
  function takeBackRow(row, btn) {
    if (btn.getAttribute("aria-disabled") === "true") return;
    btn.setAttribute("aria-disabled", "true");
    dropAlso(true);
    var gone = row.back.route === "page/drop" && row.back.body.path === pagePath;
    api("POST", "/owner/edit/" + row.back.route, row.back.body).then(function (res) {
      if (!res.ok) { btn.removeAttribute("aria-disabled"); sheetSay(whyNot(res, "That wasn't taken back")); return null; }
      if (tour && tour.targets.some(function (t) { return tourFind(t) !== "" && tourFind(t) === row.target; })) tourOver();
      if (gone) { try { sessionStorage.setItem("hl-edit-note", "Took back: " + row.text + "."); } catch (e) { /* no storage */ } if (lay.inPlace) location.reload(); else location.assign("/"); return null; }
      var items = btn.closest ? btn.closest("ul") : null;
      var buttons = items ? Array.prototype.slice.call(items.querySelectorAll("li button")) : [];
      var at = buttons.indexOf(btn);
      return refresh().then(function () {
        if (sh.open && sh.view === "changes") {
          changesView();
          /* Focus goes to the row that took its place: the next Take back, else the one before, else the list's heading. */
          var left = Array.prototype.slice.call(sh.body.querySelectorAll("li button"));
          var next = left.length === 0 ? null : left[Math.min(Math.max(at, 0), left.length - 1)];
          (next || sh.body.querySelector("a,button") || sh.back).focus({ preventScroll: true });
        }
        announce("Took back: " + row.text + ".");
        sheetSay("");
      });
    }).catch(function (err) { btn.removeAttribute("aria-disabled"); if (isSignin(err)) { closeSheet({}); signedOut(); } else sheetSay(lostWords(err)); });
  }
  function changesView() {
    var rows = changeRows();
    var host = el("div", "");
    if (rows.length === 0) host.appendChild(el("p", "snote", "No changes yet."));
    else {
      host.appendChild(el("p", "help", "Newest first. Tap a change to see it on its page."));
      host.appendChild(renderChangeList(rows, { label: "Your changes", links: true, back: takeBackRow }));
    }
    var err = el("p", "err");
    err.setAttribute("role", "alert");
    showView({ id: "changes", title: "Your changes", sub: rows.length === 0 ? "" : plural(rows.length, "change"), nodes: [host, err, ui.acts], focus: host.querySelector("a,button") || sh.back });
    sh.err = err;
  }
  /* The bar's count: the state is read again first, so the list is never older than the last change. */
  function openChanges() {
    if (!st || session || dead) return;
    say("");
    refresh().then(function () {
      if (sh.open && !chatOpen()) return;
      showChanges();
    }).catch(function (err) { failed(err); });
  }
  function showChanges() {
    openSheet({ node: ui.changesBtn, mark: null, kind: "page", slot: null, heading: "Your changes", note: "", sectionKey: null, sectionName: "", href: "", bare: true, list: true });
    changesView();
  }
  /* After Undo or Redo the pressed button may be disabled or gone: focus goes to the other history button, else the count button, else the bar's first. */
  function afterStep(pressed) {
    var usable = function (b) { return b && b.isConnected && !b.hidden && !b.disabled; };
    var other = pressed === ui.hundo ? ui.hredo : ui.hundo;
    /* A button switched off while the step was on its way has let go of the focus. */
    if (usable(pressed)) { if (ui.keyed && focusLost()) pressed.focus({ preventScroll: true }); return; }
    /* The keyboard has gone on to something else meanwhile: it stays there. */
    if (ui.keyed && !focusLost() && ui.root.activeElement !== pressed) return;
    var to = usable(other) ? other : usable(ui.changesBtn) ? ui.changesBtn : null;
    if (to) to.focus({ preventScroll: true }); else toBar();
  }
  /* Undo or Redo the newest step of the unpublished changes. The step the button showed goes with the request, so another window's newer step is never taken by mistake. */
  function stepHistory(action) {
    if (session || lay.busy || ui.stepping) return Promise.resolve({ ok: false, message: "One moment, then try again." });
    ui.stepping = true;
    dropAlso(true);
    var result = { ok: false, message: "" };
    say("");
    if (showBefore) toggleBefore();
    var pressed = action === "undo" ? ui.hundo : ui.hredo;
    var hist = st && st.history ? st.history : {};
    var expect = action === "undo" ? hist.undoAt : hist.redoAt;
    var asks = !!tour && !tour.own && action === "undo" && !!tour.at && tour.at === hist.undoAt;
    var here = ((st && st.newPages) || []).some(function (p) { return p.path === pagePath; });
    return api("POST", "/owner/edit/history", expect ? { action: action, expect: expect } : { action: action }).then(function (res) {
      if (!res.ok) { result.message = whyNot(res, "That wasn't changed"); say(result.message); return refresh().then(function () { afterStep(pressed); }); }
      var text = HLSteps.stepSentence(action === "undo" ? "Undid" : "Redid", res.label);
      if (asks) tourOver();
      return refresh().then(function () {
        var still = ((st && st.newPages) || []).some(function (p) { return p.path === pagePath; });
        if (here && !still) {
          try { sessionStorage.setItem("hl-edit-note", text); } catch (e) { /* no storage */ }
          result.leaves = true;
          result.text = text;
          loadAgain(lay.inPlace ? null : function () { location.assign("/"); });
          return;
        }
        /* One live region speaks: the bar's status line. */
        result.ok = true;
        result.text = text;
        say(text, true);
        afterStep(pressed);
      });
    }).catch(function (err) { if (!isSignin(err)) result.message = lostWords(err); failed(err); }).then(function () { ui.stepping = false; tourPaint(); return result; });
  }
  /* A press on Undo or Redo is never lost: while a change is being saved, or another step is being taken, it waits its turn. at: the step it is about, when it is about one. */
  function stepInTurn(action, at) {
    return inTurn(function () {
      var hist = st && st.history ? st.history : {};
      var now = action === "undo" ? hist.undoAt : hist.redoAt;
      var why = !(action === "undo" ? hist.undo : hist.redo) ? "There is nothing to " + action + "." : at && now !== at ? "Something else changed meanwhile, so that wasn't undone. Your changes has Take back beside each one." : "";
      if (!why) return stepHistory(action);
      say(why);
      return { ok: false, message: why };
    });
  }
  /* The same for every other press: it runs once what is being saved is saved and drawn, in the order the presses came. */
  function inTurn(run) {
    var turn = function () {
      return new Promise(function (resolve) {
        var tries = 0;
        var look = function () {
          tries += 1;
          if (tries < 200 && (lay.busy || ui.stepping)) { window.setTimeout(look, 60); return; }
          resolve();
        };
        look();
      }).then(run);
    };
    ui.turns = (ui.turns || Promise.resolve()).then(turn, turn);
    return ui.turns;
  }
  /* A change pressed while another is on its way: null when nothing is, and it can go at once. The same press again (a double tap) is one press, but for a move, which is one place more each time. */
  function waits(body, again) {
    if (lay.frozen) return Promise.resolve(false);
    var what = JSON.stringify(body);
    if (!lay.busy && !ui.stepping) { lay.sent = what; return null; }
    if (lay.busy && lay.sent === what && !/^move/.test(String(body.action))) return Promise.resolve(false);
    return inTurn(function () { return lay.busy ? false : again(); });
  }
  /* Runs once no finger or mouse button is down: what is under it never moves, and is never drawn again, before its press is done. */
  function untouched() {
    if (!ui.pressed) return Promise.resolve();
    return new Promise(function (go) {
      var tries = 0;
      var look = function () {
        tries += 1;
        if (ui.pressed && tries < 100) window.setTimeout(look, 20); else go();
      };
      look();
    });
  }
  /* Redo is pressed in Your changes: the list is drawn again there, and what happened is said there too, where the owner is looking. */
  function redone(result) {
    if (!sh.open || sh.view !== "changes") return;
    changesView();
    sh.err.className = result.ok ? "err note" : "err";
    sheetSay(result.ok ? result.text : result.message);
  }
  /* reviewDraft (what Publish in the bar does), openReview and publishedOnce are in layers/looks.ts. */
  function undoLast() {
    say("");
    api("POST", "/owner/edit/undo").then(function (res) {
      if (!res.ok) { say(whyNot(res, "That wasn't done")); return; }
      openReview(res, "This takes back your last published change.");
    }).catch(function (err) { failed(err); });
  }
  function publish(id, ctl) {
    ctl.busy(true);
    ctl.error("");
    api("POST", "/owner/edit/publish", { proposal: id }).then(function (res) {
      ctl.busy(false);
      if (!res.ok) { ctl.error(whyNot(res, "Your changes weren't published")); return; }
      ctl.close();
      publishedOnce();
      var sectionsMoved = layoutChanged();
      var moved = st.draft.count > 0;
      if (moved) {
        /* Other pages' changes too (a menu link's name), as the next answer will hold them. */
        var gone = Object.keys(pubs).map(function (k) { return pubs[k]; });
        st.draft.edits.concat(Object.keys(edits).map(function (k) { return edits[k]; })).forEach(function (e) {
          gone = gone.filter(function (x) { return x.page !== e.page || x.pointer !== e.pointer; }).concat([e]);
        });
        Object.keys(edits).forEach(function (k) { pubs[k] = edits[k]; });
        edits = {};
        st.draft = { edits: [], count: 0, review: null, changes: [], published: { change: res.change, edits: gone } };
        st.history = { undo: null, redo: null };
      }
      st.change = { change: res.change, state: "checking", title: "" };
      st.undoable = true;
      watching = true;
      if (sectionsMoved) { lay.frozen = true; lay.published = true; applyLayout(); applyLists(); }
      else drawFurniture();
      paintAll();
      update();
      say("");
      startPolling();
    }).catch(function (err) {
      ctl.busy(false);
      if (isSignin(err)) { ctl.close(); signedOut(); } else ctl.error(lostWords(err));
    });
  }

  function askDiscard() {
    var n = st.draft.count;
    dialog("Discard all changes?", [el("p", "", "Discard " + plural(n, "change") + "? This can't be undone.")], [
      { label: "Discard", cls: "primary", run: function (ctl) {
        ctl.busy(true);
        api("POST", "/owner/edit/discard").then(function () { location.reload(); }).catch(function (err) {
          ctl.busy(false);
          if (isSignin(err)) { ctl.close(); signedOut(); } else ctl.error(lostWords(err));
        });
      } },
      { label: "Keep them", cls: "", first: true, run: function (ctl) { ctl.close(); } }
    ]);
  }
  function exitEdit() {
    document.cookie = "hl_edit=; Path=/; Max-Age=0; Secure; SameSite=Lax";
    loadAgain();
  }

  /* ---------- watching a published change ---------- */

  /* What is said when a published change is done with and did not go live. */
  function endedWords(done) {
    return done.line || "Change " + done.change + " " + (STATUS[done.state] || "ended") + ". It did not go live, so the page is back to how visitors see it.";
  }
  function startPolling() {
    if (timer) return;
    timer = window.setInterval(poll, 15000);
  }
  function stopPolling() {
    if (timer) window.clearInterval(timer);
    timer = null;
  }
  function poll() {
    api("GET", "/owner/edit/status").then(function (res) {
      if (!res.ok) return;
      var keepPub = res.draft.published;
      var wasStopped = stoppedLine() ? st.change.change : 0;
      res.page = st.page;
      ingest(res);
      var done = res.publishedDone;
      var ch = res.change;
      if (stoppedLine() && ui.stopSaid !== ch.change) { ui.stopSaid = ch.change; announce(stoppedLine()); }
      /* A stopped change is not done with: the look goes on, and "It's live." comes when it does. */
      /* One this window did not publish (from chat, or another window) is said too, when it was shown as stopped and then taken back. */
      var shown = watching || (!!(ch && ch.line) && wasStopped === ch.change);
      if (!done && ch && shown && !keepPub && (ch.state === "live" || ch.state === "stopped")) done = { change: ch.change, state: ch.state, line: ch.line, restored: ch.restored };
      if (done) {
        stopPolling();
        watching = false;
        if (done.state === "live") {
          update();
          celebrate();
          /* The page reloads to show what is live (at once under reduced motion), so the words are kept for the page that comes back. */
          try { sessionStorage.setItem("hl-edit-note", LIVE); } catch (e) { /* no storage */ }
          window.setTimeout(reloadSoon, reduced() ? 0 : 1500);
          return;
        }
        var ended = endedWords(done);
        /* Its changes are back in the draft: the page is drawn again with them. */
        if (lay.published || done.restored) {
          try { sessionStorage.setItem("hl-edit-note", ended); } catch (e) { /* no storage */ }
          reloadSoon();
          return;
        }
        say(ended);
        drawFurniture();
      }
      /* Nothing left to look for. */
      else if (!watching && !keepPub && !stoppedLine()) stopPolling();
      paintAll();
      update();
    }).catch(function (err) { if (isSignin(err)) signedOut(); });
  }

  /* ---------- photos ---------- */

  /* A photo is a slot the keyboard can reach; Enter or Space (like a tap) opens the sheet for it. */
  /* The picture's own words are lost inside a button, so its name carries them. */
  function namePhoto(slot) {
    var value = shown(slot);
    var alt = value && typeof value.alt === "string" ? value.alt.trim() : "";
    slot.node.setAttribute("aria-label", "Change photo" + (slot.field.row ? ": " + slot.field.row : "") + (alt ? ". " + alt : ""));
  }
  function makePhotoSlot(slot) {
    var node = slot.node;
    node.setAttribute("data-hl-editable", "");
    node.setAttribute("data-hl-photo", "");
    node.setAttribute("tabindex", "0");
    node.setAttribute("role", "button");
    namePhoto(slot);
    node.setAttribute("aria-describedby", "hl-edit-photo-hint");
    node.addEventListener("keydown", function (e) {
      if (session) return;
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openFor(slot);
      }
    });
  }
  function megabytes(bytes) {
    return Math.round(bytes / 100000) / 10 + " MB";
  }
  /* The description field every photo view uses: required, counted, and described for people who can't see the photo. */
  function altBlock(slot, value) {
    var label = el("label", "fld", "Describe the photo");
    label.setAttribute("for", "hl-photo-alt");
    var alt = el("textarea", "");
    alt.id = "hl-photo-alt";
    alt.setAttribute("maxlength", String(slot.field.altMax));
    alt.setAttribute("aria-describedby", "hl-alt-help hl-alt-count");
    alt.value = value;
    var help = el("p", "help", "Say what the photo shows, for people who can't see it.");
    help.id = "hl-alt-help";
    var count = el("p", "help");
    count.id = "hl-alt-count";
    var n = function () { count.textContent = alt.value.length + " of " + slot.field.altMax; };
    alt.addEventListener("input", n);
    n();
    return { nodes: [label, alt, help, count], alt: alt };
  }
  function needAlt(alt, err) {
    var text = alt.value.trim();
    if (text) return text;
    err.textContent = "Describe the photo so people who can't see it know what it shows.";
    alt.setAttribute("aria-invalid", "true");
    alt.focus({ preventScroll: true });
    return "";
  }
  /* Saves a photo value in build 1's shape: { src, alt, focus }. */
  /* then (a photo just chosen): the sheet stays, done runs once it is saved, and refused may take a refusal over by answering true. */
  function savePhoto(slot, value, err, busy, then) {
    busy(true);
    var tell = (then && then.tell) || function (text) { err.textContent = text; };
    tell("");
    api("POST", "/owner/edit/draft", { page: slot.target, pointer: slot.ptr, value: value }).then(function (res) {
      busy(false);
      if (!res.ok) {
        var no = whyNot(res, "That wasn't saved");
        if (!then || !then.refused(no)) tell(no);
        return;
      }
      var before = beforeOf(slot);
      var shownValue = { src: value.src, alt: value.alt };
      if (value.focus !== "center" || before.focus) shownValue.focus = value.focus;
      if (same(shownValue, before)) delete edits[slot.full];
      else edits[slot.full] = { page: slot.target, pointer: slot.ptr, value: shownValue, before: before, label: changeName(slot.field) };
      st.draft.count = res.count;
      /* A save that comes back late closes only its own screen, never one opened since. */
      var mine = !then && err.isConnected;
      if (mine) closeSheet({ noFocus: true });
      paintSame(slot);
      update();
      if (mine) slot.node.focus({ preventScroll: true });
      pop(slot.node);
      announce(CHANGED);
      if (then) then.done();
    }).catch(function (e) {
      busy(false);
      if (isSignin(e)) { closeSheet({ noFocus: true }); signedOut(); } else tell(lostWords(e));
    });
  }
  function busyOf(button2) {
    return function (on) {
      if (on) button2.setAttribute("aria-disabled", "true");
      else button2.removeAttribute("aria-disabled");
    };
  }
  function focusView(slot) {
    var current = shown(slot);
    var fs = el("fieldset", "");
    fs.appendChild(el("legend", "", "Which part to keep when it's cropped"));
    FOCUS.forEach(function (pair) {
      var lab = el("label", "opt");
      var radio = el("input", "");
      radio.setAttribute("type", "radio");
      radio.setAttribute("name", "hl-focus");
      radio.value = pair[0];
      if (pair[0] === (current.focus || "center")) radio.checked = true;
      lab.appendChild(radio);
      lab.appendChild(document.createTextNode(pair[1]));
      fs.appendChild(lab);
    });
    var err = el("p", "err");
    err.setAttribute("role", "alert");
    var save = button("Save", "primary", function () {
      var picked = fs.querySelector("input:checked");
      savePhoto(slot, { src: current.src, alt: current.alt, focus: picked ? picked.value : "center" }, err, busyOf(save));
    });
    var acts = el("div", "acts");
    acts.appendChild(save);
    showView({ id: "focus", title: "Choose what shows", sub: quoted(slot), nodes: [fs, err, acts], focus: fs.querySelector("input:checked") });
  }
  /* The photos whose description the owner read and saved as it was: Publish does not ask about those again. */
  var ALT_KEPT = "hl-alt-kept";
  function altKept() {
    try { return JSON.parse(sessionStorage.getItem(ALT_KEPT) || "[]"); } catch (e) { return []; }
  }
  function keepAlt(src) {
    try { sessionStorage.setItem(ALT_KEPT, JSON.stringify(altKept().concat([src]))); } catch (e) { /* no storage */ }
  }
  function altView(slot) {
    var current = shown(slot);
    var block = altBlock(slot, current.alt);
    var err = el("p", "err");
    err.setAttribute("role", "alert");
    var save = button("Save", "primary", function () {
      var text = needAlt(block.alt, err);
      if (!text) return;
      if (text === current.alt) keepAlt(current.src);
      savePhoto(slot, { src: current.src, alt: text, focus: current.focus || "center" }, err, busyOf(save));
    });
    var acts = el("div", "acts");
    acts.appendChild(save);
    showView({ id: "alt", title: "Describe it", sub: quoted(slot), nodes: block.nodes.concat([err, acts]), focus: block.alt });
  }
  function isPdf(file) {
    return /pdf/i.test(file.type || "") || /\.pdf$/i.test(file.name || "");
  }
  /* A file added from any screen joins the inbox list the Files screen shows. */
  function noteUpload(record) {
    if (!record || !st || !Array.isArray(st.uploads)) return;
    if (st.uploads.some(function (u) { return u.id === record.id; })) return;
    st.uploads.unshift({ id: record.id, name: record.name, kind: record.kind === "pdf" ? "pdf" : "photo", onSite: false });
  }
  /* Uploads that were stopped twice, by the fingerprint of the file: the same file chosen again keeps its number, so one that had arrived after all is not kept twice. */
  var stoppedFiles = {};
  function fingerprint(file) {
    if (!window.crypto || !window.crypto.subtle || !file.arrayBuffer) return Promise.resolve("");
    return file.arrayBuffer().then(function (bytes) { return window.crypto.subtle.digest("SHA-256", bytes); }).then(function (sum) {
      return Array.prototype.map.call(new Uint8Array(sum), function (n) { return ("0" + n.toString(16)).slice(-2); }).join("");
    }).catch(function () { return ""; });
  }
  function upload(input, ctl, prev, note, chosen) {
    var file = input.files && input.files[0];
    if (!file) return;
    ctl.error("");
    if (!isPdf(file) && file.size > BOOT.photoBytes) { ctl.error("That photo is too big. The most is " + megabytes(BOOT.photoBytes) + "."); return; }
    var form = new FormData();
    form.append("file", file);
    ctl.busy(true);
    var id = requestId();
    var tries = 0;
    /* Stopped on the way: once more by itself, with the same id, so the photo is added once. */
    var stopped = function (said) {
      tries += 1;
      if (tries < 2) { window.setTimeout(function () { if (!ctl.stopped || !ctl.stopped()) send(); }, AGAIN_MS); return; }
      ctl.busy(false);
      note.textContent = "";
      ctl.error(said);
      fingerprint(file).then(function (mark) { if (mark) stoppedFiles[mark] = id; });
    };
    var send = function () {
      var xhr = new XMLHttpRequest();
      xhr.open("POST", "/owner/uploads");
      xhr.setRequestHeader("accept", "application/json");
      xhr.setRequestHeader("x-hl-request", id);
      xhr.upload.onprogress = function (e) {
        if (e.lengthComputable) note.textContent = "Uploading " + Math.round((e.loaded / e.total) * 100) + "%";
      };
      note.textContent = "Uploading";
      xhr.onload = function () {
        var res = null;
        try { res = JSON.parse(xhr.responseText); } catch (e) { res = null; }
        /* Too many in a minute: the same file goes again by itself once the wait is over. */
        if (res && res.ok === false && typeof res.wait === "number") {
          note.textContent = "One moment. This goes on by itself.";
        announce("One moment. This goes on by itself.");
          window.setTimeout(function () { if (!ctl.stopped || !ctl.stopped()) send(); }, res.wait * 1000);
          return;
        }
        if (!res && xhr.status >= 500) { stopped(cutOff(xhr.status, xhr.responseText, true).said); return; }
        ctl.busy(false);
        if (!res) { note.textContent = ""; ctl.close(); signedOut(); return; }
        Object.keys(stoppedFiles).forEach(function (mark) { if (stoppedFiles[mark] === id) delete stoppedFiles[mark]; });
        if (!res.ok || !res.upload) { note.textContent = ""; ctl.error(whyNot(res, "That photo wasn't added")); return; }
        chosen.id = res.upload.id;
        chosen.record = res.upload;
        if (res.upload.kind !== "pdf") prev.setAttribute("src", input.view || "/owner/uploads/" + res.upload.id + "/preview");
        note.textContent = res.upload.kind === "pdf" ? "File added." : "Photo added.";
        noteUpload(res.upload);
        if (ctl.done) ctl.done(res.upload);
      };
      xhr.onerror = function () { stopped(NETWORK); };
      xhr.send(form);
    };
    if (Object.keys(stoppedFiles).length === 0) { send(); return; }
    fingerprint(file).then(function (mark) {
      if (ctl.stopped && ctl.stopped()) return;
      if (mark && stoppedFiles[mark]) id = stoppedFiles[mark];
      send();
    });
  }

  /* ---------- sections: add, move and remove sections, and make a new page (edit mode build 4) ---------- */

  var RHYTHM = { hero: { full: "pt-18 pb-16", bottom: "pb-16" }, section: { full: "py-16 md:py-24", bottom: "pb-16 md:pb-24" }, compact: { full: "py-12 md:py-16", bottom: "pb-12 md:pb-16" } };
  var PADDING = ["pt-18", "pb-16", "py-16", "md:py-24", "md:pb-24", "py-12", "md:py-16", "pb-12", "md:pb-16"];
  var lay = { pieces: null, loading: null, wraps: {}, sigs: {}, bars: {}, busy: false, frozen: false, published: false, sheet: null, newFocus: null, home: null, shell: null, inPlace: false };
  var LAYOUT_URL = "/owner/edit/layout";
  var NEW_PAGE_PROBLEM = "The new page wasn't made";

  function entries() {
    return st && st.layout && Array.isArray(st.layout.entries) ? st.layout.entries : [];
  }
  function liveEntries() {
    return entries().filter(function (e) { return !e.removed; });
  }
  function entryByKey(key) {
    var list = entries();
    for (var i = 0; i < list.length; i++) if (list[i].key === key) return list[i];
    return null;
  }
  function nameOf(e) {
    return sectionName(wrapOf(e.key), e.key) || "this part of the page";
  }
  function sectionNo(key) {
    var list = liveEntries();
    for (var i = 0; i < list.length; i++) if (list[i].key === key) return i + 1;
    return 0;
  }
  function layoutChanged() {
    var any = entries().some(function (e) { return e.isNew || e.removed || e.moved; });
    if (!any && listsChanged()) return true;
    return any || !!(st && st.newPage) || !!(st && st.newPages && st.newPages.length > 0);
  }

  /* The pieces: every section the owner may add, drawn by the build with the site's own look. Fetched once, from the Worker's own file. */
  function loadPieces() {
    if (lay.loading) return lay.loading;
    lay.loading = api("GET", "/owner/edit/sections").then(function (res) {
      lay.pieces = res && Array.isArray(res.sections) ? res.sections : [];
      return lay.pieces;
    }).catch(function (err) {
      lay.pieces = [];
      if (isSignin(err)) signedOut();
      return lay.pieces;
    });
    return lay.loading;
  }
  function pieceFor(type, variant) {
    var list = lay.pieces || [];
    var first = null;
    for (var i = 0; i < list.length; i++) {
      if (list[i].type !== type) continue;
      if (variant && list[i].variant === variant) return list[i];
      if (!first) first = list[i];
    }
    return first;
  }
  function rhythmOf(type) {
    var info = pieceFor(type, null);
    return info ? info.rhythm : "section";
  }
  /* The piece's HTML comes from the Worker's own build file, never from owner text. It is parsed in a separate document, where nothing runs. */
  function pieceNode(piece) {
    var doc = new DOMParser().parseFromString(piece.html, "text/html");
    Array.prototype.forEach.call(doc.querySelectorAll("script"), function (s) { s.remove(); });
    var first = doc.body.firstElementChild;
    return first ? document.importNode(first, true) : null;
  }
  /* Every id inside a new section gets a suffix, and the references to it inside the piece follow, so no id repeats on the page. */
  function uniqueIds(root, suffix) {
    var map = {};
    var all = [root].concat(Array.prototype.slice.call(root.querySelectorAll("*")));
    all.forEach(function (n) {
      if (n.id) { map[n.id] = n.id + "-" + suffix; n.id = map[n.id]; }
    });
    all.forEach(function (n) {
      ["aria-labelledby", "aria-describedby", "aria-controls", "aria-owns", "for"].forEach(function (attr) {
        var v = n.getAttribute(attr);
        if (v) n.setAttribute(attr, v.split(/\s+/).map(function (id) { return map[id] || id; }).join(" "));
      });
      var href = n.getAttribute("href");
      if (href && href.charAt(0) === "#" && map[href.slice(1)]) n.setAttribute("href", "#" + map[href.slice(1)]);
    });
  }
  /* A new part is drawn from its design's example. A field the draft does not hold would not go live, so it is not drawn: a new page's top part is its name and nothing else. */
  function dropUnheld(node, key) {
    var held = null;
    ((st && st.page && st.page.blocks) || []).forEach(function (b) { if (b.index === key) held = b.fields.map(function (f) { return f.pointer; }); });
    if (!held) return;
    var things = function (n) { return n.querySelectorAll("img,svg,video,audio,iframe,input,select,textarea").length; };
    Array.prototype.forEach.call(node.querySelectorAll("[data-hl-f]"), function (n) {
      var pointer = n.getAttribute("data-hl-f");
      if (held.indexOf(pointer) >= 0 || n.closest("[data-hl-doc]")) return;
      /* A button goes whole, and so does a box that held nothing else. */
      var gone = (/\/label$/.test(pointer) && n.closest("a,button")) || n;
      while (gone.parentElement && gone.parentElement !== node && gone.parentElement.textContent.trim() === gone.textContent.trim() && things(gone.parentElement) === things(gone)) gone = gone.parentElement;
      gone.remove();
    });
  }
  /* Whether this list is in a section that is not on the site yet: it is held whole, so each item is named by its place, and one taken out is gone (Undo brings it back). */
  function inNew(list) { return String(list.block).charAt(0) === "@"; }
  function pointerIn(n, pointer, from, to) {
    var p = n.getAttribute("data-hl-f") || "";
    var head = pointer + "/" + from;
    if (p === head || p.indexOf(head + "/") === 0) n.setAttribute("data-hl-f", pointer + "/" + to + p.slice(head.length));
  }
  /* The example holds its own number of items: one is drawn for each the draft holds, with a place for every line it has. */
  function fitLists(node, key) {
    var held = {};
    ((st.page && st.page.blocks) || []).forEach(function (b) { if (b.index === key) b.fields.forEach(function (f) { held[f.pointer] = true; }); });
    ((st && st.lists) || []).forEach(function (list) {
      if (list.block !== key) return;
      var found = itemEls(node, list.pointer);
      var template = listTemplate(found);
      if (!template) return;
      var from = found.order.filter(function (k) { return found.els[k] === template; })[0];
      /* Taken before any is changed. */
      template = plainCopy(template, "t");
      var els = found.order.map(function (k) { return found.els[k]; }).filter(Boolean);
      var last = null;
      for (var i = 0; i < Math.max(els.length, list.live); i++) {
        var n = els[i];
        if (i >= list.live) { n.remove(); continue; }
        var has = n ? Array.prototype.map.call([n].concat(Array.prototype.slice.call(n.querySelectorAll("[data-hl-f]"))), function (x) { return x.getAttribute("data-hl-f") || ""; }) : [];
        var head = list.pointer + "/" + i;
        var short = Object.keys(held).some(function (p) { return (p === head || p.indexOf(head + "/") === 0) && has.indexOf(p) < 0; });
        if (!n || (short && n.querySelectorAll("[data-hl-f]").length < template.querySelectorAll("[data-hl-f]").length)) {
          var c = template.cloneNode(true);
          [c].concat(Array.prototype.slice.call(c.querySelectorAll("[data-hl-f]"))).forEach(function (x) { pointerIn(x, list.pointer, from, i); });
          renumber(c, i + 1);
          uniqueIds(c, String(i));
          if (n) n.parentNode.replaceChild(c, n);
          else last.parentNode.insertBefore(c, last.nextSibling);
          n = c;
        }
        last = n;
      }
    });
  }
  /* What a new section is drawn from: drawn again when the draft holds other content for it, or another design. Words typed over it are painted, as anywhere. */
  function newSig(e) {
    var blocks = ((st.page && st.page.blocks) || []).filter(function (b) { return b.index === e.key; });
    var own = ((st && st.lists) || []).filter(function (l) { return l.block === e.key; });
    return JSON.stringify([e.variant, blocks.map(function (b) { return b.fields.map(function (f) { return [f.pointer, f.value, f.href, f.style]; }); }), own.map(function (l) { return [l.pointer, l.live]; })]);
  }
  /* A copy of a part that shows a collection (the team, the posts) is drawn from that part, with the people and the posts it shows: the design's piece has only examples. Null for any other, whose words, photos and lists the piece takes from the draft. */
  function copyNode(e) {
    var from = e.copyOf ? wrapOf(e.copyOf) : null;
    var source = from ? entryByKey(e.copyOf) : null;
    if (!source || source.type !== e.type || source.variant !== e.variant || !from.querySelector('[data-hl-doc^="item:"]')) return null;
    var marksOf = function (n) { return Array.prototype.slice.call(n.querySelectorAll("[data-hl-f]")); };
    var was = marksOf(from);
    var c = plainCopy(from, "c");
    var now = marksOf(c);
    /* As the site has it: what the draft says is painted over both. */
    slots.forEach(function (s) {
      var n = s.field.kind === "text" && s.orig ? now[was.indexOf(s.node)] : null;
      if (!n) return;
      clear(n);
      s.orig.forEach(function (x) { n.appendChild(x.cloneNode(true)); });
    });
    Array.prototype.forEach.call(c.querySelectorAll("[data-hl-newdoc]"), function (n) { n.remove(); });
    c.setAttribute("data-hl-copied", "");
    ["data-hl-sect", "data-hl-hid", "data-hl-remapped"].forEach(function (a) { c.removeAttribute(a); });
    return c;
  }
  function newWrap(e) {
    var id = e.key.slice(1);
    var sig = newSig(e);
    if (lay.wraps[id] && lay.sigs[id] === sig) return lay.wraps[id];
    if (lay.wraps[id]) lay.wraps[id].remove();
    lay.sigs[id] = sig;
    var piece = pieceFor(e.type, e.variant);
    var node = copyNode(e) || (piece ? pieceNode(piece) : null);
    if (!node) {
      node = el("div", "relative");
      node.setAttribute("data-block", e.type);
      node.style.padding = "32px 16px";
      node.appendChild(el("p", "", "This new section can't be shown here. It will appear when it is published."));
    }
    fitLists(node, e.key);
    dropUnheld(node, e.key);
    node.setAttribute("data-hl-b", e.key);
    node.removeAttribute("data-motion");
    uniqueIds(node, "n" + id);
    lay.wraps[id] = node;
    return node;
  }
  /* Spacing is the renderer's rule (src/blocks/rhythm.ts): a section that joins the hero and comes right after it keeps only its bottom padding. */
  function setSpacing(wrap, info, joins) {
    var row = RHYTHM[info.rhythm] || RHYTHM.section;
    var keep = wrap.className.split(/\s+/).filter(function (c) { return c && PADDING.indexOf(c) < 0; });
    wrap.className = keep.concat((joins ? row.bottom : row.full).split(" ")).join(" ");
  }

  function addStyles(root) {
    if (window.CSSStyleSheet && root.adoptedStyleSheets !== undefined) {
      try {
        if (!lay.sheet) { lay.sheet = new CSSStyleSheet(); lay.sheet.replaceSync(css()); }
        root.adoptedStyleSheets = [lay.sheet];
        return;
      } catch (err) { /* the style element below does the same */ }
    }
    root.appendChild(el("style", "", css()));
  }
  function barHost(key) {
    var host = el("div", "");
    host.setAttribute("data-hl-strip", key);
    host.style.display = "block";
    var root = host.attachShadow({ mode: "open" });
    addStyles(root);
    return { host: host, root: root };
  }
  function removeBars() {
    Object.keys(lay.bars).forEach(function (k) { lay.bars[k].host.remove(); });
    lay.bars = {};
  }

  /* A removed section is folded to one strip, in the page, with Take back. Everything else about a section is in the sheet. */
  function makeStrip(e) {
    var h = barHost(e.key);
    var name = nameOf(e);
    var text = "Section removed, not published: " + name;
    var box = el("div", "sbar gone");
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", text);
    var top = el("div", "row");
    var label = el("div", "lab", text);
    label.setAttribute("tabindex", "-1");
    top.appendChild(label);
    if (lay.frozen) top.appendChild(el("span", "tag", "Being published"));
    box.appendChild(top);
    var strip = { host: h.host, label: label, restore: null };
    if (!lay.frozen) {
      var acts = el("div", "row");
      strip.restore = button("Take back", "", function () { restoreSection(e); });
      strip.restore.setAttribute("aria-label", "Take back: " + name);
      acts.appendChild(strip.restore);
      box.appendChild(acts);
    }
    h.root.appendChild(box);
    return strip;
  }
  function wrapOf(key) {
    return pageEl ? pageEl.querySelector('[data-hl-b="' + key + '"]') : null;
  }
  function sectionCtx(wrap, key) {
    var name = sectionName(wrap, key);
    return { node: wrap, mark: wrap, kind: "section", slot: null, heading: PART, note: "", sectionKey: key, sectionName: name, href: "" };
  }
  /* One quiet mark per section, in reading order: a zero-height host just before the section holds a pill that is out of sight until the keyboard reaches it, then says where it is. */
  function markHost(key) {
    var h = barHost("mark:" + key);
    h.host.style.height = "0";
    h.host.style.position = "relative";
    h.host.style.margin = "0";
    h.host.style.padding = "0";
    return h;
  }
  function removeMarkHosts() {
    Object.keys(marks).forEach(function (k) { if (marks[k].host) marks[k].host.remove(); });
  }
  function drawMarks() {
    removeMarkHosts();
    clear(ui.marks);
    marks = {};
    if (!st || !st.layout || !pageEl) return;
    var live = liveEntries();
    live.forEach(function (e, i) {
      var wrap = wrapOf(e.key);
      if (!wrap || !wrap.parentNode) return;
      var text = "Section " + (i + 1) + " of " + live.length + ": " + nameOf(e) + (e.isNew ? ", new, not published" : e.moved ? ", moved" : "");
      var b = button(text, "qm", function () { openSheet(sectionCtx(wrap, e.key)); });
      var h = markHost(e.key);
      h.root.appendChild(b);
      wrap.parentNode.insertBefore(h.host, wrap);
      var tag = null;
      if (e.isNew || e.moved) {
        tag = el("span", "otag", e.isNew ? "New, not published" : "Moved");
        tag.setAttribute("aria-hidden", "true");
        ui.marks.appendChild(tag);
      }
      marks[e.key] = { btn: b, tag: tag, host: h.host };
    });
    positionMarks();
  }
  function positionMarks() {
    var keys = Object.keys(marks);
    if (keys.length === 0) return;
    var origin = ui.host.getBoundingClientRect();
    keys.forEach(function (k) {
      var m = marks[k];
      var wrap = wrapOf(k);
      var r = wrap ? wrap.getBoundingClientRect() : null;
      var ok = !!r && r.width > 8 && r.height > 8;
      m.btn.hidden = !ok;
      if (m.tag) m.tag.hidden = !ok;
      if (!ok || !m.tag) return;
      m.tag.style.top = r.top - origin.top + 8 + "px";
      m.tag.style.left = Math.max(8, r.right - origin.left - m.tag.offsetWidth - 8) + "px";
    });
  }

  /* Puts the page's sections in the draft's order, folds the removed ones, draws the new ones and rebuilds the strips and marks. */
  function applyLayout() {
    remapHidden();
    removeBars();
    removeMarkHosts();
    if (!pageEl || !st || !st.layout) { drawMarks(); return; }
    var list = entries();
    var existing = {};
    Array.prototype.forEach.call(pageEl.children, function (n) {
      var k = n.getAttribute("data-hl-b");
      if (k !== null && k.charAt(0) !== "@") existing[k] = n;
    });
    var seq = [];
    var prev = null;
    var wanted = {};
    list.forEach(function (e) {
      var wrap = e.isNew ? newWrap(e) : existing[e.key] || null;
      if (e.isNew) wanted[e.key.slice(1)] = true;
      var item = { entry: e, wrap: wrap, strip: null };
      if (wrap) {
        var kind = e.removed ? "removed" : e.isNew && e.hidden ? "hidden" : e.isNew ? "new" : e.moved ? "moved" : e.hidden && !e.fileHidden ? "hidden" : "";
        if (kind) wrap.setAttribute("data-hl-sect", kind);
        else wrap.removeAttribute("data-hl-sect");
        if (!e.removed) {
          var info = pieceFor(e.type, e.isNew ? e.variant : null);
          if (info) setSpacing(wrap, info, info.joinsHero === true && prev !== null && rhythmOf(prev.type) === "hero");
          if (!e.hidden) prev = e;
          if (e.hidden || e.fileHidden) {
            item.strip = makeHideBar(e);
            lay.bars[e.key] = item.strip;
          }
        } else if (!e.replaced) {
          /* A part made into another kind has the new one in its place: no box says it was taken out. */
          item.strip = makeStrip(e);
          lay.bars[e.key] = item.strip;
        }
      }
      seq.push(item);
    });
    Object.keys(lay.wraps).forEach(function (id) {
      if (!wanted[id]) { lay.wraps[id].remove(); delete lay.wraps[id]; }
    });
    var cursor = null;
    var put = function (node) {
      var want = cursor ? cursor.nextSibling : pageEl.firstChild;
      if (want !== node) pageEl.insertBefore(node, want);
      cursor = node;
    };
    seq.forEach(function (item) {
      if (!item.wrap) return;
      if (item.strip) put(item.strip.host);
      put(item.wrap);
    });
    drawMarks();
  }

  /* One change at a time: ask the Worker, then take its answer (the whole state again) and draw it. */
  function stateUrl(path) {
    return "/owner/edit/state?path=" + encodeURIComponent(path);
  }
  function refresh() {
    /* The documents the page shows are asked for again, or their edits would stop showing after any other change. */
    var keys = docKeys();
    return api("GET", stateUrl(pagePath) + (keys.length ? "&docs=" + encodeURIComponent(keys.join(",")) : "")).then(function (res) {
      if (!res.ok) { say(whyNot(res, "That wasn't done")); return; }
      return untouched().then(function () {
        ingest(res);
        applyLayout();
        applyLists();
        collect();
        paintAll();
        update();
        rescueFocus();
      });
    });
  }
  /* Answers a promise of true once the change is made and drawn, false when it was refused or did not go (the free commands wait on it). */
  function layoutCall(body, done, fail) {
    var turn = waits(body, function () { return layoutCall(body, done, fail); });
    if (turn) return turn;
    var report = fail || say;
    lay.busy = true;
    report("");
    return api("POST", LAYOUT_URL, Object.assign({ page: pagePath }, body)).then(function (res) {
      if (!res.ok) { lay.busy = false; update(); report(whyNot(res, "That wasn't changed")); return false; }
      return kept(res, done);
    }).catch(function (err) { lay.busy = false; update(); failed(err, report); return false; });
  }
  /* The change is in: only drawing it is left. When the page cannot be asked for, it is asked again, and never sent a second time. Answers "kept" when it is in and not drawn yet. */
  function kept(res, done) {
    var drawn = function () { lay.busy = false; update(); ui.heard = ""; done(res); tellInstead(res); return true; };
    return refresh().then(drawn, function (err) {
      if (isSignin(err)) throw err;
      return new Promise(function (go) { window.setTimeout(go, 1500); }).then(refresh).then(drawn, function (again) {
        lay.busy = false;
        update();
        if (isSignin(again)) throw again;
        window.addEventListener("online", function () { refresh().catch(function () {}); }, { once: true });
        return "kept";
      });
    });
  }
  /* What was done in place of what was asked: another design that has the room, or the nearest place there is. A live part's design shows once it is published;
     a new part (its key starts with @) is drawn in it at once. The bar's line reads itself out. Behind an open sheet or card it cannot, so there the words
     join what was just announced. A free command says them in its own line. */
  function tellInstead(res, block) {
    var words1 = res.bent ? res.bent + (String(block || res.block || (res.list || {}).block || "").charAt(0) === "@" ? "" : " The page shows the new design once you publish.") : res.said || "";
    if (!words1) return;
    if (line.mute) { line.also = words1; return; }
    if (session || sh.open) announce(((ui.heard || "") + " " + words1).trim());
    say(words1, true);
  }
  function listWord(list) { return { one: itemOne(list), many: itemMany(list) }; }
  /* The design a list's part changes to when it has this many more (or fewer): null while the one it has will do, or none does. */
  function bendOf(list, by) {
    var all = list.refs.length + by;
    var shows = all - list.refs.filter(function (r) { return typeof r === "number" && (list.hidden || []).indexOf(r) >= 0; }).length;
    if (!list.designs || (by > 0 ? all <= list.max : shows >= list.min)) return null;
    return HLLimits.designThatHolds(list.designs, all, shows);
  }
  /* Said before the button is pressed: adding or taking one out changes the design too. "" when it does not. */
  function bendNote(list, by) {
    var to = bendOf(list, by);
    return to ? HLLimits.willBendLine({ min: list.min, max: list.max }, to, listWord(list)) : "";
  }
  /* The most any design of the part holds. */
  function mostOf(list) {
    return (list.designs || []).reduce(function (most, d) { return Math.max(most, d.max); }, list.max);
  }
  function fewWhy(list, done) {
    return list.canRemove ? "" : HLLimits.fewLine(list.min, listWord(list), done);
  }
  /* A new version of a part, for a list that is full: the layer big-build.ts fills this place where a build could start. */
  function bigPlace() {}
  /* A full list, and what can be done: a version of the part that holds more, a second part beside it, or a person. */
  function fullView(list) {
    var key = String(list.block);
    var wrap = wrapOf(key);
    if (!sh.open) openSheet(sectionCtx(wrap, key));
    var ctx = sh.ctx;
    var e = entryByKey(key);
    var host = el("div", "");
    var line1 = HLLimits.fullLine(mostOf(list), listWord(list));
    host.appendChild(el("p", "snote", line1));
    if (e && !e.removed && !e.dup) {
      addAct(host, "Duplicate this part", function () { duplicateSection(e); }, lay.frozen ? FROZEN : "", "part-copy");
      host.appendChild(el("p", "help", "A second one goes right under it. Take out what you don't want in each."));
    }
    host.appendChild(personButton("act", function () { sendView(ctx, null, "I need room for more " + itemMany(list) + " here. " + line1); }));
    /* Last, because it is known a moment later: nothing above it moves under a finger. */
    var place = el("div", "roomfor");
    host.appendChild(place);
    var err = el("p", "err");
    err.setAttribute("role", "alert");
    showView({ id: "full", title: "Room for more", sub: wrap ? sectionName(wrap, key) : "", tall: true, nodes: [host, err] });
    sh.err = err;
    bigPlace(place, list);
  }

  /* ---------- Duplicate: a copy right after the original, as it looks now ---------- */

  function duplicateSection(e) {
    var name = nameOf(e);
    return layoutCall({ action: "duplicate", block: e.key }, function (res) {
      closeSheet({ noFocus: true });
      announce("Duplicated " + name + ", not published. The copy is right under it.");
      var wrap = wrapOf(String(res.id));
      if (wrap) {
        afterPop(function () { if (wrap.isConnected) bringTo(wrap); });
        pop(wrap);
      }
      focusMark(res.id);
      if (!line.mute && !res.said && !res.bent) say("Here is the copy. Change what you like in it.", true);
    }, sheetSay);
  }
  /* The thing a tap opens, once the page is drawn again: in view, outlined, with the keyboard on it. */
  function showCopy(thing, words1) {
    closeSheet({ noFocus: true });
    announce("Duplicated " + words1 + (thing && thing.total ? ", now " + thing.place + " of " + thing.total : "") + ", not published.");
    if (!thing) return;
    afterPop(function () { if (thing.el.isConnected) bringTo(thing.el); });
    pop(thing.el);
    thing.btn.focus({ preventScroll: true });
  }
  function duplicateItem(list, ref) {
    if (!list.canAdd) { fullView(list); return Promise.resolve(false); }
    return layoutCall({ action: "duplicate-item", block: list.block, list: list.pointer, index: ref }, function (res) {
      var at = inNew(list) ? Number(res.id) : res.id;
      showCopy(thingOf(function (t) { return t.list && t.list.block === list.block && t.list.pointer === list.pointer && t.ref === at; }), "this " + itemOne(list));
    }, sheetSay);
  }
  function duplicateDoc(item) {
    return layoutCall({ action: "duplicate-doc", item: item.key }, function (res) {
      showCopy(thingOf(function (t) { return t.fresh && t.fresh.key === res.item; }), "this " + item.word);
    }, sheetSay);
  }
  function moveSection(e, dir) {
    return layoutCall({ action: "move", block: e.key, direction: dir }, function (res) {
      var at = typeof res.position === "number" ? res.position : sectionNo(e.key);
      var of = typeof res.total === "number" ? res.total : liveEntries().length;
      announce("Moved " + nameOf(e) + " " + dir + ", now section " + at + " of " + of);
      if (sh.open && sh.view === "more") { sh.keepFocus = dir; moreView(sh.ctx); }
      else if (sh.open && sh.view === "main" && sh.ctx.kind === "section") { sh.keepFocus = dir; renderMain(); }
    }, sheetSay);
  }
  function removeSection(e) {
    var live = liveEntries();
    var at = live.findIndex(function (x) { return x.key === e.key; });
    var name = nameOf(e);
    var stood = stoodAt(wrapOf(e.key), e.key);
    return layoutCall({ action: "remove", block: e.key }, function () {
      closeSheet({ noFocus: true });
      showGone(stood);
      /* One that was never on the site leaves nothing where it was. */
      if (e.isNew) {
        announce("Removed " + name + ", not published. Undo brings it back.");
        if (!line.mute) sayUndo("Taken out. Undo brings it back.");
        var beside = live[at + 1] || live[at - 1];
        if (beside) focusMark(beside.key);
        return;
      }
      announce("Removed " + name + ", not published. Take back is where it was.");
      var strip = lay.bars[e.key];
      var target = strip ? strip.restore || strip.label : null;
      if (target) target.focus();
    }, sheetSay);
  }
  function restoreSection(e) {
    layoutCall({ action: "restore", block: e.key }, function () {
      announce("Took back " + nameOf(e) + ", not published.");
      var m = marks[e.key];
      if (m) m.btn.focus();
    });
  }

  /* ---------- list items: add, take out, take back (build 6, PR 2) ---------- */

  var ITEM_F = /^(\/[A-Za-z][A-Za-z0-9_-]*)\/(\d+|@\d+)(\/.*)?$/;
  var FIELD_ITEM = /^\/blocks\/(\d+|@[a-z0-9]{6})\/content(\/[A-Za-z][A-Za-z0-9_-]*)\/(\d+|@\d+)(\/.*)?$/;
  lay.clones = {};
  lay.itemBars = {};

  function listsOf(sectionKey) {
    if (sectionKey === null || sectionKey === undefined || !st || !Array.isArray(st.lists)) return [];
    return st.lists.filter(function (l) { return String(l.block) === String(sectionKey); });
  }
  function listsChanged() {
    return !!st && Array.isArray(st.lists) && st.lists.some(function (l) { return l.removed.length > 0 || l.added.length > 0 || l.moved === true; });
  }
  /* The list and item a tapped field sits in, or null. */
  function itemOf(slot) {
    if (!slot || slot.target !== pagePath || !st || !Array.isArray(st.lists)) return null;
    var m = FIELD_ITEM.exec(String(slot.full));
    if (!m) return null;
    for (var i = 0; i < st.lists.length; i++) {
      var l = st.lists[i];
      if (String(l.block) === m[1] && l.pointer === m[2]) return { list: l, ref: m[3].charAt(0) === "@" ? m[3] : Number(m[3]) };
    }
    return null;
  }
  /* An item's element is the largest one around its fields that holds no field of anything else on the page. */
  function itemEls(wrap, listPtr) {
    var groups = {};
    var order = [];
    wrap.querySelectorAll("[data-hl-f]").forEach(function (n) {
      var m = ITEM_F.exec(n.getAttribute("data-hl-f") || "");
      if (!m || m[1] !== listPtr) return;
      if (!groups[m[2]]) { groups[m[2]] = []; order.push(m[2]); }
      groups[m[2]].push(n);
    });
    var out = {};
    order.forEach(function (k) {
      var own = groups[k];
      var n = own[0];
      while (n && n !== wrap && !own.every(function (x) { return n.contains(x); })) n = n.parentNode;
      while (n && n.parentNode && n.parentNode !== wrap) {
        var up = n.parentNode;
        var other = Array.prototype.some.call(up.querySelectorAll("[data-hl-f]"), function (f) { return own.indexOf(f) < 0; });
        if (other) break;
        n = up;
      }
      if (n && n !== wrap) out[k] = n;
    });
    return { els: out, order: order };
  }
  function removeItemBars() {
    Object.keys(lay.itemBars).forEach(function (k) { lay.itemBars[k].host.remove(); });
    lay.itemBars = {};
  }
  function itemName(list, index) {
    return list.itemWord + " " + (index + 1);
  }
  /* What an item can be told by: the first words on it, and what its first photo shows. */
  function itemOnIt(node) {
    var on = { words: "", shows: "" };
    if (!node) return on;
    slots.forEach(function (s) {
      if (!node.contains(s.node)) return;
      var v = shown(s);
      if (s.field.kind === "text" && !on.words && typeof v === "string") on.words = HLMarks.plainText(visible(s, v)).trim();
      if (s.field.kind === "image" && !on.shows && v && typeof v.alt === "string") on.shows = v.alt.trim();
    });
    return on;
  }
  /* An item in the middle of a sentence, as an ask and Undo call it (src/edit-mode/thing-names.ts): by its caption, title or question; with none, by its place. */
  function itemCalled(list, ref) {
    var words1 = itemOnIt(itemNode(list, ref)).words;
    if (!words1) return typeof ref === "number" ? itemName(list, ref).toLowerCase() : "the new " + itemOne(list);
    var refs = list.refs || [];
    var at = refs.indexOf(ref);
    var which = at < 0 ? null : HLNames.whichOf(refs.map(function (r) { return { words: itemOnIt(itemNode(list, r)).words, copy: typeof r === "string" }; }))[at];
    return HLNames.entryCalled(list.itemWord, words1, which);
  }
  /* One item and several of a list, in the middle of a sentence ("question", "questions"). */
  function itemOne(list) { return list.itemWord.toLowerCase(); }
  function itemMany(list) { return HLWords.itemWords(list.itemWord); }
  /* A taken-out item is folded to one strip where it was, with Take back. */
  /* A strip stands among a list's items. An li cannot hold a shadow root, so in a ul or ol the strip's host is a div inside an li that is not a list item (it takes no number). */
  /* The one kind of div a list of terms takes: a group of its terms and descriptions. */
  function inTerms(node) { return !!node && node.tagName === "DIV" && !!node.parentNode && node.parentNode.tagName === "DL"; }
  function itemHost(target, key) {
    var host = el("div", "");
    host.setAttribute("data-hl-strip", key);
    host.style.display = "block";
    var outer = host;
    /* A list, a table and a list of terms take only their own kind of child, so there the host stands inside one. */
    var home = target ? target.parentNode : null;
    var tag = home ? home.tagName : "";
    var cell = null;
    if (tag === "UL" || tag === "OL") {
      outer = el("li", "");
      outer.style.display = "block";
      outer.style.listStyle = "none";
      outer.appendChild(host);
    } else if (/^(TABLE|THEAD|TBODY|TFOOT|TR)$/.test(tag)) {
      cell = el("td", "");
      cell.colSpan = 99;
      cell.appendChild(host);
      outer = cell;
      if (tag !== "TR") { outer = el("tr", ""); outer.appendChild(cell); }
    } else if (tag === "DL" || inTerms(home)) {
      outer = el("dd", "");
      outer.style.margin = "0";
      outer.appendChild(host);
      /* Beside groups, a group of its own. */
      if (inTerms(target)) { cell = outer; outer = el("div", ""); outer.appendChild(cell); }
    }
    return { outer: outer, root: host.attachShadow({ mode: "open" }) };
  }
  function makeItemStrip(list, index, target) {
    var made = itemHost(target, "item:" + list.block + list.pointer + "/" + index);
    var host = made.outer;
    var root = made.root;
    addStyles(root);
    var name = itemCalled(list, index);
    var text = "Item taken out, not published";
    var box = el("div", "sbar gone");
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", text + ": " + name);
    var top = el("div", "row");
    var label = el("div", "lab", text);
    label.setAttribute("tabindex", "-1");
    top.appendChild(label);
    if (lay.frozen) top.appendChild(el("span", "tag", "Being published"));
    box.appendChild(top);
    var strip = { host: host, label: label, restore: null };
    if (!lay.frozen) {
      var acts = el("div", "row");
      strip.restore = button("Take back", "", function () { restoreItem(list, index); });
      strip.restore.setAttribute("aria-label", "Take back: " + name);
      acts.appendChild(strip.restore);
      box.appendChild(acts);
    }
    root.appendChild(box);
    target.parentNode.insertBefore(host, target);
    return strip;
  }
  /* The clone of an item for one the owner added: the list's last item, its words and picture drawn from the draft. */
  function fillClone(node, field) {
    if (field.kind === "text") {
      var arrow = node.getAttribute("data-hl-arrow") || "";
      var v = typeof field.value === "string" ? field.value : "";
      if (v === "") clear(node);
      else renderText(node, arrow ? v.slice(0, -1).trimEnd() : v);
    } else if (field.value && typeof field.value === "object") {
      var img = node.querySelector("img");
      if (!img) return;
      dropSources(img);
      img.removeAttribute("srcset");
      img.removeAttribute("sizes");
      img.setAttribute("src", previewUrl(field.value.src));
      img.setAttribute("alt", field.value.alt);
      img.style.objectPosition = field.value.focus || "center";
    }
  }
  function makeClone(template, list, added) {
    var c = template.cloneNode(true);
    ["data-hl-item", "data-hl-off", "data-hl-target", "data-hl-pop", "data-hl-hover"].forEach(function (a) { c.removeAttribute(a); });
    var all = [c].concat(Array.prototype.slice.call(c.querySelectorAll("*")));
    all.forEach(function (n) {
      if (n.tagName === "DETAILS") n.setAttribute("open", "");
      if (!n.hasAttribute("data-hl-f")) return;
      ["data-hl-editable", "data-hl-photo", "data-hl-changed", "data-hl-empty", "data-hl-editing", "data-hl-pop", "data-hl-target", "tabindex", "role", "aria-label", "aria-describedby", "contenteditable"].forEach(function (a) { n.removeAttribute(a); });
      var m = ITEM_F.exec(n.getAttribute("data-hl-f") || "");
      if (!m) return;
      var rest = m[3] || "";
      var rel = list.pointer + "/@" + added.id + rest;
      n.setAttribute("data-hl-f", rel);
      var field = null;
      added.fields.forEach(function (f) { if (f.pointer === "/blocks/" + list.block + "/content" + rel) field = f; });
      if (field) fillClone(n, field);
      /* A line the new item leaves out: the copy's words are not its own. */
      else n.remove();
    });
    Array.prototype.forEach.call(c.querySelectorAll("[data-hl-strip]"), function (n) { n.remove(); });
    renumber(c, list.refs.indexOf("@" + added.id) + 1);
    uniqueIds(c, "l" + list.block + "n" + added.id);
    c.setAttribute("data-hl-item", "new");
    return c;
  }
  /* ---------- hiding and moving (build 10, L2 and L3) ---------- */

  /* A build that carries marks tells which entries of a list its page file hides (data-hl-hid), so a place on the page maps back to the file. */
  function hidInfo(wrap) {
    try {
      var v = JSON.parse(wrap.getAttribute("data-hl-hid") || "[]");
      return Array.isArray(v) ? v : [];
    } catch (err) { return []; }
  }
  function fileIndexOf(info, place) {
    var hidden = info.h.map(function (x) { return x.i; });
    var at = -1;
    var seen = -1;
    while (seen < place) {
      at += 1;
      if (hidden.indexOf(at) < 0) seen += 1;
    }
    return at;
  }
  /* Once per block: the marks inside a block that holds hidden entries are numbered by the page, so they are numbered by the file instead. */
  function remapHidden() {
    if (!pageEl) return;
    pageEl.querySelectorAll("[data-hl-hid]").forEach(function (wrap) {
      if (wrap.getAttribute("data-hl-remapped")) return;
      wrap.setAttribute("data-hl-remapped", "1");
      var info = hidInfo(wrap);
      if (info.length === 0) return;
      wrap.querySelectorAll("[data-hl-f]").forEach(function (n) {
        var m = /^(\/[A-Za-z][A-Za-z0-9_-]*)\/(\d+)(\/.*)?$/.exec(n.getAttribute("data-hl-f") || "");
        if (!m) return;
        info.forEach(function (l) {
          if (l.p === m[1]) n.setAttribute("data-hl-f", m[1] + "/" + fileIndexOf(l, Number(m[2])) + (m[3] || ""));
        });
      });
    });
  }
  /* Hide or show one thing: a set on its hidden, through the draft route, then the state again. */
  function hideCall(pointer, value, done, fail) {
    var turn = waits({ pointer: pointer, value: value }, function () { return hideCall(pointer, value, done, fail); });
    if (turn) return turn;
    var report = fail || say;
    lay.busy = true;
    report("");
    return api("POST", "/owner/edit/draft", { page: pagePath, pointer: pointer, value: value }).then(function (res) {
      if (!res.ok) { lay.busy = false; update(); report(whyNot(res, "That wasn't changed")); return false; }
      return refresh().then(function () {
        lay.busy = false;
        update();
        ui.heard = "";
        done(res);
        tellInstead(res, (/^\/blocks\/([^/]+)\//.exec(pointer) || [])[1]);
        return true;
      });
    }).catch(function (err) { lay.busy = false; update(); failed(err, report); return false; });
  }
  /* One thin bar: what is hidden, and one button to show it again (or hide it again). It stands where the hidden thing was. */
  function thinBar(host, root, text, name, buttonLabel, run) {
    addStyles(root);
    var box = el("div", "sbar thin");
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", text);
    var row = el("div", "row");
    var label = el("div", "lab", text);
    label.setAttribute("tabindex", "-1");
    row.appendChild(label);
    var btn = null;
    if (lay.frozen) row.appendChild(el("span", "tag", "Being published"));
    else {
      btn = button(buttonLabel, "", run);
      btn.setAttribute("aria-label", buttonLabel + ": " + name);
      row.appendChild(btn);
    }
    box.appendChild(row);
    root.appendChild(box);
    return { host: host, label: label, restore: btn };
  }
  function makeHideBar(e) {
    var name = nameOf(e);
    var text = e.hidden ? (e.fileHidden ? "Hidden: " : "Hidden, not published: ") + name : "Will show when published: " + name;
    var h = barHost(e.key);
    return thinBar(h.host, h.root, text, name, e.hidden ? "Show again" : "Hide again", function () { toggleSection(e, !e.hidden, false); });
  }
  function toggleSection(e, hide, fromSheet) {
    var name = nameOf(e);
    var stood = hide ? stoodAt(wrapOf(e.key), e.key) : null;
    return hideCall("/blocks/" + e.key + "/hidden", hide ? true : null, function () {
      line.lastHidden = hide ? { key: e.key } : null;
      if (fromSheet) closeSheet({ noFocus: true });
      showGone(stood);
      announce((hide ? "Hid " : "Showed ") + name + (hide ? "" : " again") + ", not published." + (hide ? " Show again is where it was." : ""));
      var bar = lay.bars[e.key];
      var target = hide && bar ? bar.restore || bar.label : null;
      var m = marks[e.key];
      if (target) target.focus();
      else if (m && m.btn.isConnected) m.btn.focus({ preventScroll: true });
    }, fromSheet ? sheetSay : say);
  }
  function itemPointerOf(list, index) {
    return "/blocks/" + list.block + "/content" + list.pointer + "/" + index + "/hidden";
  }
  function hiddenItemName(list, index, wrap) {
    var found = "";
    hidInfo(wrap).forEach(function (l) { if (l.p === list.pointer) l.h.forEach(function (x) { if (x.i === index && x.l) found = x.l; }); });
    return found ? itemName(list, index) + ": " + found : itemName(list, index);
  }
  /* A hidden item's bar: where the item was, when the page still holds it (hidden in this draft), else at the end of its section. */
  function makeItemHideBar(list, index, target, wrap) {
    var name = target ? itemCalled(list, index) : hiddenItemName(list, index, wrap);
    var inFile = (list.fileHidden || []).indexOf(index) >= 0;
    var hidden = (list.hidden || []).indexOf(index) >= 0;
    var text = hidden ? (inFile ? "Hidden: " : "Hidden, not published: ") + name : "Will show when published: " + name;
    var made = itemHost(target, "hid:" + list.block + list.pointer + "/" + index);
    var host = made.outer;
    var bar = thinBar(host, made.root, text, name, hidden ? "Show again" : "Hide again", function () { toggleItem(list, index, !hidden); });
    if (target) target.parentNode.insertBefore(host, target);
    else wrap.appendChild(host);
    return bar;
  }
  function toggleItem(list, index, hide, fromSheet) {
    var stood = hide ? stoodAt(itemNode(list, index), "") : null;
    var called = itemCalled(list, index);
    return hideCall(itemPointerOf(list, index), hide ? true : null, function () {
      line.lastHidden = hide ? { block: list.block, pointer: list.pointer, ref: index } : null;
      if (fromSheet) closeSheet({ noFocus: true });
      showGone(stood);
      announce((hide ? "Hid " : "Showed ") + called + (hide ? "" : " again") + ", not published." + (hide ? " Show again is where it was." : ""));
      var bar = lay.itemBars[list.block + list.pointer + "|" + index];
      var target = hide && bar ? bar.restore || bar.label : null;
      var m = marks[String(list.block)];
      if (target) target.focus();
      else if (m && m.btn.isConnected) m.btn.focus({ preventScroll: true });
    }, fromSheet ? sheetSay : say);
  }
  /* One item's element on the page, by how its list names it. */
  function itemNode(list, ref) {
    if (typeof ref === "string" && ref.charAt(0) === "@") return lay.clones[list.block + "|" + list.pointer + "|" + ref.slice(1)] || null;
    var wrap = wrapOf(String(list.block));
    return wrap ? itemEls(wrap, list.pointer).els[ref] || null : null;
  }
  /* The items on the page in the owner's order: the nodes that show now swap places until they read in the order the list says. */
  function placeInOrder(list, found) {
    var want = [];
    (list.refs || []).forEach(function (ref) {
      var n = typeof ref === "number" ? found.els[ref] : lay.clones[list.block + "|" + list.pointer + "|" + String(ref).slice(1)];
      var mode = n ? n.getAttribute("data-hl-item") : null;
      if (n && n.isConnected && mode !== "removed" && mode !== "hidden") want.push(n);
    });
    swapInto(want);
  }
  /* The nodes trade places until they stand in this order. */
  function swapInto(want) {
    if (want.length < 2) return;
    var now = want.slice().sort(function (a, b) { return a.compareDocumentPosition(b) & 4 ? -1 : 1; });
    if (now.every(function (n, i) { return n === want[i]; })) return;
    var marksAt = now.map(function (n) {
      var m = document.createComment("");
      n.parentNode.insertBefore(m, n);
      return m;
    });
    want.forEach(function (n, i) { marksAt[i].parentNode.insertBefore(n, marksAt[i]); });
    marksAt.forEach(function (m) { m.remove(); });
  }
  /* Why an item cannot go up or down: it is first or last among the items that show. */
  function moveWhy(list, ref, dir) {
    if (lay.frozen) return FROZEN;
    var refs = (list.refs || []).filter(function (r) { return typeof r !== "number" || (list.hidden || []).indexOf(r) < 0; });
    var at = refs.indexOf(ref);
    if (at < 0) return "";
    if (dir === "up" && at === 0) return "This " + itemOne(list) + " is already first.";
    if (dir === "down" && at === refs.length - 1) return "This " + itemOne(list) + " is already last.";
    return "";
  }

  /* Draws the lists as the draft leaves them: taken-out items folded to strips, added items as copies after the last one. */
  function applyLists() {
    remapHidden();
    removeItemBars();
    var wanted = {};
    if (pageEl && st && Array.isArray(st.lists)) {
      st.lists.forEach(function (list) {
        var wrap = wrapOf(String(list.block));
        if (!wrap) return;
        var found = itemEls(wrap, list.pointer);
        var isGone = {};
        list.removed.forEach(function (i) { isGone[i] = true; });
        var asHidden = {};
        (list.hidden || []).forEach(function (i) { asHidden[i] = true; });
        var originals = Object.keys(found.els).filter(function (k) { return k.charAt(0) !== "@"; }).map(Number).sort(function (a, b) { return a - b; });
        originals.forEach(function (i) {
          var n = found.els[i];
          if (isGone[i]) {
            n.setAttribute("data-hl-item", "removed");
            lay.itemBars[list.block + list.pointer + "|" + i] = makeItemStrip(list, i, n);
          } else if (asHidden[i]) {
            n.setAttribute("data-hl-item", "hidden");
            lay.itemBars[list.block + list.pointer + "|" + i] = makeItemHideBar(list, i, n, wrap);
          } else if (n.getAttribute("data-hl-item") === "removed" || n.getAttribute("data-hl-item") === "hidden") n.removeAttribute("data-hl-item");
        });
        /* An item the page file hides is not on the page, so its bar goes at the end of its section. */
        (list.fileHidden || []).forEach(function (i) {
          if (!found.els[i]) lay.itemBars[list.block + list.pointer + "|" + i] = makeItemHideBar(list, i, null, wrap);
        });
        var kept = originals.filter(function (i) { return !isGone[i] && !asHidden[i]; });
        if (kept.length === 0) kept = originals.filter(function (i) { return !isGone[i]; });
        var tail = found.els[kept.length > 0 ? kept[kept.length - 1] : originals[originals.length - 1]];
        var template = listTemplate(found) || tail || null;
        list.added.forEach(function (a) {
          var key = list.block + "|" + list.pointer + "|" + a.id;
          wanted[key] = true;
          var c = lay.clones[key];
          if (!c && template) { c = makeClone(template, list, a); lay.clones[key] = c; }
          if (!c) return;
          if (tail || c.previousSibling) {
            var after = tail || c.previousSibling;
            if (after.nextSibling !== c) after.parentNode.insertBefore(c, after.nextSibling);
          }
          tail = c;
        });
        placeInOrder(list, found);
      });
    }
    Object.keys(lay.clones).forEach(function (key) {
      if (!wanted[key]) { lay.clones[key].remove(); delete lay.clones[key]; }
    });
    paintDocOut();
  }
  /* Show before hides the added items and unfolds the taken-out ones. */
  function paintLists() {
    document.querySelectorAll("[data-hl-item],[data-hl-docout]").forEach(function (n) {
      if (showBefore) n.setAttribute("data-hl-off", "");
      else n.removeAttribute("data-hl-off");
    });
    Object.keys(lay.itemBars).forEach(function (k) { lay.itemBars[k].host.style.display = showBefore ? "none" : "block"; });
  }
  function firstSlotIn(node) {
    for (var i = 0; i < slots.length; i++) if (slots[i].node.isConnected && node.contains(slots[i].node)) return slots[i];
    return null;
  }
  /* With no field to land on, focus goes to the section's quiet mark, never to the page's top. */
  function focusMark(block) {
    var m = marks[String(block)];
    if (m && m.btn.isConnected) m.btn.focus({ preventScroll: true });
  }
  function removeItem(list, ref) {
    var stood = stoodAt(itemNode(list, ref), "");
    var called = itemCalled(list, ref);
    return layoutCall({ action: "remove-item", block: list.block, list: list.pointer, index: ref }, function () {
      closeSheet({ noFocus: true });
      showGone(stood);
      announce("Took out " + called + ", not published." + (inNew(list) ? " Undo brings it back." : typeof ref === "number" ? " Take back is where it was." : ""));
      var strip = typeof ref === "number" ? lay.itemBars[list.block + list.pointer + "|" + ref] : null;
      var target = strip ? strip.restore || strip.label : null;
      var m = marks[String(list.block)];
      if (target) target.focus();
      else if (m && m.btn.isConnected) m.btn.focus({ preventScroll: true });
    }, sheetSay);
  }
  function restoreItem(list, index) {
    var called = itemCalled(list, index);
    layoutCall({ action: "restore-item", block: list.block, list: list.pointer, index: index }, function () {
      announce("Took back " + called + ", not published.");
      var wrap = wrapOf(String(list.block));
      var n = wrap ? itemEls(wrap, list.pointer).els[index] : null;
      var first = n ? firstSlotIn(n) : null;
      if (first) first.node.focus({ preventScroll: true });
      else focusMark(list.block);
    });
  }

  /* ---------- collection items: add and take out (build 9, T1), a section's design and a video's address (T2) ---------- */

  var ITEM_KEY = /^item:([a-z]+)\/([a-z0-9-]+)$/;
  function collectionsOf(sectionKey) {
    if (sectionKey === null || sectionKey === undefined || !st || !Array.isArray(st.collections)) return [];
    return st.collections.filter(function (c) { return String(c.block) === String(sectionKey); });
  }
  /* The collection item a tapped field belongs to, with the owner's word for it, or null. */
  function docItemOfKey(target) {
    var m = ITEM_KEY.exec(String(target));
    if (!m || !st || !Array.isArray(st.collections)) return null;
    var word = "";
    st.collections.forEach(function (c) { if (c.kind === m[1]) word = c.word; });
    return word ? { kind: m[1], key: m[1] + "/" + m[2], word: word } : null;
  }
  function docItemOf(slot) {
    return slot ? docItemOfKey(slot.target) : null;
  }
  function docItemOfNode(node) {
    return docItemOfKey(node.getAttribute("data-hl-doc"));
  }
  /* Whether the draft takes this item ("<kind>/<slug>") out. */
  function docIsOut(key) {
    var out = false;
    ((st && st.collections) || []).forEach(function (c) { if (Array.isArray(c.out) && c.out.indexOf(key) >= 0) out = true; });
    return out;
  }
  /* A taken-out item stays drawn, dimmed and labelled, until the owner publishes. */
  function paintDocOut() {
    document.querySelectorAll("[data-hl-doc]").forEach(function (n) {
      var m = ITEM_KEY.exec(n.getAttribute("data-hl-doc") || "");
      if (m && docIsOut(m[1] + "/" + m[2])) n.setAttribute("data-hl-docout", "");
      else n.removeAttribute("data-hl-docout");
    });
  }
  function docNode(item) {
    return document.querySelector('[data-hl-doc="item:' + item.key + '"]');
  }
  function takeOutDoc(item, sectionKey) {
    var stood = stoodAt(document.querySelector('[data-hl-newdoc="' + item.key + '"]') || docNode(item), "");
    return layoutCall({ action: "remove-doc", item: item.key }, function () {
      closeSheet({ noFocus: true });
      showGone(stood);
      announce(docIsOut(item.key) ? "Took out this " + item.word + ", not published. It leaves the page when you publish. Take back is on the " + item.word + "." : "Took out the new " + item.word + ".");
      focusMark(sectionKey);
    }, sheetSay);
  }
  function restoreDoc(item) {
    var sectionKey = sh.ctx ? sh.ctx.sectionKey : null;
    layoutCall({ action: "restore-doc", item: item.key }, function () {
      closeSheet({ noFocus: true });
      announce("Took back this " + item.word + ", not published.");
      var n = docNode(item);
      var first = n ? firstSlotIn(n) : null;
      if (first) first.node.focus({ preventScroll: true });
      else focusMark(sectionKey);
    }, sheetSay);
  }
  function withA(w) { return HLWords.aThing(w); }
  /* A section's design: every design its block lists, each drawn with the site's own look. The page shows the choice once it is published. */
  function designView(ctx) {
    var e = entryByKey(ctx.sectionKey);
    if (!e || e.removed) return;
    var ptr = "/blocks/" + e.key + "/variant";
    loadPieces().then(function (pieces) {
      if (!sh.open) return;
      var offered = pieces.filter(function (p) { return p.type === e.type; });
      if (offered.length < 2) { showView({ id: "design", title: DESIGN_ROW, sub: ctx.sectionName, nodes: [el("p", "snote", "This section has only one design here.")] }); return; }
      var now = edits[ptr] ? edits[ptr].value : e.variant;
      var intro = el("p", "help", "Choose how this section looks." + (e.isNew ? "" : " The page shows the new design once you publish."));
      var ul = el("ul", "picks");
      var err = el("p", "err");
      err.setAttribute("role", "alert");
      var firstPick = null;
      offered.forEach(function (p) {
        var li = el("li", "");
        var pick = button("", "pick", null);
        var pic = el("span", "pic");
        pic.setAttribute("aria-hidden", "true");
        pic.setAttribute("inert", "");
        pick.appendChild(pic);
        pick.appendChild(el("span", "ptitle", p.looks ? p.looks.charAt(0).toUpperCase() + p.looks.slice(1) : p.title));
        var isNow = p.variant === now;
        pick.setAttribute("aria-pressed", String(isNow));
        if (isNow) pick.appendChild(el("span", "pdesc", "On the page now"));
        pick.addEventListener("click", function () {
          if (isNow) { announce("That design is already chosen."); return; }
          err.textContent = "";
          api("POST", "/owner/edit/draft", { page: pagePath, pointer: ptr, value: p.variant }).then(function (res) {
            if (!res.ok) { err.textContent = whyNot(res, "That wasn't saved"); return null; }
            return refresh().then(function () {
              closeSheet({ noFocus: true });
              announce("Changed this section's design, not published." + (e.isNew ? "" : " The page shows it once you publish."));
            });
          }).catch(function (x) { if (isSignin(x)) { closeSheet({ noFocus: true }); signedOut(); } else err.textContent = lostWords(x); });
        });
        li.appendChild(pick);
        ul.appendChild(li);
        if (!firstPick) firstPick = pick;
        fillPicture(pic, p);
      });
      showView({ id: "design", title: DESIGN_ROW, sub: ctx.sectionName, nodes: [intro, ul, err], focus: firstPick });
      sh.err = err;
    });
  }
  /* A video's or an episode's address: the server checks it against the sites it can play and says why in plain words when it is not one. */
  function docLinkOf(item) {
    var found = null;
    ((st && st.docs) || []).forEach(function (d) { if (d.key === "item:" + item.key && d.link) found = d.link; });
    return found;
  }
  function docLinkView(item, link) {
    var key = "item:" + item.key;
    var now = edits[key + link.pointer] ? edits[key + link.pointer].value : link.value;
    var err = el("p", "err");
    err.setAttribute("role", "alert");
    var inp = el("input", "");
    inp.id = "hl-doc-link";
    inp.setAttribute("type", "url");
    inp.setAttribute("maxlength", String(link.max || 300));
    inp.setAttribute("autocomplete", "off");
    inp.setAttribute("autocapitalize", "off");
    inp.value = now;
    var lab = el("label", "fld", link.label);
    lab.setAttribute("for", inp.id);
    var hint = el("p", "help", link.kind === "video" ? "A YouTube or Vimeo address." : "A Spotify or Apple Podcasts episode address.");
    hint.id = "hl-doc-link-h";
    err.id = "hl-doc-link-err";
    inp.setAttribute("aria-describedby", hint.id);
    var save = button("Use this address", "primary", function () {
      err.textContent = "";
      inp.removeAttribute("aria-invalid");
      inp.setAttribute("aria-describedby", hint.id);
      api("POST", "/owner/edit/draft", { page: key, pointer: link.pointer, value: inp.value }).then(function (res) {
        if (!res.ok) { err.textContent = whyNot(res, "That wasn't saved"); inp.setAttribute("aria-invalid", "true"); inp.setAttribute("aria-describedby", hint.id + " " + err.id); inp.focus({ preventScroll: true }); return null; }
        return refresh().then(function () {
          closeSheet({ noFocus: true });
          announce("Changed the address, not published. It plays from the new address once you publish.");
        });
      }).catch(function (x) { if (isSignin(x)) { closeSheet({ noFocus: true }); signedOut(); } else err.textContent = lostWords(x); });
    });
    var acts = el("div", "acts");
    acts.appendChild(save);
    var host = el("div", "");
    host.appendChild(lab);
    host.appendChild(hint);
    host.appendChild(inp);
    host.appendChild(acts);
    showView({ id: "doc-link", title: link.label, sub: "A " + (link.kind === "video" ? "YouTube or Vimeo" : "Spotify or Apple Podcasts") + " address", nodes: [host, err], focus: inp });
    sh.err = err;
  }

  /* ---------- the picker (a sheet view) ---------- */

  function fillPicture(pic, piece) {
    var go = function () {
      if (pic.getAttribute("data-filled")) return;
      pic.setAttribute("data-filled", "1");
      var root = pic.attachShadow({ mode: "open" });
      Array.prototype.forEach.call(document.querySelectorAll('link[rel="stylesheet"]'), function (link) { root.appendChild(link.cloneNode(true)); });
      var box = el("div", "");
      box.style.cssText = "width:200%;transform:scale(.5);transform-origin:0 0;pointer-events:none";
      var node = pieceNode(piece);
      if (node) { node.removeAttribute("data-motion"); box.appendChild(node); }
      root.appendChild(box);
    };
    if (!window.IntersectionObserver) { go(); return; }
    var io = new IntersectionObserver(function (found) {
      if (found.some(function (f) { return f.isIntersecting; })) { io.disconnect(); go(); }
    });
    io.observe(pic);
  }
  function openPickerView(after, atEndOfPage) {
    if (lay.busy) { inTurn(function () { if (sh.open && !lay.busy) openPickerView(after, atEndOfPage); }); return; }
    if (lay.frozen || session) return;
    loadPieces().then(function (pieces) {
      if (!sh.open) return;
      var offered = pieces.filter(function (p) { return p.pickable; });
      if (offered.length === 0) { sheetSay("There are no sections to add here."); return; }
      var counts = {};
      var variants = {};
      liveEntries().forEach(function (e) { counts[e.type] = (counts[e.type] || 0) + 1; });
      offered.forEach(function (p) { variants[p.type] = (variants[p.type] || 0) + 1; });
      if (liveEntries().length >= HLLimits.MAX_SECTIONS) {
        var full = el("div", "");
        full.appendChild(el("p", "snote", HLLimits.pageFullLine(HLLimits.MAX_SECTIONS)));
        addAct(full, "New page", function () { newPageView(); }, "", "page");
        showView({ id: "picker", title: "Add a section", nodes: [full] });
        return;
      }
      var intro = el("p", "help", "Choose a section to add after " + nameOf(after) + ". It starts as a draft; nothing is live until you publish.");
      var ul = el("ul", "picks");
      var err = el("p", "err");
      err.setAttribute("role", "alert");
      var firstPick = null;
      offered.forEach(function (p) {
        var li = el("li", "");
        var pick = button("", "pick", null);
        var pic = el("span", "pic");
        pic.setAttribute("aria-hidden", "true");
        pic.setAttribute("inert", "");
        pick.appendChild(pic);
        pick.appendChild(el("span", "ptitle", p.title + (variants[p.type] > 1 && p.looks ? ": " + p.looks : "")));
        pick.appendChild(el("span", "pdesc", p.description));
        var reason = "";
        var fits = function (x) { return typeof x.maxPerPage !== "number" || (counts[x.type] || 0) < x.maxPerPage; };
        if (!fits(p)) reason = HLLimits.mostLine(p.maxPerPage, p.title, HLLimits.nearestTo(p.type, offered.filter(fits)));
        if (reason) {
          pick.appendChild(el("span", "why", reason));
          pick.setAttribute("aria-disabled", "true");
        }
        pick.addEventListener("click", function () {
          if (reason) { announce(reason); return; }
          addSection(after, p, err);
        });
        li.appendChild(pick);
        ul.appendChild(li);
        if (!firstPick && !reason) firstPick = pick;
        fillPicture(pic, p);
      });
      void atEndOfPage;
      showView({ id: "picker", title: "Add a section", sub: "After: " + nameOf(after), nodes: [intro, ul, err], focus: firstPick });
      sh.err = err;
    });
  }
  function addSection(after, piece, err) {
    if (lay.busy) return;
    lay.busy = true;
    err.textContent = "";
    var known = {};
    entries().forEach(function (e) { known[e.key] = true; });
    api("POST", LAYOUT_URL, { page: pagePath, action: "add", after: after.key, type: piece.type, variant: piece.variant }).then(function (res) {
      if (!res.ok) { lay.busy = false; err.textContent = whyNot(res, "That section wasn't added"); return null; }
      return refresh().then(function () {
        lay.busy = false;
        var key = typeof res.id === "string" ? (res.id.charAt(0) === "@" ? res.id : "@" + res.id) : "";
        if (!key) entries().forEach(function (e) { if (!known[e.key]) key = e.key; });
        closeSheet({ noFocus: true });
        announce("Added " + (entryByKey(key) ? nameOf(entryByKey(key)) : "this part of the page") + ", not published");
        tellInstead(res);
        var wrap = lay.wraps[key.slice(1)];
        if (wrap) {
          afterPop(function () { if (wrap.isConnected) bringTo(wrap); });
          pop(wrap);
        }
        var m = marks[key];
        if (m) m.btn.focus({ preventScroll: true });
      });
    }).catch(function (e) {
      lay.busy = false;
      if (isSignin(e)) { closeSheet({ noFocus: true }); signedOut(); } else err.textContent = lostWords(e);
    });
  }

  /* ---------- new pages ---------- */

  function slugOf(name) {
    var plain = String(name).normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
    return (plain.match(/[a-z0-9]+/g) || []).join("-");
  }
  /* A new page asks for one thing, its name; the two Google boxes are filled in from it and the business's own details. */
  function newPageView() {
    if (lay.busy) { inTurn(function () { if (sh.open && !lay.busy) newPageView(); }); return; }
    if (lay.frozen || session) return;
    var addr = el("p", "help");
    addr.id = "hl-np-addr";
    var box = function (tag, id, max) {
      var input = el(tag, "");
      input.id = id;
      if (tag === "input") input.setAttribute("type", "text");
      else input.setAttribute("rows", "3");
      input.setAttribute("maxlength", String(max));
      return input;
    };
    var field = function (host, text, input, help) {
      var l = el("label", "fld", text);
      l.setAttribute("for", input.id);
      host.appendChild(l);
      if (help) {
        var h = el("p", "help", help);
        h.id = input.id + "-h";
        input.setAttribute("aria-describedby", h.id);
        host.appendChild(h);
      }
      host.appendChild(input);
    };
    var nameIn = box("input", "hl-np-name", 60);
    var titleIn = box("input", "hl-np-title", 60);
    var descIn = box("textarea", "hl-np-desc", 160);
    var typed = {};
    var facts = st && st.business ? st.business.facts : null;
    var top = el("div", "");
    field(top, "What is the page about?", nameIn, BOOT.fixedMenu ? "" : "This also names it in the menu.");
    var google = el("div", "");
    google.setAttribute("role", "group");
    google.setAttribute("aria-labelledby", "hl-np-google");
    var head = el("h3", "part", "How it looks on Google");
    head.id = "hl-np-google";
    google.appendChild(head);
    google.appendChild(el("p", "help", "Filled in for you. Change it if you like."));
    field(google, "Title on Google", titleIn, "The blue line people tap.");
    field(google, "The line under the title", descIn, "One or two sentences that say what the page is about.");
    titleIn.addEventListener("input", function () { typed.title = true; });
    descIn.addEventListener("input", function () { typed.description = true; });
    top.appendChild(addr);
    setToken(nameIn, addr.id, true);
    nameIn.addEventListener("input", function () {
      var slug = slugOf(nameIn.value);
      addr.textContent = slug ? "Its address will be /" + slug : "";
      var filled = HLNewPage.newPageWords(nameIn.value, facts);
      if (!typed.title) titleIn.value = filled.title;
      if (!typed.description) descIn.value = filled.description;
    });
    var err = hrErr("hl-np-err");
    var fail = function (text, input) { hrRefuse(err, input, text); };
    var make = button("Make the page", "primary", function () {
      if (make.getAttribute("aria-disabled") === "true") return;
      var name = nameIn.value.trim();
      var title = titleIn.value.trim();
      var desc = descIn.value.trim();
      hrClear(err, [nameIn, titleIn, descIn]);
      if (!name) { fail("Type what the page is about.", nameIn); return; }
      if (!slugOf(name)) { fail("Use letters or numbers in the name, so it can make an address.", nameIn); return; }
      if (!BOOT.fixedMenu && name.length > 24) { fail("A name shown in the menu can be at most 24 characters. Use a shorter name.", nameIn); return; }
      if (!title) { fail("Type a title for Google.", titleIn); return; }
      if (desc.length < 50 || desc.length > 160) { fail("The line under the title needs 50 to 160 characters. It has " + desc.length + ".", descIn); return; }
      make.setAttribute("aria-disabled", "true");
      api("POST", "/owner/edit/page", { name: name, title: title, description: desc, menu: !BOOT.fixedMenu }).then(function (res) {
        if (!res.ok) { make.removeAttribute("aria-disabled"); fail(whyNot(res, NEW_PAGE_PROBLEM), nameIn); return null; }
        if (st) st.draft.count = res.count;
        return Promise.resolve(gotoNewPage(res.path)).then(function () {
          closeSheet({ noFocus: true });
          if (lay.newFocus) lay.newFocus.focus();
        });
      }).catch(function (e) {
        make.removeAttribute("aria-disabled");
        if (isSignin(e)) { closeSheet({ noFocus: true }); signedOut(); } else fail(lostWords(e), null);
      });
    });
    var bar = el("div", "savebar");
    bar.appendChild(make);
    bar.appendChild(err);
    hrShow({ id: "newpage", title: "New page", nodes: [top, google, bar], focus: nameIn }, {}, err);
  }
  /* The static host answers a new page's address with its 404 page, and Edit mode loads on it and draws the page from the draft. */
  function gotoNewPage(path) {
    leaveTo(path);
    return new Promise(function () { /* the page is leaving */ });
  }
  /* The page a draft new page shows: the 404 page's content is replaced by its sections, with a note and a way out. */
  function showNewPage(np) {
    var main = document.querySelector("main");
    if (!main) { say("This page can't be shown here."); return false; }
    if (lay.shell) { lay.shell.remove(); lay.shell = null; }
    if (lay.inPlace) {
      if (!lay.home) lay.home = { page: pageEl, path: pagePath };
      if (lay.home.page) lay.home.page.hidden = true;
    } else {
      clear(main);
    }
    var shell = el("div", "");
    shell.setAttribute("data-hl-newpage", np.path);
    var h = barHost("newpage");
    var box = el("div", "sbar fresh");
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", "New page, not published");
    var top = el("div", "row");
    top.appendChild(el("div", "lab", "New page, not published"));
    box.appendChild(top);
    var label = el("div", "npname", np.name);
    label.setAttribute("tabindex", "-1");
    box.appendChild(label);
    var acts = el("div", "row");
    if (lay.inPlace) acts.appendChild(button("Back", "", function () { leaveNewPage(); }));
    else {
      var home = el("a", "", "Back to the home page");
      home.setAttribute("href", "/");
      acts.appendChild(home);
    }
    acts.appendChild(button("Discard this page", "", function () { askDropPage(np); }));
    box.appendChild(acts);
    h.root.appendChild(box);
    /* Over the page's own first part, whose glow reaches up under it. */
    h.host.style.position = "relative";
    h.host.style.zIndex = "1";
    shell.appendChild(h.host);
    var content = el("div", "relative overflow-x-clip");
    content.setAttribute("data-hl-page", np.path);
    shell.appendChild(content);
    main.appendChild(shell);
    lay.shell = shell;
    pageEl = content;
    pagePath = np.path;
    lay.newFocus = label;
    return true;
  }
  function leaveNewPage() {
    if (!lay.home) return;
    if (lay.shell) { lay.shell.remove(); lay.shell = null; }
    removeBars();
    lay.wraps = {};
    lay.sigs = {};
    if (lay.home.page) lay.home.page.hidden = false;
    pageEl = lay.home.page;
    pagePath = lay.home.path;
    lay.home = null;
    noAskHere = !st || !st.page;
    refresh().then(toBar);
  }
  function askDropPage(np) {
    dialog("Discard this new page?", [el("p", "", "Discard " + np.name + " and the changes made on it? This can't be undone.")], [
      { label: "Discard page", cls: "primary", run: function (c) {
        c.busy(true);
        api("POST", "/owner/edit/page/drop", { path: np.path }).then(function (res) {
          c.busy(false);
          if (!res.ok) { c.error(whyNot(res, "That page wasn't dropped")); return; }
          if (lay.inPlace) { c.close(); dropped(np); } else location.assign("/");
        }).catch(function (err) {
          c.busy(false);
          if (isSignin(err)) { c.close(); signedOut(); } else c.error(lostWords(err));
        });
      } },
      { label: "Keep it", cls: "", first: true, run: function (c) { c.close(); } }
    ]);
  }
  function dropped(np) {
    if (lay.home) leaveNewPage();
    say("Discarded " + np.name + ".", true);
  }

/*HL_CHAT*/
/*HL_ASK*/
/*HL_FORMAT*/
/*HL_QUICK*/
/*HL_HOURS*/
/*HL_LISTS*/
/*HL_PHOTOS*/
/*HL_POST*/
/*HL_BUTTONS*/
/*HL_NUDGES*/
/*HL_LOOKS*/
/*HL_VISITOR*/
  /* ---------- start ---------- */

  function noEdit() {
    say("");
    dead = true;
    [ui.review, ui.hundo, ui.more, ui.status].forEach(function (b) { b.hidden = true; });
    ui.exit.hidden = false;
    line.wrap.hidden = true;
    ui.count.hidden = false;
    ui.countText.textContent = "This page can't be edited here.";
    ui.changesBtn.hidden = true;
  }
  /* The page's own scripts hydrate it after load; changing its text or adding to the body before they finish makes React
     throw the page away. React marks each node it has hydrated with a __reactFiber key, so wait for that. */
  function hydrated(node) {
    return Object.keys(node).some(function (k) { return k.indexOf("__reactFiber") === 0; });
  }
  function everyNodeHydrated() {
    var nodes = document.querySelectorAll("[data-hl-b],[data-hl-f]");
    if (nodes.length === 0) {
      var main = document.querySelector("main");
      return !main || hydrated(main);
    }
    return Array.prototype.every.call(nodes, hydrated);
  }
  function afterHydration(go, tries) {
    if (document.readyState !== "complete") {
      window.addEventListener("load", function () { afterHydration(go, 0); }, { once: true });
      return;
    }
    if (everyNodeHydrated() || tries > 100) go();
    else window.setTimeout(function () { afterHydration(go, tries + 1); }, 100);
  }
  function start() {
    buildUi();
    var keys = docKeys();
    /* A page with no page file and no documents is asked about anyway: a draft new page is served the 404 page. */
    var bare = !pageEl && keys.length === 0;
    api("GET", "/owner/edit/state?path=" + encodeURIComponent(pagePath) + (keys.length ? "&docs=" + encodeURIComponent(keys.join(",")) : "")).then(function (res) {
      if (!res.ok) {
        if (bare) noEdit();
        else say(res.message);
        return null;
      }
      ingest(res);
      if (!res.page && (!res.docs || res.docs.length === 0)) { noEdit(); return null; }
      /* The ask box works on a page file's sections; a page with none (a post) has nothing to aim it at. */
      if (!res.page) { noAskHere = true; ui.slot.hidden = true; }
      return (res.layout ? loadPieces() : Promise.resolve([])).then(function () { begin(res); });
    }).catch(function (err) {
      if (bare) noEdit();
      else failed(err);
    });
  }
  function begin(res) {
    if (res.newPage && showNewPage(res.newPage)) { noAskHere = true; ui.slot.hidden = true; }
    applyLayout();
    applyLists();
    collect();
    paintAll();
    update();
    var note = null;
    try { note = sessionStorage.getItem("hl-edit-note"); sessionStorage.removeItem("hl-edit-note"); } catch (e) { note = null; }
    var done = res.publishedDone;
    if (done && done.state === "live") celebrate();
    else {
      if (done) note = endedWords(done);
      if (note) say(note, !done);
    }
    if (res.draft.published || stoppedLine()) { watching = !!res.draft.published; startPolling(); poll(); }
    showFirstHint();
    var wanted = null;
    try { wanted = JSON.parse(sessionStorage.getItem("hl-edit-show") || "null"); sessionStorage.removeItem("hl-edit-show"); } catch (e) { wanted = null; }
    if (wanted && wanted.path === pagePath) window.setTimeout(function () { showRow({ href: pagePath, target: wanted.target, near: wanted.near }); }, 50);
    window.setTimeout(tourResume, 250);
  }
  afterHydration(start, 0);
})();
`;

/**
 * The template above with everything put in at its marker: the shared rules (shared.generated.ts), the free-command matcher
 * (free-commands.ts) and the layers (layers/index.ts), each layer followed by its twin when the demo passes its own. Only the ask
 * marker is left, for the ask box or the demo's base layer (ASK_MARKER). An empty layer leaves nothing behind.
 */
export function editScript(twins: Readonly<Partial<Record<LayerMarker, string>>> = {}): string {
  const put = (script: string, marker: string, code: string): string => script.replace(`${marker}\n`, () => (code === "" ? "" : `${code}\n`));
  const base = put(RAW_SCRIPT, "/*HL_SHARED*/", SHARED_SCRIPT).replace("/*HL_FREE*/\n", () => FREE_SCRIPT);
  return LAYERS.reduce((script, [marker, code]) => put(script, marker, [code, twins[marker] ?? ""].filter((part) => part !== "").join("\n")), base);
}

/** The owner's editor script. */
export const EDIT_SCRIPT = editScript();

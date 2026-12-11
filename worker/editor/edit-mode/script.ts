// The Edit mode script, served at /owner/edit/editor.js after a one-line boot (`var HL_EDIT_BOOT = {...};`: the owner page's
// colors, whether uploads are on, the photo size limit). The site's inline loader adds it only when the hl_edit cookie is set.
// Plain ES2020, no libraries, no inline handlers. Every node is made with createElement and textContent; owner or server
// text is never assigned as HTML. The bar and dialogs live in a shadow root, so the site's CSS cannot change them.
// Keep this file free of backticks and dollar-brace: it is one raw template string.

export const EDIT_SCRIPT = String.raw`"use strict";
(function () {
  if (window.__hlEditLoaded) return;
  window.__hlEditLoaded = true;
  var BOOT = HL_EDIT_BOOT;
  var HEX = /^#[0-9a-fA-F]{3,8}$/;
  function color(key, fallback) {
    var v = BOOT.colors && BOOT.colors[key];
    return typeof v === "string" && HEX.test(v) ? v : fallback;
  }
  var C = { white: color("white", "#ffffff"), ink: color("ink", "#1c1917"), ink2: color("ink2", "#44403c"), silver: color("silver", "#f5f5f4"), line: color("line", "#d6d3d1"), green: color("green", "#1e4fa3"), greenDeep: color("greenDeep", "#173b7a"), rust: color("rust", "#9a3412"), tint: color("tint", "#e8eefa") };
  var FOCUS = [["center", "Middle"], ["top", "Top"], ["bottom", "Bottom"], ["left", "Left"], ["right", "Right"]];
  var STATUS = { "checking": "checking", "stuck": "stuck", "going live": "going live", "live": "live", "stopped": "stopped" };
  var pageEl = document.querySelector("[data-hl-page]");
  /* A page with no page file (a post, for one) has no data-hl-page; its address stands in, and only documents on it can be edited. */
  var pagePath = pageEl ? pageEl.getAttribute("data-hl-page") : location.pathname;
  var EMPTY_LINE = "This line will be removed";
  var noAskHere = false;
  var st = null;
  var slots = [];
  var edits = {};
  var pubs = {};
  var showBefore = false;
  var session = null;
  var watching = false;
  var timer = null;
  var openDialogs = 0;
  var pendingReload = false;
  var NETWORK = "Couldn't reach the site. Check your connection and try again.";
  var LIMIT = "That's the most this text can hold.";
  var ui = {};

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

  function isSignin(err) {
    return !!err && err.message === "signin";
  }
  /* A reply that is not JSON is Access's sign-in page; a fetch that throws is the network. */
  function failed(err, report) {
    if (isSignin(err)) signedOut();
    else (report || say)(NETWORK);
  }
  /* Reloading throws away an open edit or dialog, so it waits until both are closed. */
  function reloadSoon() {
    if (session || openDialogs > 0) { pendingReload = true; return; }
    location.reload();
  }
  function afterClose() {
    if (pendingReload && !session && openDialogs === 0) location.reload();
  }
  function api(method, url, body) {
    var init = { method: method, credentials: "same-origin", headers: { accept: "application/json" } };
    if (method === "POST") {
      init.headers["content-type"] = "application/json";
      init.body = JSON.stringify(body || {});
    }
    return fetch(url, init).then(function (response) {
      if ((response.headers.get("content-type") || "").indexOf("application/json") < 0) throw new Error("signin");
      return response.json();
    });
  }

  /* ---------- text: ** runs are bold ---------- */

  function renderText(node, raw) {
    clear(node);
    var parts = String(raw).split("**");
    if (parts.length % 2 === 0) {
      node.appendChild(document.createTextNode(raw));
      return;
    }
    parts.forEach(function (part, i) {
      if (part === "") return;
      if (i % 2 === 1) node.appendChild(el("strong", "", part));
      else node.appendChild(document.createTextNode(part));
    });
  }
  function offsets(node) {
    var sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return null;
    var r = sel.getRangeAt(0);
    if (!node.contains(r.startContainer) || !node.contains(r.endContainer)) return null;
    var pre = r.cloneRange();
    pre.selectNodeContents(node);
    pre.setEnd(r.startContainer, r.startOffset);
    var start = pre.toString().length;
    return { start: start, end: start + r.toString().length };
  }
  function setOffsets(node, start, end) {
    var text = node.firstChild;
    var sel = window.getSelection();
    if (!text || !sel) return;
    var r = document.createRange();
    r.setStart(text, Math.min(start, text.length));
    r.setEnd(text, Math.min(end, text.length));
    sel.removeAllRanges();
    sel.addRange(r);
  }
  function readRaw(node) {
    return node.textContent.replace(/[\r\n]+/g, " ");
  }

  /* ---------- images ---------- */

  function previewUrl(src) {
    return src.indexOf("upload:") === 0 ? "/owner/uploads/" + src.slice(7) + "/preview" : src;
  }
  function restoreText(slot) {
    clear(slot.node);
    slot.orig.forEach(function (child) { slot.node.appendChild(child.cloneNode(true)); });
  }
  function paintImage(slot, value) {
    var img = slot.node.querySelector("img");
    if (!img) return;
    if (!slot.orig) slot.orig = { src: img.getAttribute("src"), srcset: img.getAttribute("srcset"), sizes: img.getAttribute("sizes"), alt: img.getAttribute("alt"), pos: img.style.objectPosition };
    var o = slot.orig;
    if (same(value, slot.field.value)) {
      [["src", o.src], ["srcset", o.srcset], ["sizes", o.sizes], ["alt", o.alt]].forEach(function (pair) {
        if (pair[1] === null) img.removeAttribute(pair[0]);
        else img.setAttribute(pair[0], pair[1]);
      });
      img.style.objectPosition = o.pos;
      return;
    }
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
  function mark(slot, kind) {
    var n = slot.node;
    if (kind) n.setAttribute("data-hl-changed", kind);
    else n.removeAttribute("data-hl-changed");
    var ids = (slot.field.kind === "text" ? "hl-edit-hint " : "") + (kind ? "hl-edit-" + kind : "");
    if (ids.trim()) n.setAttribute("aria-describedby", ids.trim());
    else n.removeAttribute("aria-describedby");
  }
  /* Only a slot whose shown value differs from the page's own text is rebuilt; going back to the original puts back the saved nodes. */
  function paint(slot) {
    if (session && session.slot === slot) return;
    var value = shown(slot);
    var changed = !same(value, slot.field.value);
    if (changed || slot.painted) {
      if (slot.field.kind === "text") {
        if (changed && value === "") {
          clear(slot.node);
          slot.node.textContent = EMPTY_LINE;
        } else if (changed) renderText(slot.node, visible(slot, value));
        else restoreText(slot);
        if (changed && value === "") slot.node.setAttribute("data-hl-empty", "");
        else slot.node.removeAttribute("data-hl-empty");
      } else paintImage(slot, value);
      slot.painted = changed;
    }
    mark(slot, edits[slot.full] ? "draft" : pubs[slot.full] ? "publishing" : "");
  }
  function beforeOf(slot) {
    if (edits[slot.full]) return edits[slot.full].before;
    return pubs[slot.full] ? pubs[slot.full].value : slot.field.value;
  }
  /* A field can show in two places on one page (the phone in the footer and in a business details section): paint both. */
  function paintSame(slot) {
    slots.forEach(function (s) { if (s.full === slot.full) paint(s); });
  }
  function paintAll() {
    slots.forEach(paint);
    layoutPhotoButtons();
  }

  function addSlot(node, field, full, target, ptr) {
    var slot = { node: node, field: field, full: full, target: target, ptr: ptr, orig: null, button: null, painted: false, arrow: field.kind === "text" ? node.getAttribute("data-hl-arrow") || "" : "" };
    if (field.kind === "text") slot.orig = Array.prototype.map.call(node.childNodes, function (child) { return child.cloneNode(true); });
    slots.push(slot);
    if (field.kind === "text") makeEditable(slot);
    else makePhotoButton(slot);
  }
  /* A field inside a [data-hl-doc] belongs to that document (header and footer included); any other belongs to its block on the page. */
  function collect() {
    slots = slots.filter(function (s) {
      if (s.node.isConnected) return true;
      if (s.button) s.button.remove();
      return false;
    });
    var have = slots.map(function (s) { return s.node; });
    var byKey = {};
    if (st.page) {
      st.page.blocks.forEach(function (b) {
        b.fields.forEach(function (f) { byKey[b.index + "|" + b.type + "|" + f.pointer] = f; });
      });
    }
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
      if (index.charAt(0) === "@" && field.kind === "text" && typeof field.value === "string" && field.value !== "") {
        var arrow = node.getAttribute("data-hl-arrow") || "";
        renderText(node, arrow ? field.value.slice(0, -1).trimEnd() : field.value);
      }
      var full = "/blocks/" + index + "/content" + pointer;
      addSlot(node, field, full, pagePath, full);
    });
  }
  function docKeys() {
    var seen = {};
    var keys = [];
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
  function ingest(res) {
    if (st) ["docs", "layout", "newPage", "newPages"].forEach(function (k) { if (res[k] === undefined) res[k] = st[k]; });
    st = res;
    edits = {};
    pubs = {};
    var known = {};
    (res.docs || []).forEach(function (d) { known[d.key] = true; });
    res.draft.edits.forEach(function (e) { var k = editKey(e, known); if (k !== null) edits[k] = e; });
    if (res.draft.published) res.draft.published.edits.forEach(function (e) { var k = editKey(e, known); if (k !== null) pubs[k] = e; });
  }

  /* ---------- the bar and the shadow root ---------- */

  function css() {
    var btn = "button{font:600 16px/1.2 system-ui,sans-serif;min-height:44px;min-width:44px;padding:8px 14px;border-radius:8px;border:1px solid " + C.ink2 + ";background:" + C.white + ";color:" + C.ink + ";cursor:pointer}";
    return [
      "*{box-sizing:border-box}",
      btn,
      "button.primary{background:" + C.green + ";border-color:" + C.green + ";color:" + C.white + "}",
      "button.primary:hover{background:" + C.greenDeep + "}",
      "button[aria-pressed=true]{background:" + C.ink + ";color:" + C.white + "}",
      "button:disabled{opacity:.6;cursor:default}",
      "button:focus-visible,input:focus-visible,textarea:focus-visible,summary:focus-visible{outline:3px solid " + C.rust + ";outline-offset:2px}",
      "[hidden]{display:none!important}",
      ".sr,.err:empty{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}",
      ".bar{position:fixed;left:0;right:0;bottom:0;z-index:2147483000;max-height:50vh;overflow:auto;background:" + C.white + ";color:" + C.ink + ";border-top:2px solid " + C.green + ";padding:8px 12px calc(8px + env(safe-area-inset-bottom));font:16px/1.4 system-ui,sans-serif}",
      ".title:focus{outline:none}",
      ".row{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px}",
      ".grow{flex:1 1 12rem;min-width:0}",
      ".title{font-weight:700}",
      ".note{color:" + C.ink2 + "}",
      ".err{color:" + C.rust + ";font-weight:600;margin:6px 0 0}",
      ".err.note{color:" + C.ink + "}",
      ".tb{position:absolute;width:max-content;z-index:2147482999;display:flex;flex-wrap:wrap;align-items:center;gap:8px;max-width:calc(100vw - 16px);background:" + C.white + ";color:" + C.ink + ";border:2px solid " + C.green + ";border-radius:10px;padding:8px;font:16px/1.4 system-ui,sans-serif;box-shadow:0 2px 10px rgba(0,0,0,.25)}",
      ".tb.dock{position:fixed;left:8px;right:8px;width:auto}",
      ".tb .err{flex:1 1 100%;margin:0}",
      ".photo{position:absolute;z-index:2147482998}",
      "dialog{max-width:min(40rem,calc(100vw - 24px));width:100%;border:2px solid " + C.green + ";border-radius:12px;padding:20px;background:" + C.white + ";color:" + C.ink + ";font:16px/1.5 system-ui,sans-serif}",
      "dialog::backdrop{background:rgba(0,0,0,.5)}",
      "h2{font-size:1.25rem;margin:0 0 12px}",
      "pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:50vh;overflow:auto;background:" + C.silver + ";border:1px solid " + C.line + ";padding:12px;border-radius:8px;font:14px/1.5 ui-monospace,monospace}",
      "textarea{width:100%;min-height:5rem;font:inherit;padding:8px;border:1px solid " + C.ink2 + ";border-radius:8px}",
      "fieldset{border:1px solid " + C.line + ";border-radius:8px;margin:12px 0;padding:8px 12px}",
      "label.opt{display:inline-flex;align-items:center;gap:6px;min-height:44px;margin-right:12px}",
      "input[type=radio]{width:20px;height:20px}",
      "img.prev{display:block;max-width:100%;max-height:14rem;border-radius:8px;margin-bottom:12px}",
      ".help{color:" + C.ink2 + ";font-size:.9375rem;margin:4px 0}",
      ".acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}",
      "button[aria-disabled=true]{opacity:.6;cursor:default}",
      "a{color:" + C.green + ";display:inline-flex;align-items:center;min-height:44px;padding:0 6px;font-weight:600}",
      "label.fld{display:block;font-weight:600;margin:12px 0 4px}",
      "input[type=text]{width:100%;min-height:44px;font:inherit;padding:8px;border:1px solid " + C.ink2 + ";border-radius:8px}",
      "input[type=checkbox]{width:20px;height:20px}",
      "dialog{max-height:calc(100vh - 24px);overflow:auto}",
      ".sbar{background:" + C.silver + ";color:" + C.ink + ";border:2px solid " + C.line + ";border-radius:10px;margin:8px 12px;padding:8px 12px;font:16px/1.4 system-ui,sans-serif}",
      ".sbar.fresh{border-style:dashed;border-color:" + C.green + "}",
      ".sbar.gone{border-style:dashed;border-color:" + C.rust + "}",
      ".lab{font-weight:700}",
      ".lab:focus{outline:3px solid " + C.rust + ";outline-offset:2px}",
      ".tag{color:" + C.ink2 + ";font-weight:600}",
      ".why{margin:4px 0 0;font-size:.9375rem;color:" + C.ink2 + "}",
      ".addrow{margin:8px 12px}",
      ".picks{list-style:none;margin:0;padding:0;display:grid;gap:12px}",
      "button.pick{display:grid;gap:6px;width:100%;text-align:left;padding:10px;font-weight:400}",
      ".ptitle{font-weight:700}",
      ".pdesc{color:" + C.ink2 + "}",
      ".pic{display:block;position:relative;overflow:hidden;height:150px;border:1px solid " + C.line + ";border-radius:6px;background:" + C.white + "}",
      "nav.pages{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:6px}",
      "@media (prefers-reduced-motion: reduce){*{animation:none!important;transition:none!important}}"
    ].join("\n");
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
      "[data-hl-f][data-hl-editable]:hover,[data-hl-f][data-hl-editable]:focus-visible{outline:2px dashed " + C.green + ";outline-offset:3px;box-shadow:0 0 0 6px rgba(255,255,255,.9)}" +
      "[data-hl-f][data-hl-editable]:focus-visible{outline-style:solid;outline-width:3px}" +
      "[data-hl-f][data-hl-changed]{outline:2px dashed " + C.rust + ";outline-offset:3px;box-shadow:0 0 0 6px rgba(255,255,255,.9)}" +
      "[data-hl-f][data-hl-editing]{outline:3px solid " + C.green + ";outline-offset:3px;box-shadow:0 0 0 6px rgba(255,255,255,.9)}" +
      "[data-hl-f][data-hl-empty]{font-style:italic}" +
      "[data-hl-f][data-hl-editing]:empty{display:block;min-height:1.5em;min-width:3em}" +
      "[data-hl-sect=removed]{display:none!important}" +
      "[data-hl-sect=new]::after,[data-hl-sect=moved]::after{content:'';position:absolute;inset:0;z-index:2;pointer-events:none;border:3px dashed " + C.green + ";box-shadow:inset 0 0 0 1px " + C.white + "}" +
      "[data-hl-sect=moved]::after{border-style:dotted}";
    document.head.appendChild(style);
    var hints = el("div", "");
    hints.hidden = true;
    [["hl-edit-hint", "Press Enter to change this text"], ["hl-edit-draft", "Unpublished change"], ["hl-edit-publishing", "Change being published"]].forEach(function (pair) {
      var d = el("div", "", pair[1]);
      d.id = pair[0];
      hints.appendChild(d);
    });
    var mirror = el("div", "");
    mirror.id = "hl-edit-err";
    hints.appendChild(mirror);
    ui.mirror = mirror;
    document.body.appendChild(hints);

    var host = el("div", "");
    host.id = "hl-edit-host";
    host.style.cssText = "position:absolute;top:0;left:0;width:0;height:0";
    ui.host = host;
    ui.root = host.attachShadow({ mode: "open" });
    ui.root.appendChild(el("style", "", css()));
    ui.photos = el("div", "");
    ui.root.appendChild(ui.photos);

    var bar = el("div", "bar");
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "Edit mode");
    var row = el("div", "row");
    ui.heading = el("span", "title", "Editing");
    ui.heading.setAttribute("tabindex", "-1");
    row.appendChild(ui.heading);
    ui.count = el("span", "note");
    ui.count.setAttribute("aria-live", "polite");
    row.appendChild(ui.count);
    ui.status = el("span", "note");
    ui.status.setAttribute("aria-live", "polite");
    row.appendChild(ui.status);
    ui.slot = el("div", "slot grow");
    row.appendChild(ui.slot);
    ui.toggle = button("Show before", "", toggleBefore);
    ui.toggle.setAttribute("aria-pressed", "false");
    ui.review = button("Review and publish", "primary", reviewDraft);
    ui.discard = button("Discard", "", askDiscard);
    ui.undo = button("Undo last change", "", undoLast);
    ui.exit = button("Exit", "", exitEdit);
    ui.newPage = button("New page", "", openNewPageDialog);
    [ui.toggle, ui.undo, ui.discard, ui.newPage, ui.review, ui.exit].forEach(function (b) { row.appendChild(b); });
    bar.appendChild(row);
    ui.pages = el("nav", "pages");
    ui.pages.setAttribute("aria-label", "Your new pages");
    ui.pages.hidden = true;
    bar.appendChild(ui.pages);
    ui.alert = el("p", "err");
    ui.alert.setAttribute("role", "alert");
    bar.appendChild(ui.alert);
    ui.sr = el("div", "sr");
    ui.sr.setAttribute("aria-live", "polite");
    bar.appendChild(ui.sr);
    ui.bar = bar;
    ui.root.appendChild(bar);
    document.body.appendChild(host);
    ui.basePad = parseFloat(window.getComputedStyle(document.body).paddingBottom) || 0;
    fitBody();
    if (window.ResizeObserver) new ResizeObserver(function () { fitBody(); layoutPhotoButtons(); }).observe(document.body);
    window.addEventListener("resize", function () { fitBody(); layoutPhotoButtons(); placeToolbar(); });
    document.addEventListener("click", guardClicks, true);
    window.addEventListener("popstate", function () { location.reload(); });
  }
  /* The page keeps clear of the bar (and of a toolbar docked above it), and a field scrolled into view stops above both. */
  function fitBody() {
    var bar = ui.bar.offsetHeight;
    var dock = ui.tb && ui.tb.classList.contains("dock") ? ui.tb.offsetHeight + 16 : 0;
    document.body.style.paddingBottom = ui.basePad + bar + "px";
    document.documentElement.style.scrollPaddingBottom = bar + dock + "px";
  }

  /* A refusal is in the warning color; good news (published, live) is in the text color, so it never reads as a failure. */
  function say(text, good) {
    ui.alert.className = good ? "err note" : "err";
    ui.alert.textContent = text || "";
    if (text) fitBody();
  }
  function signedOut() {
    clear(ui.alert);
    ui.alert.appendChild(document.createTextNode("Your sign-in may have ended. "));
    var a = el("a", "", "Open /owner/edit again.");
    a.setAttribute("href", "/owner/edit?to=" + encodeURIComponent(location.pathname));
    ui.alert.appendChild(a);
    fitBody();
  }
  function statusText() {
    var ch = st && st.change;
    if (!ch || !(watching || (st.draft && st.draft.published))) return "";
    var word = STATUS[ch.state] || "waiting";
    return "Change " + ch.change + ": " + word;
  }
  function update() {
    var n = st ? st.draft.count : 0;
    ui.count.textContent = n === 0 ? "No unpublished changes" : plural(n, "unpublished change");
    ui.review.disabled = n === 0 || !!session;
    ui.discard.hidden = n === 0;
    ui.toggle.hidden = Object.keys(edits).length + Object.keys(pubs).length === 0;
    ui.undo.hidden = !(st && n === 0 && st.undoable);
    ui.status.textContent = statusText();
    ui.newPage.disabled = !!session || lay.frozen;
    drawNewPages();
    fitBody();
  }

  function toggleBefore() {
    showBefore = !showBefore;
    ui.toggle.setAttribute("aria-pressed", String(showBefore));
    paintAll();
  }

  /* ---------- editing text ---------- */

  function makeEditable(slot) {
    var node = slot.node;
    node.setAttribute("data-hl-editable", "");
    node.setAttribute("tabindex", "0");
    node.setAttribute("aria-describedby", "hl-edit-hint");
    node.addEventListener("keydown", function (e) {
      if (!session || session.slot !== slot) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          startEdit(slot);
        }
        return;
      }
      if (e.key === "Enter") { e.preventDefault(); finishEdit(true); }
      else if (e.key === "Escape") { e.preventDefault(); finishEdit(false); }
      else if (e.key === "Tab" && !e.shiftKey && ui.tbBold) { e.preventDefault(); ui.tbBold.focus(); }
      else if ((e.ctrlKey || e.metaKey) && (e.key === "b" || e.key === "B")) { e.preventDefault(); makeBold(); }
    });
    node.addEventListener("beforeinput", function (e) {
      if (!session || session.slot !== slot) return;
      var type = e.inputType || "";
      if (type === "insertParagraph" || type === "insertLineBreak") { e.preventDefault(); return; }
      if (type.indexOf("insert") !== 0) return;
      var o = offsets(node) || { start: 0, end: 0 };
      var add = typeof e.data === "string" ? e.data : "";
      if (node.textContent.length - (o.end - o.start) + add.length > room(slot)) { e.preventDefault(); atLimit(); }
    });
    node.addEventListener("input", function () {
      if (!session || session.slot !== slot) return;
      if (session.limitShown) { session.limitShown = false; toolbarError(""); }
      updateCounter();
    });
    node.addEventListener("drop", function (e) { if (session) e.preventDefault(); });
    node.addEventListener("paste", function (e) {
      if (!session || session.slot !== slot) return;
      e.preventDefault();
      var text = ((e.clipboardData && e.clipboardData.getData("text/plain")) || "").replace(/\s+/g, " ");
      var o = offsets(node) || { start: node.textContent.length, end: node.textContent.length };
      var whole = node.textContent;
      var free = room(slot) - (whole.length - (o.end - o.start));
      if (free <= 0) { atLimit(); return; }
      if (text.length > free) atLimit();
      text = text.slice(0, free);
      node.textContent = whole.slice(0, o.start) + text + whole.slice(o.end);
      setOffsets(node, o.start + text.length, o.start + text.length);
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
  function guardClicks(e) {
    var target = e.target;
    if (!target || !target.closest) return;
    var node = target.closest("[data-hl-f][data-hl-editable]");
    if (!node) { fullNavigation(e, target.closest("a[href]")); return; }
    e.preventDefault();
    var slot = slots.filter(function (s) { return s.node === node; })[0];
    if (!slot) return;
    if (session) {
      if (session.slot !== slot) session.slot.node.focus();
      return;
    }
    e.stopPropagation();
    startEdit(slot);
  }

  function startEdit(slot) {
    if (session) return;
    if (showBefore) toggleBefore();
    var raw = visible(slot, shown(slot));
    session = { slot: slot, raw: raw, saving: false, level: 0, limitShown: false };
    var node = slot.node;
    slot.painted = true;
    node.textContent = raw;
    node.removeAttribute("data-hl-empty");
    node.setAttribute("data-hl-editing", "");
    node.setAttribute("contenteditable", "plaintext-only");
    if (node.contentEditable !== "plaintext-only") node.setAttribute("contenteditable", "true");
    if (/^(DIV|P|SPAN)$/.test(node.tagName)) node.setAttribute("role", "textbox");
    node.setAttribute("aria-label", slot.field.label);
    node.removeAttribute("aria-describedby");
    node.scrollIntoView({ block: "center" });
    node.focus({ preventScroll: true });
    var r = document.createRange();
    r.selectNodeContents(node);
    r.collapse(false);
    var sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(r);
    openToolbar();
    update();
  }
  function endEdit() {
    if (!session) return;
    var slot = session.slot;
    var node = slot.node;
    session = null;
    node.removeAttribute("contenteditable");
    node.removeAttribute("role");
    node.removeAttribute("aria-label");
    node.removeAttribute("aria-invalid");
    node.removeAttribute("data-hl-editing");
    paintSame(slot);
    closeToolbar();
    update();
    node.focus({ preventScroll: true });
    afterClose();
  }
  function finishEdit(save) {
    if (!session || session.saving) return;
    var slot = session.slot;
    var field = slot.field;
    if (!save) { endEdit(); return; }
    var raw = readRaw(slot.node);
    if (raw === session.raw) { endEdit(); return; }
    var blank = raw.replace(/\s/g, "") === "";
    if (blank && field.required) { toolbarError("This needs some text."); return; }
    if (!blank && raw.length < field.min) { toolbarError("Use at least " + plural(field.min, "character") + "."); return; }
    toolbarError("");
    var posted = blank ? "" : slot.arrow ? raw.trimEnd() + " " + slot.arrow : raw;
    session.saving = true;
    api("POST", "/owner/edit/draft", { page: slot.target, pointer: slot.ptr, value: posted }).then(function (res) {
      session.saving = false;
      if (!res.ok) { toolbarError(words(res.problems, res.message)); return; }
      var before = beforeOf(slot);
      if (same(posted, before)) delete edits[slot.full];
      else edits[slot.full] = { page: slot.target, pointer: slot.ptr, value: posted, before: before, label: field.label };
      st.draft.count = res.count;
      endEdit();
    }).catch(function (err) {
      if (session) session.saving = false;
      failed(err, toolbarError);
    });
  }
  function makeBold() {
    if (!session) return;
    var node = session.slot.node;
    var o = offsets(node) || session.sel || { start: node.textContent.length, end: node.textContent.length };
    var text = node.textContent;
    var picked = text.slice(o.start, o.end);
    var next = text.slice(0, o.start) + "**" + picked + "**" + text.slice(o.end);
    if (next.length > room(session.slot)) { toolbarError("There is no room for bold marks in this text."); return; }
    toolbarError("");
    node.textContent = next;
    node.focus();
    setOffsets(node, o.start + 2, o.start + 2 + picked.length);
    updateCounter();
  }

  /* ---------- the floating toolbar ---------- */

  function openToolbar() {
    var tb = el("div", "tb");
    tb.setAttribute("role", "region");
    tb.setAttribute("aria-label", "Edit text");
    ui.counter = el("span", "note");
    ui.tbErr = el("p", "err");
    ui.tbErr.setAttribute("role", "alert");
    ui.tbBold = button("Bold", "", makeBold);
    tb.appendChild(ui.counter);
    tb.appendChild(ui.tbBold);
    tb.appendChild(button("Done", "primary", function () { finishEdit(true); }));
    tb.appendChild(button("Cancel", "", function () { finishEdit(false); }));
    tb.appendChild(ui.tbErr);
    tb.addEventListener("mousedown", function (e) { if (e.target.tagName === "BUTTON") e.preventDefault(); });
    tb.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { e.preventDefault(); finishEdit(false); }
      else if (e.key === "Tab" && e.shiftKey && e.target === ui.tbBold && session) { e.preventDefault(); session.slot.node.focus({ preventScroll: true }); }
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
      node.setAttribute("aria-describedby", "hl-edit-err");
    } else {
      node.removeAttribute("aria-invalid");
      node.removeAttribute("aria-describedby");
    }
    placeToolbar();
  }
  function atLimit() {
    if (!session) return;
    session.limitShown = true;
    toolbarError(LIMIT);
  }
  function announce(text) {
    ui.sr.textContent = "";
    ui.sr.textContent = text;
  }
  function updateCounter() {
    if (!session || !ui.counter) return;
    var max = room(session.slot);
    var n = session.slot.node.textContent.length;
    ui.counter.textContent = n >= max * 0.8 ? n + " of " + max : "";
    var level = n >= max ? 2 : n >= max * 0.8 ? 1 : 0;
    if (level > session.level) announce(level === 2 ? LIMIT : n + " of " + max + " characters.");
    session.level = level;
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

  /* ---------- dialogs ---------- */

  function dialog(title, body, buttons) {
    var d = el("dialog", "");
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
      (target || (usable ? back : ui.heading)).focus();
      if (ctl.then) ctl.then();
      afterClose();
    });
    ui.root.appendChild(d);
    openDialogs += 1;
    d.showModal();
    buttons.forEach(function (spec, i) { if (spec.first) ctl.buttons[i].focus(); });
    return ctl;
  }

  function openReview(res, intro) {
    var list = el("pre", "", res.changeList);
    /* A long list scrolls, so it takes focus to be scrolled with the keyboard. */
    list.setAttribute("tabindex", "0");
    list.setAttribute("aria-label", "The change list");
    dialog("Review your changes", [el("p", "", intro), list], [
      { label: "Publish", cls: "primary", run: function (ctl) { publish(res.proposal, ctl); } },
      { label: "Keep editing", cls: "", run: function (ctl) { ctl.close(); } }
    ]);
  }
  function reviewDraft() {
    say("");
    if (showBefore) toggleBefore();
    api("POST", "/owner/edit/review").then(function (res) {
      if (!res.ok) { say(words(res.problems, res.message)); return; }
      openReview(res, res.summary + ". Nothing is live until you publish.");
    }).catch(function (err) { failed(err); });
  }
  function undoLast() {
    say("");
    api("POST", "/owner/edit/undo").then(function (res) {
      if (!res.ok) { say(res.message); return; }
      openReview(res, res.message);
    }).catch(function (err) { failed(err); });
  }
  function publish(id, ctl) {
    ctl.busy(true);
    ctl.error("");
    api("POST", "/owner/edit/publish", { proposal: id }).then(function (res) {
      ctl.busy(false);
      if (!res.ok) { ctl.error(res.message || "That could not be published."); return; }
      ctl.close();
      var sectionsMoved = layoutChanged();
      var moved = st.draft.count > 0;
      if (moved) {
        Object.keys(edits).forEach(function (k) { pubs[k] = edits[k]; });
        edits = {};
        st.draft = { edits: [], count: 0, review: null, published: { change: res.change, edits: Object.keys(pubs).map(function (k) { return pubs[k]; }) } };
      }
      st.change = { change: res.change, state: "checking", title: "" };
      st.undoable = true;
      watching = true;
      if (sectionsMoved) { lay.frozen = true; lay.published = true; applyLayout(); }
      paintAll();
      update();
      say(res.message, true);
      startPolling();
    }).catch(function (err) {
      ctl.busy(false);
      if (isSignin(err)) { ctl.close(); signedOut(); } else ctl.error(NETWORK);
    });
  }

  function askDiscard() {
    var n = st.draft.count;
    dialog("Discard changes?", [el("p", "", "Discard " + plural(n, "unpublished change") + "? This can't be undone.")], [
      { label: "Discard", cls: "primary", run: function (ctl) {
        ctl.busy(true);
        api("POST", "/owner/edit/discard").then(function () { location.reload(); }).catch(function (err) {
          ctl.busy(false);
          if (isSignin(err)) { ctl.close(); signedOut(); } else ctl.error(NETWORK);
        });
      } },
      { label: "Keep them", cls: "", first: true, run: function (ctl) { ctl.close(); } }
    ]);
  }
  function exitEdit() {
    document.cookie = "hl_edit=; Path=/; Max-Age=0; Secure; SameSite=Lax";
    location.reload();
  }

  /* ---------- watching a published change ---------- */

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
      res.page = st.page;
      ingest(res);
      var done = res.publishedDone;
      var ch = res.change;
      if (!done && ch && watching && !keepPub && (ch.state === "live" || ch.state === "stopped" || ch.state === "stuck")) done = { change: ch.change, state: ch.state };
      if (done) {
        stopPolling();
        watching = false;
        if (done.state === "live") {
          try { sessionStorage.setItem("hl-edit-note", "Change " + done.change + " is live."); } catch (e) { /* no storage */ }
          reloadSoon();
          return;
        }
        var ended = "Change " + done.change + " " + (STATUS[done.state] || "ended") + ". It did not go live, so the page is back to how visitors see it.";
        if (lay.published) {
          try { sessionStorage.setItem("hl-edit-note", ended); } catch (e) { /* no storage */ }
          reloadSoon();
          return;
        }
        say(ended);
      }
      paintAll();
      update();
    }).catch(function (err) { if (isSignin(err)) signedOut(); });
  }

  /* ---------- photos ---------- */

  function makePhotoButton(slot) {
    var b = button("Change photo", "photo", function () { openPhoto(slot); });
    b.setAttribute("aria-label", "Change photo: " + slot.field.label);
    slot.button = b;
    ui.photos.appendChild(b);
  }
  function layoutPhotoButtons() {
    var origin = ui.host.getBoundingClientRect();
    var photos = slots.filter(function (slot) { return slot.button; });
    var rects = photos.map(function (slot) { return slot.node.getBoundingClientRect(); });
    photos.forEach(function (slot, i) {
      var r = rects[i];
      slot.button.hidden = r.width < 8 || r.height < 8;
      slot.button.style.top = r.top - origin.top + 8 + "px";
      slot.button.style.left = r.left - origin.left + 8 + "px";
    });
  }
  function megabytes(bytes) {
    return Math.round(bytes / 100000) / 10 + " MB";
  }
  function openPhoto(slot) {
    if (session) return;
    var current = shown(slot);
    var chosen = { id: null };
    var prev = el("img", "prev");
    prev.setAttribute("alt", "");
    prev.setAttribute("src", previewUrl(current.src));
    var note = el("p", "help");
    note.setAttribute("aria-live", "polite");
    var body = [prev];
    var input = null;
    if (BOOT.uploadsOn) {
      var pick = el("label", "", "Choose a photo");
      pick.style.display = "block";
      pick.style.fontWeight = "600";
      input = el("input", "");
      input.setAttribute("type", "file");
      input.setAttribute("accept", "image/*");
      pick.appendChild(el("br", ""));
      pick.appendChild(input);
      body.push(pick);
    } else {
      body.push(el("p", "help", "Photo uploads aren't set up on this site yet."));
    }
    body.push(note);
    var altLabel = el("label", "", "Describe the photo");
    altLabel.style.fontWeight = "600";
    altLabel.style.display = "block";
    altLabel.style.marginTop = "12px";
    var alt = el("textarea", "");
    alt.setAttribute("maxlength", String(slot.field.altMax));
    alt.setAttribute("aria-describedby", "hl-alt-help");
    alt.setAttribute("data-base", "hl-alt-help");
    alt.value = current.alt;
    altLabel.appendChild(alt);
    var help = el("p", "help", "Say what the photo shows, for people who can't see it.");
    help.id = "hl-alt-help";
    var altCount = el("p", "help");
    function countAlt() { altCount.textContent = alt.value.length + " of " + slot.field.altMax; }
    alt.addEventListener("input", countAlt);
    countAlt();
    body.push(altLabel, help, altCount);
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
    body.push(fs);
    var ctl = dialog("Change photo", body, [
      { label: "Save", cls: "primary", run: function (c) {
        var text = alt.value.trim();
        if (!text) { c.error("Describe the photo so people who can't see it know what it shows.", alt); alt.focus(); return; }
        var picked = fs.querySelector("input:checked");
        var value = { src: chosen.id ? "upload:" + chosen.id : current.src, alt: text, focus: picked ? picked.value : "center" };
        c.busy(true);
        api("POST", "/owner/edit/draft", { page: slot.target, pointer: slot.ptr, value: value }).then(function (res) {
          c.busy(false);
          if (!res.ok) { c.error(words(res.problems, res.message)); return; }
          var before = beforeOf(slot);
          var shownValue = { src: value.src, alt: value.alt };
          if (value.focus !== "center" || before.focus) shownValue.focus = value.focus;
          if (same(shownValue, before)) delete edits[slot.full];
          else edits[slot.full] = { page: slot.target, pointer: slot.ptr, value: shownValue, before: before, label: slot.field.label };
          st.draft.count = res.count;
          c.close();
          paintSame(slot);
          update();
        }).catch(function (err) {
          c.busy(false);
          if (isSignin(err)) { c.close(); signedOut(); } else c.error(NETWORK);
        });
      } },
      { label: "Cancel", cls: "", run: function (c) { c.close(); } }
    ]);
    if (input) {
      input.addEventListener("change", function () { upload(input, ctl, prev, note, chosen); });
    }
  }
  function upload(input, ctl, prev, note, chosen) {
    var file = input.files && input.files[0];
    if (!file) return;
    ctl.error("");
    if (file.size > BOOT.photoBytes) { ctl.error("That photo is too big. The most is " + megabytes(BOOT.photoBytes) + "."); return; }
    var form = new FormData();
    form.append("file", file);
    var xhr = new XMLHttpRequest();
    xhr.open("POST", "/owner/uploads");
    xhr.setRequestHeader("accept", "application/json");
    xhr.upload.onprogress = function (e) {
      if (e.lengthComputable) note.textContent = "Uploading " + Math.round((e.loaded / e.total) * 100) + "%";
    };
    note.textContent = "Uploading";
    ctl.busy(true);
    xhr.onload = function () {
      ctl.busy(false);
      var res = null;
      try { res = JSON.parse(xhr.responseText); } catch (e) { res = null; }
      if (!res) { note.textContent = ""; ctl.close(); signedOut(); return; }
      if (!res.ok || !res.upload) { note.textContent = ""; ctl.error(res.message || "That photo could not be added."); return; }
      chosen.id = res.upload.id;
      prev.setAttribute("src", "/owner/uploads/" + res.upload.id + "/preview");
      note.textContent = "Photo added.";
    };
    xhr.onerror = function () { ctl.busy(false); note.textContent = ""; ctl.error(NETWORK); };
    xhr.send(form);
  }

  /* ---------- sections: add, move and remove sections, and make a new page (edit mode build 4) ---------- */

  var RHYTHM = { hero: { full: "pt-18 pb-16", bottom: "pb-16" }, section: { full: "py-16 md:py-24", bottom: "pb-16 md:pb-24" }, compact: { full: "py-12 md:py-16", bottom: "pb-12 md:pb-16" } };
  var PADDING = ["pt-18", "pb-16", "py-16", "md:py-24", "md:pb-24", "py-12", "md:py-16", "pb-12", "md:pb-16"];
  var lay = { pieces: null, loading: null, wraps: {}, bars: {}, busy: false, frozen: false, published: false, sheet: null, newFocus: null, home: null, shell: null, inPlace: false };
  var LAYOUT_URL = "/owner/edit/layout";
  var NEW_PAGE_PROBLEM = "The new page could not be made.";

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
    return e.title || e.type;
  }
  function sectionNo(key) {
    var list = liveEntries();
    for (var i = 0; i < list.length; i++) if (list[i].key === key) return i + 1;
    return 0;
  }
  function layoutChanged() {
    var any = entries().some(function (e) { return e.isNew || e.removed || e.moved; });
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
  function newWrap(e) {
    var id = e.key.slice(1);
    if (lay.wraps[id]) return lay.wraps[id];
    var piece = pieceFor(e.type, e.variant);
    var node = piece ? pieceNode(piece) : null;
    if (!node) {
      node = el("div", "relative");
      node.setAttribute("data-block", e.type);
      node.style.padding = "32px 16px";
      node.appendChild(el("p", "", "This new section can't be shown here. It will appear when it is published."));
    }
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
    Object.keys(lay.bars).forEach(function (k) {
      var b = lay.bars[k];
      b.host.remove();
      if (b.addHost) b.addHost.remove();
    });
    lay.bars = {};
  }

  /* One bar above each section (move, remove) and one "add" button below it. A refused control stays focusable and says why. */
  function makeBar(e, no, total) {
    var h = barHost(e.key);
    var name = nameOf(e);
    var box = el("div", "sbar" + (e.removed ? " gone" : e.isNew ? " fresh" : ""));
    var text = e.removed ? "Section removed, not published: " + name : "Section " + no + " of " + total + ": " + name;
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", text);
    var top = el("div", "row");
    var label = el("div", "lab", text);
    label.setAttribute("tabindex", "-1");
    top.appendChild(label);
    if (lay.frozen) top.appendChild(el("span", "tag", "Being published"));
    else if (!e.removed && e.isNew) top.appendChild(el("span", "tag", "New section, not published"));
    else if (!e.removed && e.moved) top.appendChild(el("span", "tag", "Moved"));
    box.appendChild(top);
    var bar = { host: h.host, label: label, key: e.key };
    if (!lay.frozen) {
      var acts = el("div", "row");
      var reasons = el("div", "");
      var seq = 0;
      var act = function (words1, aria, reason, run) {
        var b = button(words1, "", null);
        b.setAttribute("aria-label", aria);
        if (reason) {
          seq += 1;
          var p = el("p", "why", words1 + ": " + reason);
          p.id = "why" + seq;
          reasons.appendChild(p);
          b.setAttribute("aria-disabled", "true");
          b.setAttribute("aria-describedby", p.id);
        }
        b.addEventListener("click", function () {
          if (reason) { announce(reason); return; }
          run();
        });
        acts.appendChild(b);
        return b;
      };
      if (e.removed) {
        bar.restore = act("Take back", "Take back: " + name, null, function () { restoreSection(e); });
      } else {
        bar.up = act("Move up", "Move up: " + name, e.up, function () { moveSection(e, "up"); });
        bar.down = act("Move down", "Move down: " + name, e.down, function () { moveSection(e, "down"); });
        bar.remove = act("Remove", "Remove: " + name, e.keep, function () { removeSection(e); });
      }
      box.appendChild(acts);
      box.appendChild(reasons);
    }
    h.root.appendChild(box);
    return bar;
  }
  function makeAdd(e, bar) {
    var h = barHost(e.key + "+");
    var row = el("div", "addrow");
    var b = button("Add a section after " + nameOf(e), "", function () { openPicker(e); });
    /* The plus is a picture of the action; the name is the words, so the name and the visible words match. */
    var plus = el("span", "", "+ ");
    plus.setAttribute("aria-hidden", "true");
    b.insertBefore(plus, b.firstChild);
    row.appendChild(b);
    h.root.appendChild(row);
    bar.addHost = h.host;
    bar.add = b;
  }

  /* Puts the page's sections in the draft's order, folds the removed ones, draws the new ones and rebuilds every bar. */
  function applyLayout() {
    removeBars();
    if (!pageEl || !st || !st.layout) return;
    var list = entries();
    var existing = {};
    Array.prototype.forEach.call(pageEl.children, function (n) {
      var k = n.getAttribute("data-hl-b");
      if (k !== null && k.charAt(0) !== "@") existing[k] = n;
    });
    var total = liveEntries().length;
    var seq = [];
    var no = 0;
    var prev = null;
    var wanted = {};
    list.forEach(function (e) {
      var wrap = e.isNew ? newWrap(e) : existing[e.key] || null;
      if (e.isNew) wanted[e.key.slice(1)] = true;
      if (!e.removed) no += 1;
      var item = { entry: e, wrap: wrap, bar: null };
      if (wrap) {
        var kind = e.removed ? "removed" : e.isNew ? "new" : e.moved ? "moved" : "";
        if (kind) wrap.setAttribute("data-hl-sect", kind);
        else wrap.removeAttribute("data-hl-sect");
        if (!e.removed) {
          var info = pieceFor(e.type, e.isNew ? e.variant : null);
          if (info) setSpacing(wrap, info, info.joinsHero === true && prev !== null && rhythmOf(prev.type) === "hero");
          prev = e;
        }
        item.bar = makeBar(e, no, total);
        lay.bars[e.key] = item.bar;
        if (!e.removed && !lay.frozen && !((pieceFor(e.type, null) || {}).position === "last")) makeAdd(e, item.bar);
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
      put(item.bar.host);
      put(item.wrap);
      if (item.bar.addHost) put(item.bar.addHost);
    });
  }
  function focusBar(key, what) {
    var b = lay.bars[key];
    if (!b) return null;
    var node = b[what] || b.label;
    return node;
  }
  function refocus(key, what) {
    var node = focusBar(key, what);
    if (node) node.focus();
  }

  /* One change at a time: ask the Worker, then take its answer (the whole state again) and draw it. */
  function stateUrl(path) {
    return "/owner/edit/state?path=" + encodeURIComponent(path);
  }
  function refresh() {
    return api("GET", stateUrl(pagePath)).then(function (res) {
      if (!res.ok) { say(res.message); return; }
      ingest(res);
      applyLayout();
      collect();
      paintAll();
      update();
    });
  }
  function layoutCall(body, done) {
    if (lay.busy || lay.frozen) return;
    lay.busy = true;
    say("");
    api("POST", LAYOUT_URL, Object.assign({ page: pagePath }, body)).then(function (res) {
      if (!res.ok) { lay.busy = false; say(words(res.problems, res.message || "That could not be changed.")); return null; }
      return refresh().then(function () { lay.busy = false; done(res); });
    }).catch(function (err) { lay.busy = false; failed(err); });
  }
  function moveSection(e, dir) {
    layoutCall({ action: "move", block: e.key, direction: dir }, function (res) {
      var at = typeof res.position === "number" ? res.position : sectionNo(e.key);
      var of = typeof res.total === "number" ? res.total : liveEntries().length;
      announce("Moved " + nameOf(e) + " " + dir + ", now section " + at + " of " + of);
      refocus(e.key, dir);
    });
  }
  function removeSection(e) {
    layoutCall({ action: "remove", block: e.key }, function () {
      announce("Removed " + nameOf(e) + ", not published. Take back is on its bar.");
      refocus(e.key, "restore");
    });
  }
  function restoreSection(e) {
    layoutCall({ action: "restore", block: e.key }, function () {
      announce("Took back " + nameOf(e) + ", not published.");
      refocus(e.key, "label");
    });
  }

  /* ---------- the picker ---------- */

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
  function openPicker(after) {
    if (lay.busy || lay.frozen || session) return;
    loadPieces().then(function (pieces) {
      var offered = pieces.filter(function (p) { return p.pickable; });
      if (offered.length === 0) { say("There are no sections to add here."); return; }
      var counts = {};
      var variants = {};
      liveEntries().forEach(function (e) { counts[e.type] = (counts[e.type] || 0) + 1; });
      offered.forEach(function (p) { variants[p.type] = (variants[p.type] || 0) + 1; });
      var live = liveEntries();
      var atEnd = live.length > 0 && live[live.length - 1].key === after.key;
      var intro = el("p", "help", "Choose a section to add after " + nameOf(after) + ". It starts as a draft; nothing is live until you publish.");
      var ul = el("ul", "picks");
      var firstPick = null;
      var ctl = null;
      offered.forEach(function (p, i) {
        var li = el("li", "");
        var pick = button("", "pick", null);
        var pic = el("span", "pic");
        pic.setAttribute("aria-hidden", "true");
        pic.setAttribute("inert", "");
        pick.appendChild(pic);
        pick.appendChild(el("span", "ptitle", p.title + (variants[p.type] > 1 ? " (" + p.variant + ")" : "")));
        pick.appendChild(el("span", "pdesc", p.description));
        var reason = "";
        if (typeof p.maxPerPage === "number" && (counts[p.type] || 0) >= p.maxPerPage) reason = "This page already has the most of this section it can hold.";
        else if (p.position === "last" && !atEnd) reason = "This section closes the page, so it can only go at the end.";
        if (reason) {
          var why = el("span", "why", reason);
          pick.appendChild(why);
          pick.setAttribute("aria-disabled", "true");
        }
        pick.addEventListener("click", function () {
          if (reason) { announce(reason); return; }
          addSection(after, p, ctl);
        });
        li.appendChild(pick);
        ul.appendChild(li);
        if (!firstPick && !reason) firstPick = pick;
        fillPicture(pic, p);
      });
      ctl = dialog("Add a section", [intro, ul], [{ label: "Cancel", cls: "", run: function (c) { c.close(); } }]);
      if (firstPick) firstPick.focus();
    });
  }
  function addSection(after, piece, ctl) {
    if (lay.busy) return;
    lay.busy = true;
    ctl.busy(true);
    ctl.error("");
    var known = {};
    entries().forEach(function (e) { known[e.key] = true; });
    api("POST", LAYOUT_URL, { page: pagePath, action: "add", after: after.key, type: piece.type, variant: piece.variant }).then(function (res) {
      if (!res.ok) { lay.busy = false; ctl.busy(false); ctl.error(words(res.problems, res.message || "That section could not be added.")); return null; }
      return refresh().then(function () {
        lay.busy = false;
        var key = typeof res.id === "string" ? (res.id.charAt(0) === "@" ? res.id : "@" + res.id) : "";
        if (!key) entries().forEach(function (e) { if (!known[e.key]) key = e.key; });
        ctl.focusAfter = function () { return focusBar(key, "label"); };
        ctl.then = function () {
          announce("Added " + piece.title + ", not published");
          var wrap = lay.wraps[key.slice(1)];
          if (wrap && wrap.scrollIntoView) wrap.scrollIntoView({ block: "start" });
          refocus(key, "label");
        };
        ctl.close();
      });
    }).catch(function (err) {
      lay.busy = false;
      ctl.busy(false);
      if (isSignin(err)) { ctl.close(); signedOut(); } else ctl.error(NETWORK);
    });
  }

  /* ---------- new pages ---------- */

  function slugOf(name) {
    var plain = String(name).normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
    return (plain.match(/[a-z0-9]+/g) || []).join("-");
  }
  function openNewPageDialog() {
    if (lay.busy || lay.frozen || session) return;
    var nameIn = el("input", "");
    nameIn.id = "hl-np-name";
    nameIn.setAttribute("type", "text");
    nameIn.setAttribute("maxlength", "60");
    nameIn.setAttribute("data-base", "hl-np-addr");
    nameIn.setAttribute("aria-describedby", "hl-np-addr");
    var addr = el("p", "help");
    addr.id = "hl-np-addr";
    nameIn.addEventListener("input", function () {
      var slug = slugOf(nameIn.value);
      addr.textContent = slug ? "Its address will be /" + slug : "";
    });
    var titleIn = el("input", "");
    titleIn.id = "hl-np-title";
    titleIn.setAttribute("type", "text");
    titleIn.setAttribute("maxlength", "60");
    titleIn.setAttribute("data-base", "hl-np-title-n");
    titleIn.setAttribute("aria-describedby", "hl-np-title-n");
    var titleN = el("p", "help", "0 of 60");
    titleN.id = "hl-np-title-n";
    titleIn.addEventListener("input", function () { titleN.textContent = titleIn.value.length + " of 60"; });
    var descIn = el("textarea", "");
    descIn.id = "hl-np-desc";
    descIn.setAttribute("maxlength", "160");
    descIn.setAttribute("data-base", "hl-np-desc-n");
    descIn.setAttribute("aria-describedby", "hl-np-desc-n");
    var descN = el("p", "help", "0 of 160, at least 50");
    descN.id = "hl-np-desc-n";
    descIn.addEventListener("input", function () { descN.textContent = descIn.value.length + " of 160, at least 50"; });
    var menuIn = el("input", "");
    menuIn.setAttribute("type", "checkbox");
    var menuLab = el("label", "opt");
    menuLab.appendChild(menuIn);
    menuLab.appendChild(document.createTextNode("Show it in the menu (the name can be at most 24 characters)"));
    var field = function (text, input) {
      var wrap = el("div", "");
      var l = el("label", "fld", text);
      l.setAttribute("for", input.id);
      wrap.appendChild(l);
      wrap.appendChild(input);
      return wrap;
    };
    var body = [
      el("p", "help", "A new page starts with a top section. You can add more sections to it, then publish."),
      field("Page name", nameIn), addr,
      field("Title for search (max 60)", titleIn), titleN,
      field("Description for search (50 to 160)", descIn), descN,
      menuLab
    ];
    dialog("New page", body, [
      { label: "Make the page", cls: "primary", run: function (c) {
        var name = nameIn.value.trim();
        var title = titleIn.value.trim();
        var desc = descIn.value.trim();
        if (!name) { c.error("Type a name for the page.", nameIn); nameIn.focus(); return; }
        if (!slugOf(name)) { c.error("Use letters or numbers in the name, so it can make an address.", nameIn); nameIn.focus(); return; }
        if (menuIn.checked && name.length > 24) { c.error("A name shown in the menu can be at most 24 characters. Use a shorter name, or leave the page out of the menu.", nameIn); nameIn.focus(); return; }
        if (!title) { c.error("Type a title for search.", titleIn); titleIn.focus(); return; }
        if (title.length > 60) { c.error("The title can be at most 60 characters.", titleIn); titleIn.focus(); return; }
        if (desc.length < 50 || desc.length > 160) { c.error("The description needs 50 to 160 characters. It has " + desc.length + ".", descIn); descIn.focus(); return; }
        c.busy(true);
        c.error("");
        api("POST", "/owner/edit/page", { name: name, title: title, description: desc, menu: menuIn.checked }).then(function (res) {
          if (!res.ok) { c.busy(false); c.error(words(res.problems, res.message || NEW_PAGE_PROBLEM)); return null; }
          if (st) st.draft.count = res.count;
          return Promise.resolve(gotoNewPage(res.path)).then(function () {
            c.busy(false);
            c.focusAfter = function () { return lay.newFocus; };
            c.close();
          });
        }).catch(function (err) {
          c.busy(false);
          if (isSignin(err)) { c.close(); signedOut(); } else c.error(NETWORK);
        });
      } },
      { label: "Cancel", cls: "", run: function (c) { c.close(); } }
    ]);
  }
  /* The static host answers a new page's address with its 404 page, and Edit mode loads on it and draws the page from the draft. */
  function gotoNewPage(path) {
    location.assign(path);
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
    var label = el("div", "lab", "New page, not published: " + np.name);
    label.setAttribute("tabindex", "-1");
    top.appendChild(label);
    box.appendChild(top);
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
    if (lay.home.page) lay.home.page.hidden = false;
    pageEl = lay.home.page;
    pagePath = lay.home.path;
    lay.home = null;
    refresh().then(function () { if (ui.heading) ui.heading.focus(); });
  }
  function askDropPage(np) {
    dialog("Discard this new page?", [el("p", "", "Discard " + np.name + " and the changes made on it? This can't be undone.")], [
      { label: "Discard page", cls: "primary", run: function (c) {
        c.busy(true);
        api("POST", "/owner/edit/page/drop", { path: np.path }).then(function (res) {
          c.busy(false);
          if (!res.ok) { c.error(words(res.problems, res.message || "That page could not be discarded.")); return; }
          if (lay.inPlace) { c.close(); dropped(np); } else location.assign("/");
        }).catch(function (err) {
          c.busy(false);
          if (isSignin(err)) { c.close(); signedOut(); } else c.error(NETWORK);
        });
      } },
      { label: "Keep it", cls: "", first: true, run: function (c) { c.close(); } }
    ]);
  }
  function dropped(np) {
    if (lay.home) leaveNewPage();
    say("Discarded " + np.name + ".", true);
  }
  function drawNewPages() {
    if (!ui.pages) return;
    var list = st && st.newPages ? st.newPages : [];
    clear(ui.pages);
    ui.pages.hidden = list.length === 0;
    if (list.length === 0) return;
    ui.pages.appendChild(el("span", "note", "Your new pages:"));
    list.forEach(function (p) {
      var b = button(p.name, "", function () { gotoNewPage(p.path); });
      b.setAttribute("aria-label", "Open new page: " + p.name);
      ui.pages.appendChild(b);
    });
  }

/*HL_ASK*/
  /* ---------- start ---------- */

  function noEdit() {
    say("");
    [ui.toggle, ui.review, ui.discard, ui.undo, ui.newPage].forEach(function (b) { b.hidden = true; });
    ui.count.textContent = "This page can't be edited here.";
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
    collect();
    paintAll();
    update();
    var note = null;
    try { note = sessionStorage.getItem("hl-edit-note"); sessionStorage.removeItem("hl-edit-note"); } catch (e) { note = null; }
    var done = res.publishedDone;
    if (done && done.state === "live") note = "Change " + done.change + " is live.";
    else if (done) note = "Change " + done.change + " " + (STATUS[done.state] || "ended") + ". It did not go live, so the page is back to how visitors see it.";
    if (note) say(note, done ? done.state === "live" : true);
    if (res.draft.published) { watching = true; startPolling(); poll(); }
  }
  afterHydration(start, 0);
})();
`;

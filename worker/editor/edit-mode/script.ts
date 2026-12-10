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
  var pagePath = pageEl ? pageEl.getAttribute("data-hl-page") : "";
  var st = null;
  var slots = [];
  var edits = {};
  var pubs = {};
  var showBefore = false;
  var session = null;
  var watching = false;
  var timer = null;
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
  var ARROWS = "\u2192\u2198\u2193";
  function arrowOf(value) {
    var last = typeof value === "string" ? value.slice(-1) : "";
    return last && ARROWS.indexOf(last) >= 0 ? last : "";
  }
  /* A button label's arrow is drawn by the page, outside the marked span: show and edit the words only. */
  function visible(slot, value) {
    return slot.arrow ? String(value).slice(0, -1).trimEnd() : value;
  }
  function room(slot) {
    return slot.field.max - (slot.arrow ? 2 : 0);
  }
  function words(problems, fallback) {
    return problems && problems.length ? problems.join(" ") : fallback;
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
  function paint(slot) {
    if (session && session.slot === slot) return;
    var value = shown(slot);
    if (slot.field.kind === "text") renderText(slot.node, visible(slot, value));
    else paintImage(slot, value);
    mark(slot, edits[slot.full] ? "draft" : pubs[slot.full] ? "publishing" : "");
  }
  function paintAll() {
    slots.forEach(paint);
    layoutPhotoButtons();
  }

  function collect() {
    var byKey = {};
    st.page.blocks.forEach(function (b) {
      b.fields.forEach(function (f) { byKey[b.index + "|" + b.type + "|" + f.pointer] = f; });
    });
    pageEl.querySelectorAll("[data-hl-b] [data-hl-f]").forEach(function (node) {
      var wrap = node.closest("[data-hl-b]");
      var index = wrap.getAttribute("data-hl-b");
      var pointer = node.getAttribute("data-hl-f");
      var field = byKey[index + "|" + wrap.getAttribute("data-block") + "|" + pointer];
      if (!field) return;
      var slot = { node: node, field: field, full: "/blocks/" + index + "/content" + pointer, orig: null, button: null, arrow: field.kind === "text" ? arrowOf(field.value) : "" };
      slots.push(slot);
      if (field.kind === "text") makeEditable(slot);
      else makePhotoButton(slot);
    });
  }
  function ingest(res) {
    st = res;
    edits = {};
    pubs = {};
    res.draft.edits.forEach(function (e) { if (e.page === pagePath) edits[e.pointer] = e; });
    if (res.draft.published) res.draft.published.edits.forEach(function (e) { if (e.page === pagePath) pubs[e.pointer] = e; });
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
      ".bar{position:fixed;left:0;right:0;bottom:0;z-index:2147483000;background:" + C.white + ";color:" + C.ink + ";border-top:2px solid " + C.green + ";padding:8px 12px;font:16px/1.4 system-ui,sans-serif}",
      ".row{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px}",
      ".grow{flex:1 1 12rem;min-width:0}",
      ".title{font-weight:700}",
      ".note{color:" + C.ink2 + "}",
      ".err{color:" + C.rust + ";font-weight:600;margin:6px 0 0}",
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
      ".acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}"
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
      "[data-hl-f][data-hl-editing]{outline:3px solid " + C.green + ";outline-offset:3px;box-shadow:0 0 0 6px rgba(255,255,255,.9)}";
    document.head.appendChild(style);
    var hints = el("div", "");
    hints.hidden = true;
    [["hl-edit-hint", "Press Enter to change this text"], ["hl-edit-draft", "Unpublished change"], ["hl-edit-publishing", "Change being published"]].forEach(function (pair) {
      var d = el("div", "", pair[1]);
      d.id = pair[0];
      hints.appendChild(d);
    });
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
    row.appendChild(el("span", "title", "Editing"));
    ui.count = el("span", "note");
    ui.count.setAttribute("aria-live", "polite");
    row.appendChild(ui.count);
    ui.status = el("span", "note");
    row.appendChild(ui.status);
    ui.slot = el("div", "slot grow");
    row.appendChild(ui.slot);
    ui.toggle = button("Show before", "", toggleBefore);
    ui.toggle.setAttribute("aria-pressed", "false");
    ui.review = button("Review and publish", "primary", reviewDraft);
    ui.discard = button("Discard", "", askDiscard);
    ui.undo = button("Undo last change", "", undoLast);
    ui.exit = button("Exit", "", exitEdit);
    [ui.toggle, ui.undo, ui.discard, ui.review, ui.exit].forEach(function (b) { row.appendChild(b); });
    bar.appendChild(row);
    ui.alert = el("p", "err");
    ui.alert.setAttribute("role", "alert");
    ui.alert.hidden = true;
    bar.appendChild(ui.alert);
    ui.bar = bar;
    ui.root.appendChild(bar);
    document.body.appendChild(host);
    fitBody();
    if (window.ResizeObserver) new ResizeObserver(function () { fitBody(); layoutPhotoButtons(); }).observe(document.body);
    window.addEventListener("resize", function () { fitBody(); layoutPhotoButtons(); placeToolbar(); });
    document.addEventListener("click", guardClicks, true);
    window.addEventListener("popstate", function () { location.reload(); });
  }
  function fitBody() {
    document.body.style.paddingBottom = ui.bar.offsetHeight + "px";
  }

  function say(text) {
    ui.alert.hidden = !text;
    ui.alert.textContent = text || "";
    if (text) fitBody();
  }
  function signedOut() {
    clear(ui.alert);
    ui.alert.hidden = false;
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
      else if (e.key === "Tab" && !e.shiftKey) { e.preventDefault(); ui.tbBold.focus(); }
      else if ((e.ctrlKey || e.metaKey) && (e.key === "b" || e.key === "B")) { e.preventDefault(); makeBold(); }
    });
    node.addEventListener("beforeinput", function (e) {
      if (!session || session.slot !== slot) return;
      var type = e.inputType || "";
      if (type === "insertParagraph" || type === "insertLineBreak") { e.preventDefault(); return; }
      if (type.indexOf("insert") !== 0) return;
      var o = offsets(node) || { start: 0, end: 0 };
      var add = typeof e.data === "string" ? e.data : "";
      if (node.textContent.length - (o.end - o.start) + add.length > room(slot)) e.preventDefault();
    });
    node.addEventListener("input", function () { if (session && session.slot === slot) updateCounter(); });
    node.addEventListener("drop", function (e) { if (session) e.preventDefault(); });
    node.addEventListener("paste", function (e) {
      if (!session || session.slot !== slot) return;
      e.preventDefault();
      var text = ((e.clipboardData && e.clipboardData.getData("text/plain")) || "").replace(/\s+/g, " ");
      var o = offsets(node) || { start: node.textContent.length, end: node.textContent.length };
      var whole = node.textContent;
      var free = room(slot) - (whole.length - (o.end - o.start));
      if (free <= 0) return;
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
    session = { slot: slot, raw: raw };
    var node = slot.node;
    node.textContent = raw;
    node.setAttribute("data-hl-editing", "");
    node.setAttribute("contenteditable", "plaintext-only");
    if (node.contentEditable !== "plaintext-only") node.setAttribute("contenteditable", "true");
    if (/^(DIV|P|SPAN)$/.test(node.tagName)) node.setAttribute("role", "textbox");
    node.setAttribute("aria-label", slot.field.label);
    node.removeAttribute("aria-describedby");
    node.focus();
    var r = document.createRange();
    r.selectNodeContents(node);
    r.collapse(false);
    var sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(r);
    openToolbar();
    update();
  }
  function endEdit(value) {
    var slot = session.slot;
    var node = slot.node;
    session = null;
    node.removeAttribute("contenteditable");
    node.removeAttribute("role");
    node.removeAttribute("aria-label");
    node.removeAttribute("data-hl-editing");
    renderText(node, value);
    mark(slot, edits[slot.full] ? "draft" : pubs[slot.full] ? "publishing" : "");
    closeToolbar();
    update();
    node.focus();
  }
  function finishEdit(save) {
    if (!session) return;
    var slot = session.slot;
    var field = slot.field;
    if (!save) { endEdit(session.raw); return; }
    var raw = readRaw(slot.node);
    if (raw === session.raw) { endEdit(raw); return; }
    if (raw.replace(/\s/g, "") === "" && field.required) { toolbarError("This needs some text."); return; }
    if (raw.length < field.min) { toolbarError("Use at least " + plural(field.min, "character") + "."); return; }
    toolbarError("");
    var posted = slot.arrow ? raw.trimEnd() + " " + slot.arrow : raw;
    api("POST", "/owner/edit/draft", { page: pagePath, pointer: slot.full, value: posted }).then(function (res) {
      if (!res.ok) { toolbarError(words(res.problems, res.message)); return; }
      var before = edits[slot.full] ? edits[slot.full].before : field.value;
      if (posted === before) delete edits[slot.full];
      else edits[slot.full] = { page: pagePath, pointer: slot.full, value: posted, before: before, label: field.label };
      st.draft.count = res.count;
      endEdit(raw);
    }).catch(signedOut);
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
    ui.tbErr.hidden = true;
    ui.tbBold = button("Bold", "", makeBold);
    tb.appendChild(ui.counter);
    tb.appendChild(ui.tbBold);
    tb.appendChild(button("Done", "primary", function () { finishEdit(true); }));
    tb.appendChild(button("Cancel", "", function () { finishEdit(false); }));
    tb.appendChild(ui.tbErr);
    tb.addEventListener("mousedown", function (e) { if (e.target.tagName === "BUTTON") e.preventDefault(); });
    tb.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { e.preventDefault(); finishEdit(false); }
    });
    ui.tb = tb;
    ui.root.appendChild(tb);
    placeToolbar();
    updateCounter();
  }
  function closeToolbar() {
    if (ui.tb) ui.tb.remove();
    ui.tb = null;
  }
  function toolbarError(text) {
    if (!ui.tb) return;
    ui.tbErr.hidden = !text;
    ui.tbErr.textContent = text;
    placeToolbar();
  }
  function updateCounter() {
    if (!session || !ui.counter) return;
    var max = room(session.slot);
    var n = session.slot.node.textContent.length;
    ui.counter.textContent = n >= max * 0.8 ? n + " of " + max : "";
    ui.counter.hidden = !ui.counter.textContent;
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
      return;
    }
    tb.style.bottom = "auto";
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
    err.setAttribute("role", "alert");
    err.hidden = true;
    d.appendChild(err);
    var acts = el("div", "acts");
    d.appendChild(acts);
    var ctl = {
      dlg: d,
      buttons: [],
      error: function (text) { err.textContent = text; err.hidden = !text; },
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
      if (back && back.isConnected && back.focus) back.focus();
    });
    ui.root.appendChild(d);
    d.showModal();
    return ctl;
  }

  function openReview(res, intro) {
    dialog("Review your changes", [el("p", "", intro), el("pre", "", res.changeList)], [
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
    }).catch(signedOut);
  }
  function undoLast() {
    say("");
    api("POST", "/owner/edit/undo").then(function (res) {
      if (!res.ok) { say(res.message); return; }
      openReview(res, res.message);
    }).catch(signedOut);
  }
  function publish(id, ctl) {
    ctl.busy(true);
    ctl.error("");
    api("POST", "/owner/edit/publish", { proposal: id }).then(function (res) {
      ctl.busy(false);
      if (!res.ok) { ctl.error(res.message || "That could not be published."); return; }
      ctl.close();
      var moved = st.draft.count > 0;
      if (moved) {
        Object.keys(edits).forEach(function (k) { pubs[k] = edits[k]; });
        edits = {};
        st.draft = { edits: [], count: 0, review: null, published: { change: res.change, edits: Object.keys(pubs).map(function (k) { return pubs[k]; }) } };
      }
      st.change = { change: res.change, state: "checking", title: "" };
      st.undoable = true;
      watching = true;
      paintAll();
      update();
      say(res.message);
      startPolling();
    }).catch(function () { ctl.close(); signedOut(); });
  }

  function askDiscard() {
    var n = st.draft.count;
    dialog("Discard changes?", [el("p", "", "Discard " + plural(n, "unpublished change") + "? This can't be undone.")], [
      { label: "Discard", cls: "primary", run: function (ctl) {
        ctl.busy(true);
        api("POST", "/owner/edit/discard").then(function () { location.reload(); }).catch(function () { ctl.close(); signedOut(); });
      } },
      { label: "Keep them", cls: "", run: function (ctl) { ctl.close(); } }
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
      if (done && done.state === "live") {
        stopPolling();
        try { sessionStorage.setItem("hl-edit-note", "Change " + done.change + " is live."); } catch (e) { /* no storage */ }
        location.reload();
        return;
      }
      if (done) {
        stopPolling();
        watching = false;
        say("Change " + done.change + " " + (STATUS[done.state] || "ended") + ". It did not go live, so the page is back to how visitors see it.");
      } else if (ch && watching && !keepPub && (ch.state === "live" || ch.state === "stopped" || ch.state === "stuck")) {
        stopPolling();
        if (ch.state === "live") {
          try { sessionStorage.setItem("hl-edit-note", "Change " + ch.change + " is live."); } catch (e) { /* no storage */ }
          location.reload();
          return;
        }
        say("Change " + ch.change + " is " + ch.state + ". It did not go live.");
      }
      paintAll();
      update();
    }).catch(signedOut);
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
    slots.forEach(function (slot) {
      if (!slot.button) return;
      var r = slot.node.getBoundingClientRect();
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
        if (!text) { c.error("Describe the photo so people who can't see it know what it shows."); alt.focus(); return; }
        var picked = fs.querySelector("input:checked");
        var value = { src: chosen.id ? "upload:" + chosen.id : current.src, alt: text, focus: picked ? picked.value : "center" };
        c.busy(true);
        api("POST", "/owner/edit/draft", { page: pagePath, pointer: slot.full, value: value }).then(function (res) {
          c.busy(false);
          if (!res.ok) { c.error(words(res.problems, res.message)); return; }
          var before = edits[slot.full] ? edits[slot.full].before : slot.field.value;
          var shownValue = { src: value.src, alt: value.alt };
          if (value.focus !== "center" || before.focus) shownValue.focus = value.focus;
          if (same(shownValue, before)) delete edits[slot.full];
          else edits[slot.full] = { page: pagePath, pointer: slot.full, value: shownValue, before: before, label: slot.field.label };
          st.draft.count = res.count;
          c.close();
          paint(slot);
          update();
        }).catch(function () { c.close(); signedOut(); });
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
    xhr.onerror = function () { ctl.busy(false); note.textContent = ""; ctl.close(); signedOut(); };
    xhr.send(form);
  }

  /* ---------- start ---------- */

  function noEdit() {
    say("");
    [ui.toggle, ui.review, ui.discard, ui.undo].forEach(function (b) { b.hidden = true; });
    ui.count.textContent = "This page can't be edited here.";
  }
  /* The page's own scripts hydrate it after load; changing its text or adding to the body before they finish makes React
     throw the page away. React marks each node it has hydrated with a __reactFiber key, so wait for that. */
  function afterHydration(go, tries) {
    var probe = pageEl || document.querySelector("main");
    var ready = !probe || Object.keys(probe).some(function (k) { return k.indexOf("__reactFiber") === 0; });
    if (ready || tries > 100) go();
    else window.setTimeout(function () { afterHydration(go, tries + 1); }, 100);
  }
  function start() {
    buildUi();
    if (!pageEl) { noEdit(); return; }
    api("GET", "/owner/edit/state?path=" + encodeURIComponent(pagePath)).then(function (res) {
      if (!res.ok) { say(res.message); return; }
      ingest(res);
      if (!res.page) { noEdit(); return; }
      collect();
      paintAll();
      update();
      var note = null;
      try { note = sessionStorage.getItem("hl-edit-note"); sessionStorage.removeItem("hl-edit-note"); } catch (e) { note = null; }
      if (note) say(note);
      if (res.draft.published) { watching = true; startPolling(); poll(); }
    }).catch(signedOut);
  }
  afterHydration(start, 0);
})();
`;

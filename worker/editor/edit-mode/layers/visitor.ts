// The visitor layer of the owner's editor (docs/EDITING.md, "See it as visitors will"), put in at /*HL_VISITOR*/, the last of the layers:
// the page with the owner's changes and nothing of the editor but one small bar with **Back to editing**. The demo runs it as it is.
// One switch, `visitor` (script.ts, beside showBefore): while it is set nothing of the editor draws, so a mark added later is covered. What
// is on the page already is taken out for the time being, each step with its own way back, and put back in the reverse order.
// It saves nothing, publishes nothing, calls no AI and makes no request.
// Same rules as script.ts: plain ES2020, no backticks or dollar-brace, nodes only through createElement and textContent.
import { registry } from "../../../../src/blocks/definitions.ts";

/** The list sections that stay on the page with nothing to list, and say so in words of their own (src/blocks/sequence.ts). */
const STAYS_EMPTY = ["post-index", ...registry.filter((def) => def.showsWhenEmpty === true).map((def) => def.type)];

export const VISITOR_SCRIPT = `  var VV_STAYS = ${JSON.stringify(STAYS_EMPTY)};\n` + String.raw`  /* ---------- See it as visitors will ---------- */

  var VV_TITLE = "As visitors will see it";
  var VV_BACK = "Back to editing";
  var VV_KEY = "hl-edit-visit";
  /* A view left standing in a tab is not taken up again after half an hour. */
  var VV_KEEP_MS = 30 * 60 * 1000;
  /* The site's own markup for an announcement (Notice.tsx, Container.tsx) and for a row of buttons (ButtonRow.tsx); a test holds them to it. */
  var VV_NOTICE = { label: "Notice", section: "bg-ink py-2 text-center text-small text-silver", box: "mx-auto w-full max-w-page px-5 md:px-10" };
  var VV_ROW = "flex flex-wrap items-center gap-x-6 gap-y-3";
  var VV_PANEL_ROW = "split:flex-col split:items-start xl:flex-row xl:items-center";
  /* The sections that keep a box of their own for their buttons, and the room above it. */
  var VV_CLOSE = { hero: "mt-8", "photo-text": "mt-8", hiring: "mt-8", offer: "mt-8", "latest-posts": "mt-10" };
  /* The days off under the weekly hours (BusinessDetailsBlock.tsx). */
  var VV_DAYS = "mt-4 border-t border-hairline pt-4 text-body";
  var VV_ARROWS = { "\u2192": ["right", "M2 8h11.5M9.5 4l4 4-4 4"], "\u2198": ["down-right", "M4 4l8 8M12 5.5V12H5.5"], "\u2193": ["down", "M8 2v11.5M4 9.5l4 4 4-4"] };
  /* The room a heading keeps under the small line above it (PageHero.tsx). */
  var VV_UNDER_LINE = "mt-4.5";
  /* What the editor gives the things of the page so the keyboard and a screen reader can change them. */
  var VV_ATTRS = ["tabindex", "role", "aria-label", "aria-describedby"];
  /* As the page was built, before the editor touched it: { all: every element, own: what it had of those four }. */
  var vv = { all: null, own: null, from: null, focus: false };

  function vvRead() {
    var kept = null;
    try { kept = JSON.parse(sessionStorage.getItem(VV_KEY) || "null"); } catch (e) { kept = null; }
    return kept && kept.home && typeof kept.home.path === "string" && kept.home.path.charAt(0) === "/" && kept.home.path.charAt(1) !== "/" && Date.now() - kept.t < VV_KEEP_MS ? kept : null;
  }
  function vvKeep(home, back) {
    try { sessionStorage.setItem(VV_KEY, JSON.stringify({ home: home, back: !!back, t: Date.now() })); return true; } catch (e) { return false; }
  }
  function vvForget() {
    try { sessionStorage.removeItem(VV_KEY); } catch (e) { /* no storage */ }
  }

  /* ---------- the page without the editor: each step can be taken back ---------- */

  /* Takes a node out of the page and leaves its place. */
  function vvOut(node) {
    if (!node || !node.parentNode) return;
    var place = document.createComment("");
    node.parentNode.replaceChild(place, node);
    visitor.ops.push(function () { place.parentNode.replaceChild(node, place); });
  }
  function vvIn(node, parent, before) {
    parent.insertBefore(node, before);
    visitor.ops.push(function () { node.remove(); });
  }
  function vvSet(node, name, value) {
    var was = node.getAttribute(name);
    if (was === value) return;
    var put = function (v) { if (v === null) node.removeAttribute(name); else node.setAttribute(name, v); };
    put(value);
    visitor.ops.push(function () { put(was); });
  }
  function vvText(node, text) {
    var was = node.textContent;
    if (was === text) return;
    node.textContent = text;
    visitor.ops.push(function () { node.textContent = was; });
  }
  /* A thing that is gone takes with it what held nothing else: its line, its list, the box around a button. */
  function vvDrop(node) {
    var up = node.parentElement;
    vvOut(node);
    while (up && !up.hasAttribute("data-hl-b") && !/^(SECTION|ARTICLE|MAIN|HEADER|FOOTER|BODY|TD|TH)$/.test(up.tagName) && up.textContent.trim() === "" && !up.querySelector("img,svg,video,audio,iframe,input,button,hr")) {
      var next = up.parentElement;
      vvOut(up);
      up = next;
    }
  }
  /* What the editor put around a strip of its own so it could stand in a list or a table. */
  function vvOuter(host) {
    var n = host;
    while (n.parentElement && n.parentElement.childNodes.length === 1 && /^(LI|TD|TR|DD|DT|DIV)$/.test(n.parentElement.tagName) && !n.parentElement.className && !Array.prototype.some.call(n.parentElement.attributes, function (a) { return /^data-/.test(a.name); })) n = n.parentElement;
    return n;
  }
  /* Something the page cannot draw before it is published: said in the bar, once. */
  function vvLater(what) { if (visitor.later.indexOf(what) < 0) visitor.later.push(what); }

  function vvNotice() {
    var node = document.querySelector('[data-hl-doc="' + NOTICE + '"]');
    var now = hrShowing();
    if (node) { if (now.text === "") vvOut(node); return; }
    if (!hr.strip || now.text === "") return;
    var box = el("div", VV_NOTICE.box);
    var words1 = el("p", "");
    renderText(words1, now.text);
    box.appendChild(words1);
    var section = el("section", VV_NOTICE.section);
    section.setAttribute("aria-label", VV_NOTICE.label);
    section.appendChild(box);
    vvIn(section, hr.strip.host.parentNode, hr.strip.host);
  }

  /* An arrow at the end of a button's words is a picture there (Arrow.tsx). */
  function vvArrow(arrow) {
    var svg = document.createElementNS(SVGNS, "svg");
    var line1 = document.createElementNS(SVGNS, "path");
    var put = function (n, attrs) { Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); }); };
    put(svg, { viewBox: "0 0 16 16", "class": "hl-arrow", "data-dir": arrow[0], "aria-hidden": "true", fill: "none", stroke: "currentColor", "stroke-width": "1.75", "stroke-linecap": "round", "stroke-linejoin": "round" });
    put(line1, { d: arrow[1] });
    svg.appendChild(line1);
    return svg;
  }
  /* A button of the draft that the page has no place for yet, in the site's own markup: one of each look comes with every page. */
  function vvButton(added, look) {
    var value = function (end) { return added.fields.reduce(function (found, f) { return f.pointer.slice(-end.length) === end ? f.value : found; }, ""); };
    var style = String(value("/action/style") || added.style || look);
    var like = document.querySelector('[data-hl-looks] [data-hl-look="' + (looks()[style] ? style : look) + '"]');
    if (!like) return null;
    var a = like.cloneNode(true);
    a.setAttribute("href", String(added.href || value("/action/href") || "#"));
    var words1 = a.querySelector(".hl-u") || a;
    words1.textContent = addedLabel(added);
    a.querySelectorAll("svg").forEach(function (n) { n.remove(); });
    var arrow = VV_ARROWS[String(value("/action/label")).slice(-1)];
    if (arrow) a.appendChild(vvArrow(arrow));
    return a;
  }
  function vvRow(more) { return el("div", VV_ROW + (more ? " " + more : "")); }
  /* A section's new buttons in their row, and the looks a button has by its place in it: the first filled, any after it a text link. */
  function vvButtons(list) {
    var wrap = wrapOf(String(list.block));
    if (!wrap || wrap.closest("[data-hl-sect=removed],[data-hl-sect=hidden],[data-hl-gone]")) return;
    var isNew = list.added.filter(function (a) { return !drawnButton(list, a); });
    var here = shownButtons(list);
    var own = here.filter(function (a) { return list.refs.every(function (ref) { var n = itemNode(list, ref); return !n || !n.contains(a); }); }).length;
    if (isNew.length > 0) {
      var inRow = list.refs.concat(list.removed).map(function (ref) { return itemNode(list, ref); }).filter(function (n) { return n && wrap.contains(n); })[0];
      var row = inRow ? inRow.parentElement : null;
      if (!row) {
        /* The section's own button leads the row, inside the box it stands in; one that is taken out leaves that box to the row. */
        var lead = here[0] || null;
        var box = lead || wrap.querySelector("[data-hl-ownout]");
        var under = box || underWords(wrap, list);
        if (!under) return;
        /* The business's details stand in columns, and the row goes under them all. */
        var details = box ? null : under.closest('[data-hl-doc="' + HOURS_OF + '"]');
        if (details && wrap.contains(details)) under = details;
        var panel = wrap.getAttribute("data-block") === "offer" ? under.closest(".rounded-panel") : null;
        row = vvRow(panel ? VV_PANEL_ROW : "");
        if (box) vvIn(row, box.parentNode, box.nextSibling);
        else {
          var close = panel ? "shrink-0" : VV_CLOSE[wrap.getAttribute("data-block")];
          var room = close ? el("div", close) : vvRow("mt-10");
          if (close) room.appendChild(row); else row = room;
          vvIn(room, panel || under.parentNode, panel ? null : under.nextSibling);
        }
        if (lead) {
          vvOut(lead);
          row.appendChild(lead);
          visitor.ops.push(function () { lead.remove(); });
        }
      }
      var before = {};
      list.refs.forEach(function (ref) { var n = itemNode(list, ref); if (n && row.contains(n) && n.parentNode === row) before[ref] = n; });
      list.refs.forEach(function (ref, i) {
        var added = isNew.filter(function (a) { return addedRef(a) === ref; })[0];
        if (!added) return;
        var a = vvButton(added, own + i === 0 ? "button" : "link");
        if (!a) return;
        var next = list.refs.slice(i + 1).map(function (r) { return before[r]; }).filter(Boolean)[0] || null;
        vvIn(a, row, next);
        before[ref] = a;
      });
    }
    var known = looks();
    here.filter(function (a) { return a.isConnected; }).slice(own).forEach(function (a) {
      var slot = slots.filter(function (s) { return s.lookOrig && a.contains(s.node); })[0];
      if (!slot || slot.lookSet || edits[stylePointer(slot)] || pubs[stylePointer(slot)]) return;
      var place = Array.prototype.filter.call(a.parentElement.children, function (n) { return n.hasAttribute("data-hl-look") && n.getAttribute("data-hl-item") !== "removed"; }).indexOf(a);
      var look = place === 0 && own === 0 ? "button" : "link";
      if (known[look] && a.getAttribute("data-hl-look") !== look) { vvSet(a, "class", known[look]); vvSet(a, "data-hl-look", look); }
    });
  }

  /* How many items a design has room for side by side is for the site to say when their number changes: { list, items } before anything is taken out. */
  function vvCount() {
    var all = [];
    ((st && st.lists) || []).forEach(function (l) {
      var wrap = l.row ? null : wrapOf(String(l.block));
      if (!wrap) return;
      var els = itemEls(wrap, l.pointer).els;
      all.push(Object.keys(els).map(function (k) { return { node: els[k], isNew: k.charAt(0) === "@" }; }));
    });
    ((st && st.collections) || []).forEach(function (c) {
      var wrap = wrapOf(String(c.block));
      if (!wrap) return;
      all.push(docEls(wrap, c.kind).map(function (n) { return { node: n, isNew: false }; }).concat(Array.prototype.map.call(wrap.querySelectorAll("[data-hl-newdoc]"), function (n) { return { node: n, isNew: true }; })));
    });
    return all;
  }
  function vvSideBySide(all) {
    all.forEach(function (items) {
      var before = items.filter(function (i) { return !i.isNew; }).length;
      var now = items.filter(function (i) { return i.node.isConnected; });
      if (now.length === 0 || now.length === before) return;
      var box = (now[0].node.closest("li") || now[0].node).parentElement;
      var style = getComputedStyle(box);
      var many = (style.display === "grid" && style.gridTemplateColumns.split(" ").length > 1) || Number(style.columnCount) > 1;
      if (many && (Math.min(now.length, before) < 3 || box.querySelector("[class*=divider]"))) vvLater("how some items stand side by side");
    });
  }
  /* The numbers a design draws beside its items, in the order they stand. */
  function vvNumbers(list) {
    var wrap = wrapOf(String(list.block));
    if (!wrap || !wrap.isConnected) return;
    var els = itemEls(wrap, list.pointer).els;
    Object.keys(els).map(function (k) { return els[k]; }).sort(function (a, b) { return a.compareDocumentPosition(b) & 4 ? -1 : 1; }).forEach(function (item, i) {
      item.querySelectorAll("[aria-hidden=true]").forEach(function (n) {
        var was = n.textContent.trim();
        if (n.children.length === 0 && /^\d{1,2}$/.test(was)) vvText(n, was.length === 2 && i < 9 ? "0" + (i + 1) : String(i + 1));
      });
    });
  }
  /* A list of the site's own items with none left: the page leaves the whole section out, but for the few that say so themselves. */
  function vvLists() {
    ((st && st.collections) || []).forEach(function (c) {
      var key = String(c.block);
      var wrap = wrapOf(key);
      var e = wrap && entryByKey(key);
      if (!e) return;
      if (docEls(wrap, c.kind).length > 0 || wrap.querySelector("[data-hl-newdoc]")) return;
      if (e.isNew && !wrap.hasAttribute("data-hl-copied")) vvLater("what a new list holds");
      else if (VV_STAYS.indexOf(e.type) < 0) vvOut(wrap);
      else if ((c.out || []).length > 0) vvLater("the words of an empty list");
    });
  }
  /* A part is not on the page after its last day. */
  function vvEnded() {
    entries().forEach(function (e) {
      var wrap = wrapOf(e.key);
      var field = wrap && !e.removed && !e.hidden ? anyDayOf(e.key) : null;
      if (!field) return;
      var day = shown(daySlotOf(e.key, field));
      if (wrap.hasAttribute("data-hl-ended")) { if (!day || day >= siteToday()) vvLater("a part shown again"); }
      else if (day && day < siteToday()) vvOut(wrap);
    });
  }
  /* What only the site's own build can draw. */
  function vvUnseen() {
    lgEdits().forEach(function (e) {
      if (e.page === pagePath && /^\/blocks\/\d+\/variant$/.test(String(e.pointer))) vvLater("a part's new look");
      if (/^\/menu(?:\/order)?$/.test(String(e.pointer))) vvLater("the menu");
    });
    /* The line under the footer carries the name with no field of its own. */
    if (lgEdits().some(function (e) { return e.page === HOURS_OF && e.pointer === "/name"; }) && /\u00a9/.test((document.querySelector("footer") || document.body).textContent)) vvLater("your name beside the \u00a9 at the foot of the page");
    entries().forEach(function (e) { if (e.fileHidden && !e.hidden && !e.removed) vvLater("a part shown again"); });
    ((st && st.lists) || []).forEach(function (l) {
      if ((l.fileHidden || []).some(function (i) { return (l.hidden || []).indexOf(i) < 0 && l.removed.indexOf(i) < 0; })) vvLater("an item shown again");
    });
    document.querySelectorAll('[data-hl-strip^="day:"]').forEach(function () { vvLater("a part's last day"); });
    document.querySelectorAll('[data-hl-strip^="new:"]').forEach(function () { vvLater("a new item"); });
  }
  /* The things of the page are the page's own again: no extra stop for the keyboard, no name about changing it. */
  function vvPlain() {
    var seen = new Set();
    var add = function (n) { if (n && n.isConnected) seen.add(n); };
    slots.forEach(function (s) { add(s.node); add(s.stop); });
    document.querySelectorAll("[data-hl-editable],[data-hl-newdoc] [role=button]").forEach(function (n) {
      add(n);
      if (n.tagName === "DL") n.querySelectorAll("dt,dd").forEach(add);
      if (n.style.cursor) {
        var was = n.style.cursor;
        n.style.cursor = "";
        visitor.ops.push(function () { n.style.cursor = was; });
      }
    });
    seen.forEach(function (n) {
      VV_ATTRS.forEach(function (name) {
        /* The logo's name follows the business's, which may have changed. */
        if (name === "aria-label" && (n.hasAttribute("data-hl-logo") || (!vv.all.has(n) && /^(A|BUTTON|SUMMARY)$/.test(n.tagName)))) return;
        vvSet(n, name, (vv.own.get(n) || {})[name] || null);
      });
    });
  }

  /* The page as a publish makes it, as far as the page can draw it. The editor's own style is still on while the first steps look at what shows. */
  function vvSweep() {
    /* A page the editor cannot change has nothing drawn on it. */
    if (!st || dead) return;
    var items = vvCount();
    vvUnseen();
    vvNotice();
    ((st && st.lists) || []).forEach(function (l) { if (l.row) vvButtons(l); });
    var styles = document.querySelectorAll("#hl-edit-style,style[data-hl-style]");
    styles.forEach(function (s) { vvSet(s, "media", "not all"); });
    /* Whatever is drawn after all is never seen. */
    var net = el("style", "", "[data-hl-strip],[data-hl-sect=removed],[data-hl-sect=hidden],[data-hl-item=removed],[data-hl-item=hidden],[data-hl-docout]{display:none!important}");
    vvIn(net, document.head, null);
    document.querySelectorAll("[data-hl-strip]").forEach(function (h) { vvOut(vvOuter(h)); });
    vvEnded();
    document.querySelectorAll("[data-hl-sect=removed],[data-hl-sect=hidden],[data-hl-gone]").forEach(vvOut);
    document.querySelectorAll("[data-hl-docout]").forEach(function (n) {
      var li = n.closest("li");
      vvDrop(li && li !== n && li.querySelectorAll("[data-hl-doc]").length === 1 ? li : n);
    });
    document.querySelectorAll("[data-hl-item=removed],[data-hl-item=hidden]").forEach(vvDrop);
    vvLists();
    document.querySelectorAll("[data-hl-empty]").forEach(function (n) {
      var next = n.getAttribute("data-hl-f") === "/eyebrow" ? n.nextElementSibling : null;
      if (next && /^H[12]$/.test(next.tagName) && next.classList.contains(VV_UNDER_LINE)) vvSet(next, "class", next.className.replace(VV_UNDER_LINE, "").trim());
      vvDrop(n);
    });
    /* A list of days off the page had no place for yet, in the site's own look. */
    document.querySelectorAll('[data-block="business-details"] ' + SPECIAL_ROWS).forEach(function (dl) {
      if (!dl.hlOwn || !dl.hlOwn.none) return;
      vvSet(dl, "class", VV_DAYS);
      vvSet(dl, "style", null);
    });
    vvSideBySide(items);
    ((st && st.lists) || []).forEach(function (l) { if (!l.row) vvNumbers(l); });
    /* Questions the editor drew open so their words could be read start closed. */
    document.querySelectorAll("[data-hl-item=new] details,details[data-hl-item=new],[data-hl-newdoc] details,[data-hl-copied] details").forEach(function (d) { vvSet(d, "open", null); });
    vvPlain();
  }

  /* ---------- the one bar that stays ---------- */

  function vvBar() {
    var host = el("div", "");
    host.id = "hl-visit-host";
    host.style.cssText = "position:absolute;top:0;left:0;width:0;height:0";
    var root = host.attachShadow({ mode: "open" });
    addStyles(root);
    var bar = el("div", "bar");
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", VV_TITLE);
    /* The button keeps its place at the end of the row, whatever is said under it. */
    bar.style.display = "block";
    var row = el("div", "row");
    /* Beside each other at any width: on a small phone the words take two lines. */
    row.style.flexWrap = "nowrap";
    var title = el("span", "title", VV_TITLE);
    title.style.cssText = "min-width:0;flex:0 1 auto";
    row.appendChild(title);
    var back = button(VV_BACK, "primary last", function () { vvLeave({}); });
    back.style.flex = "none";
    row.appendChild(back);
    bar.appendChild(row);
    var later = el("p", "note", visitor.later.length === 0 ? "" : (visitor.later.length === 1 ? "One change shows only once you publish: " : "Some changes show only once you publish: ") + visitor.later.join(", ") + ".");
    later.hidden = visitor.later.length === 0;
    later.style.margin = "6px 0 0";
    bar.appendChild(later);
    var says = el("p", "");
    says.setAttribute("role", "status");
    says.style.margin = "0";
    bar.appendChild(says);
    var live = el("div", "sr");
    live.setAttribute("aria-live", "polite");
    bar.appendChild(live);
    root.appendChild(bar);
    document.body.appendChild(host);
    if (window.ResizeObserver) new ResizeObserver(function () { if (visitor && visitor.bar === bar) fitBody(); }).observe(bar);
    visitor.host = host;
    visitor.bar = bar;
    visitor.back = back;
    visitor.says = says;
    /* A region has to be on the page before what is said in it. */
    window.setTimeout(function () { live.textContent = "Showing the page as visitors will see it."; }, 50);
  }
  function vvSay(text) { visitor.says.textContent = text; }

  /* ---------- in and out ---------- */

  /* Where Back to editing leads: the screen it was opened from, this page and this place on it. */
  function vvHome() {
    var view = sh.open ? sh.view : "";
    var home = { path: location.pathname + location.search, draw: lay.inPlace && lay.home ? pagePath : "", from: view === "ready" ? "publish" : view === "changes" ? "changes" : "page", y: window.scrollY };
    var held = home.from === "publish" && LG.now ? Object.assign({ at: LG.list ? LG.list.at : 0, scroll: sh.body.scrollTop }, LG.now) : null;
    return { home: home, held: held };
  }
  /* The first section in sight stays where it is while what stood above it goes. */
  function vvSteady(run) {
    var from = topCover(null) + 40;
    var stood = [];
    document.querySelectorAll("main [data-hl-b]").forEach(function (n) { var r = n.getBoundingClientRect(); if (r.height > 0 && r.bottom > from) stood.push({ node: n, top: r.top }); });
    var moved = window.scrollY > 0;
    run();
    var still = stood.filter(function (s) { return s.node.isConnected; })[0];
    if (still && moved) window.scrollBy({ top: still.node.getBoundingClientRect().top - still.top, behavior: "instant" });
  }
  function seeAsVisitors() {
    if (visitor || !st || dead) return false;
    if (session || lay.busy || ui.stepping || pend || chatSending()) { sheetSay(BUSY_WORDS); return false; }
    var at = vvHome();
    if (showBefore) toggleBefore();
    if (sh.open) closeSheet({ keepHistory: true, noFocus: true, quiet: true });
    window.scrollTo({ top: at.home.y, behavior: "instant" });
    /* The phone's Back leaves the view: the sheet's own step in the browser's history is taken over, or one is made. */
    var step = function () {
      if (!visitor || sh.pushed) return;
      window.history.pushState({ hlSheet: 1 }, "");
      sh.pushed = true;
    };
    vvEnter(at.home, at.held);
    if (sh.ignorePop > 0) afterPop(step); else step();
    visitor.back.focus({ preventScroll: true });
    return true;
  }
  function vvEnter(home, held) {
    clearHover();
    clearTarget();
    visitor = { home: home, held: held, ops: [], later: [], stale: false, late: false, tour: false, host: null, bar: null };
    /* What waits for an open dialog to close waits for this too: a reload, a question of the site's. */
    openDialogs += 1;
    vvKeep(home);
    vvSteady(function () {
      /* A step that fails on a page nobody foresaw never leaves the owner without the way back. */
      try { vvSweep(); } catch (e) { vvLater("some of your changes"); }
      ui.host.style.display = "none";
      vvBar();
      fitBody();
    });
    var send = window.fetch;
    /* Nothing is sent for a visitor who is not there: a form or a code to look up says so instead. */
    window.fetch = function (input, init) {
      var method = String((init && init.method) || (input && input.method) || "GET").toUpperCase();
      if (!visitor || method === "GET" || method === "HEAD") return send.apply(window, arguments);
      vvSay(VV_LINES.form);
      return Promise.reject(new TypeError("Not sent"));
    };
    visitor.ops.push(function () { window.fetch = send; });
  }
  function vvLeave(opts) {
    var v = visitor;
    var y = v.home.y;
    var elsewhere = v.home.path !== location.pathname + location.search;
    if (elsewhere) {
      vvKeep(v.home, true);
      location.replace(v.home.path);
      return;
    }
    vvForget();
    for (var i = v.ops.length - 1; i >= 0; i--) v.ops[i]();
    v.host.remove();
    ui.host.style.display = "";
    visitor = null;
    openDialogs -= 1;
    if (v.stale) { applyLayout(); applyLists(); collect(); paintAll(); }
    update();
    positionMarks();
    var top = function () { window.scrollTo({ top: y, behavior: "instant" }); };
    top();
    if (v.late) poll();
    if (opts.quiet) { afterClose(); return; }
    vvOpen(v.home, v.held);
    if (!sh.open) {
      dropHistory();
      afterPop(top);
    }
    top();
    if (v.tour) tourResume();
  }
  /* The screen the view was opened from, with the keyboard on the button that was pressed. */
  function vvOpen(home, held) {
    if (home.from === "publish" && st.draft.count > 0) {
      vv.focus = true;
      if (held && held.wrote === LG.wrote) {
        LG.run += 1;
        lgOne(held.res, held.review, { every: true, at: held.at, scroll: held.scroll, again: true, quiet: true });
      } else reviewDraft();
    } else if (home.from === "changes") {
      showChanges();
      if (!ui.visit.hidden) ui.visit.focus({ preventScroll: true });
    } else {
      afterClose();
      if (line.wrap.isConnected && line.send.getClientRects().length > 0) line.send.focus({ preventScroll: true });
      else toBar();
    }
  }

  /* The screen before publishing has the button beside Publish; back from the view, the keyboard is on it. */
  var vvBaseOne = lgOne;
  lgOne = function (res, review, opts) {
    vvBaseOne(res, review, opts);
    var see = sh.body.querySelector("[data-act=visitor]");
    if (vv.focus && see) see.focus({ preventScroll: true });
    vv.focus = false;
  };

  /* ---------- while the view is on ---------- */

  /* Nothing of the editor draws: what changed meanwhile is drawn on the way back. */
  function vvHeld(run) {
    return function () {
      if (visitor) { visitor.stale = true; return undefined; }
      return run.apply(null, arguments);
    };
  }
  applyLayout = vvHeld(applyLayout);
  applyLists = vvHeld(applyLists);
  collect = vvHeld(collect);
  paintAll = vvHeld(paintAll);
  drawFurniture = vvHeld(drawFurniture);
  /* These run on their own (a resize, a moment later) and leave nothing undone. */
  function vvIdle(run) {
    return function () { return visitor ? undefined : run.apply(null, arguments); };
  }
  update = vvIdle(update);
  positionMarks = vvIdle(positionMarks);
  openThing = vvIdle(openThing);
  openSheet = vvIdle(openSheet);
  startEdit = vvIdle(startEdit);
  hintPlace = vvIdle(hintPlace);
  onHover = vvIdle(onHover);
  var vvBasePoll = poll;
  poll = function () { if (visitor) visitor.late = true; else vvBasePoll(); };
  var vvBaseTour = tourResume;
  tourResume = function () { if (visitor) visitor.tour = true; else vvBaseTour(); };
  /* The page keeps room at its foot for this bar alone. */
  var vvBaseFit = fitBody;
  fitBody = function () {
    if (!visitor) { vvBaseFit(); return; }
    var room = visitor.bar ? visitor.bar.offsetHeight : 0;
    document.body.style.paddingBottom = ui.basePad + room + "px";
    document.documentElement.style.scrollPaddingBottom = room + "px";
  };

  var VV_NOTHING = " It does nothing here.";
  var VV_LINES = {
    form: "For a visitor, this sends what they filled in." + VV_NOTHING,
    tel: "For a visitor, this starts a phone call." + VV_NOTHING,
    sms: "For a visitor, this starts a text message." + VV_NOTHING,
    mailto: "For a visitor, this starts an email." + VV_NOTHING,
    file: "For a visitor, this opens a file." + VV_NOTHING,
    demo: "For a visitor, this opens the demo." + VV_NOTHING,
    owner: "This link is for you, to sign in." + VV_NOTHING,
    web: "For a visitor, this opens another website." + VV_NOTHING,
    place: "For a visitor, this goes to a part of the page. It works once you publish.",
    none: "This leads somewhere once you publish.",
    stay: "This opens another page. This browser can't show it as visitors will see it, so you stay here."
  };
  /* Where a link would take a visitor: { line } for a place this view does not go, { here } for a place on this page, { page } for another page of the site. */
  function vvWhere(a) {
    var raw = String(a.getAttribute("href") || "");
    if (raw === "" || raw === "#") return { line: VV_LINES.none };
    if (raw === "@booking") return { line: VV_LINES.web };
    if (/^upload:/.test(raw)) return { line: VV_LINES.file };
    var url = null;
    try { url = new URL(raw, location.href); } catch (e) { return { line: VV_LINES.none }; }
    var app = /^(tel|sms|mailto):$/.exec(url.protocol);
    if (app) return { line: VV_LINES[app[1]] };
    if (url.origin !== location.origin) return { line: VV_LINES.web };
    if (a.hasAttribute("download") || /\.[a-z0-9]+$/i.test(url.pathname)) return { line: VV_LINES.file };
    if (/^\/(?:owner|_owner)(?:\/|$)/.test(url.pathname)) return { line: VV_LINES.owner };
    var demo = linkTo().demo;
    var flag = function (u) { return u.search.replace(/^\?/, "").split(/[=&]/)[0]; };
    if (demo && flag(url) !== "" && flag(url) === flag(new URL(demo, location.href))) return { line: VV_LINES.demo };
    var bare = function (p) { return p.replace(/(.)\/$/, "$1"); };
    if (bare(url.pathname) === bare(pagePath)) return { here: decodeURIComponent(url.hash.slice(1)) };
    return { page: url.pathname + url.search + url.hash, path: bare(url.pathname) };
  }
  function vvTap(e) {
    var t = e.target;
    if (t === visitor.host) return;
    vvSay("");
    var a = t.closest("a[href]");
    /* The menu, a folded question, a video: the page's own, and they work. */
    if (!a) return;
    /* The page's own menu still hears the click and closes; the site's router leaves a click alone that is stopped like this. */
    e.preventDefault();
    var to = vvWhere(a);
    if (to.line) { vvSay(to.line); return; }
    if (to.here !== undefined) {
      var spot = to.here === "" ? null : document.getElementById(to.here);
      if (to.here !== "" && !spot) { vvSay(VV_LINES.place); return; }
      if (!spot) { window.scrollTo({ top: 0, behavior: "instant" }); return; }
      spot.scrollIntoView({ block: "start", behavior: "instant" });
      if (!spot.matches("a[href],button,input,select,textarea,summary,[tabindex]")) vvSet(spot, "tabindex", "-1");
      spot.focus({ preventScroll: true });
      return;
    }
    /* In the demo a page that is new is drawn here and not loaded. */
    if (drawnHere(to.path) || (lay.inPlace && lay.home && to.path === lay.home.path)) { vvTurn(to.path); return; }
    if (vvKeep(visitor.home)) location.assign(to.page);
    else vvSay(VV_LINES.stay);
  }
  function vvTurn(path) {
    var home = visitor.home;
    vvLeave({ quiet: true });
    var turned = drawnHere(path) ? gotoNewPage(path) : (leaveNewPage(), refresh());
    Promise.resolve(turned).then(function () { vvEnter(home, null); });
  }

  var vvBaseTap = onTap;
  onTap = function (e) { if (visitor) vvTap(e); else vvBaseTap(e); };
  var vvBasePop = onPop;
  onPop = function () {
    if (!visitor || sh.ignorePop > 0) { vvBasePop(); return; }
    sh.pushed = false;
    vvLeave({});
  };
  window.addEventListener("keydown", function (e) {
    if (!visitor) return;
    var mine = e.target === visitor.host;
    if (e.key === "Escape") {
      /* The site's own open menu or box closes first. */
      if (!mine && document.querySelector("dialog[open],[aria-modal=true],header [aria-expanded=true]")) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      vvLeave({});
    } else if (!mine && (e.key === "Enter" || e.key === " ")) {
      /* The editor listens for these on every thing that can change; the page's own way of taking them needs no listener. */
      e.stopPropagation();
    }
  }, true);
  window.addEventListener("submit", function (e) {
    if (!visitor) return;
    e.preventDefault();
    e.stopPropagation();
    vvSay(VV_LINES.form);
  }, true);
  /* A form loads its check for robots once someone is in it: here nobody sends it. */
  window.addEventListener("focusin", function (e) {
    if (visitor && e.target && e.target.closest && e.target.closest("form")) e.stopPropagation();
  }, true);
  /* A page the browser kept as it was, from a view that has ended since. */
  window.addEventListener("pageshow", function (e) { if (e.persisted && visitor && !vvRead()) vvLeave({ quiet: true }); });

  freeVisitors = function () {
    /* When it has to wait, the box keeps the words and the line says why: never an ask. */
    if (seeAsVisitors()) lineClear();
    return true;
  };

  /* ---------- a page that opens in the view, and the way back from another page ---------- */

  var vvBaseStart = start;
  start = function () {
    vv.all = new WeakSet();
    vv.own = new WeakMap();
    document.querySelectorAll("body *").forEach(function (n) {
      vv.all.add(n);
      var had = {};
      var any = false;
      VV_ATTRS.forEach(function (name) { var v = n.getAttribute(name); if (v !== null) { had[name] = v; any = true; } });
      if (any) vv.own.set(n, had);
    });
    vv.from = vvRead();
    if (!vv.from) vvForget();
    vvBaseStart();
    if (vv.from && !vv.from.back) ui.host.style.display = "none";
  };
  /* The view was asked for, and the page cannot be drawn with the changes: the editor says why. */
  function vvGiveUp() {
    if (!vv.from) return;
    vv.from = null;
    vvForget();
    ui.host.style.display = "";
  }
  var vvBaseNoEdit = noEdit;
  noEdit = function () { vvBaseNoEdit(); var from = vv.from; if (from && !from.back) { vv.from = null; vvEnter(from.home, null); } else vvGiveUp(); };
  var vvBaseFailed = failed;
  failed = function (err, report) { vvGiveUp(); vvBaseFailed(err, report); };
  var vvBaseBegin = begin;
  begin = function (res) {
    var from = vv.from;
    vv.from = null;
    vvBaseBegin(res);
    if (!from) return;
    if (from.back) {
      vvForget();
      Promise.resolve(from.home.draw && drawnHere(from.home.draw) ? gotoNewPage(from.home.draw) : null).then(function () {
        window.scrollTo({ top: from.home.y, behavior: "instant" });
        vvOpen(from.home, null);
      });
      return;
    }
    /* Loaded again at the step this view made for itself: Back leaves the view. */
    if (window.history.state && window.history.state.hlSheet) sh.pushed = true;
    vvEnter(from.home, null);
  };
`;

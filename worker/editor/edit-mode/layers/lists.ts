// The lists layer of the owner's editor (Edit mode build 12, sections 7.1, 7.2, 7.5, 7.7 and 7.8), put in at /*HL_LISTS*/: a plain Add at the
// end of every list, a handle on every item with the item's own sheet, a new item walked line by line, the short forms of the
// collections, and the card's two other modes: a price and a date.
// Runs inside the editor's own function (script.ts), after the ask box; the demo has a twin in ../try-it/layers/.
// Same rules as script.ts: plain ES2020, no backticks or dollar-brace, nodes only through createElement and textContent.
export const LISTS_SCRIPT = String.raw`  /* ---------- lists, on the page (build 12): what the editor draws around a list's items ---------- */

  ICONS.dots = "M5 12h.01M12 12h.01M19 12h.01";
  function listsCss() {
    return [
      ".addrow{padding:8px 0}",
      "button.addone{display:block;width:100%;max-width:24rem;min-height:48px;border:2px dashed " + C.acc + ";color:" + C.acc2 + ";font-size:1rem;text-align:center}",
      ".addnote{max-width:24rem;margin:0;padding:8px 12px;border:1px solid " + C.line + ";border-radius:12px;background:" + C.white + ";color:" + C.muted + ";font:16px/1.4 system-ui,sans-serif}",
      "button.dots{display:flex;align-items:center;justify-content:center;width:44px;height:44px;padding:0;border:0;background:transparent}",
      ".dots span{display:flex;align-items:center;justify-content:center;width:36px;height:22px;border:1px solid " + C.acc + ";border-radius:999px;background:" + C.white + ";color:" + C.acc2 + "}",
      ".dots svg{stroke-width:4}",
      ".daynote{padding:8px 0}",
      ".valuerow{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:1.125rem}",
      ".valuerow input{flex:1 1 7rem;width:7rem;min-width:0;max-width:14rem;font-size:1.25rem}",
      "input[type=date]{min-height:44px;width:100%;font:inherit;padding:8px;border:1px solid " + C.edge + ";border-radius:12px;color:" + C.ink + ";background:" + C.white + "}",
      ".daybox{flex:1 1 9rem;min-width:0;font-size:1rem}",
      ".daybox input{display:block;width:100%;max-width:none;font-size:1rem}",
      ".sbody input[type=date],.sbody input[type=time]{width:100%}",
      ".newphoto{padding:4px 0 8px}",
      ".newphoto .row{flex-wrap:nowrap}",
      ".newphoto img{flex:none;width:64px;height:48px;object-fit:cover;border-radius:8px;background:" + C.soft + "}",
      ".newphoto textarea{min-height:3.5rem}",
      "label.tick{display:flex;align-items:flex-start;gap:10px;min-height:44px;margin:14px 0 0;padding:4px 0}",
      "label.tick input{flex:none;margin-top:2px}",
      "@media (max-width:360px){dialog.card .acts.two button{flex:1 1 100%}}"
    ];
  }
  function listsPageCss() {
    return "[data-hl-standin]{font-style:italic;opacity:.8}" +
      "[data-hl-newdoc]{cursor:pointer;position:relative}" +
      "[data-hl-newdoc]:not([data-hl-off])::before{content:'New, not published';position:absolute;z-index:4;left:0;bottom:calc(100% - 10px);max-width:calc(100% - 48px);padding:3px 10px;border-radius:10px;font:600 14px/1.3 system-ui,sans-serif;color:" + C.white + ";background:" + C.acc + "}" +
      "[data-hl-newdoc] [role=button]:focus-visible{outline:3px solid " + C.acc + ";outline-offset:3px}";
  }

  /* Everything drawn around the items now: hosts to take away again, and which element is which item. */
  var fur = { hosts: [], things: [], dates: {} };
  /* The item being added: drawn on the page, saved nowhere until its last Done. */
  var pend = null;
  var DOC_NODE = "[data-hl-doc]";

  function dropFurniture() {
    fur.hosts.forEach(function (h) { h.outer.remove(); });
    fur.hosts = [];
    fur.things = [];
    fur.dates = {};
    document.querySelectorAll("[data-hl-newdoc]").forEach(function (n) { n.remove(); });
  }
  function putHost(made, before, parent) {
    parent.insertBefore(made.outer, before);
    addStyles(made.root);
    fur.hosts.push(made);
    return made;
  }
  function putAfter(node, key) {
    var made = itemHost(node, key);
    /* In a grid it has a row of its own: half a phone's width is too narrow for its words. */
    made.outer.style.gridColumn = "1 / -1";
    return putHost(made, node.nextSibling, node.parentNode);
  }
  /* The list as the last answer has it: a sheet that stays open after a change holds the one from before. */
  function freshList(list) {
    var found = null;
    ((st && st.lists) || []).forEach(function (l) { if (l.block === list.block && l.pointer === list.pointer) found = l; });
    return found;
  }
  function lastOf(nodes) {
    return nodes.reduce(function (a, b) { return !a || (a.compareDocumentPosition(b) & 4) ? b : a; }, null);
  }
  function addButton(node, key, label, run) {
    var made = putAfter(node, "add:" + key);
    var row = el("div", "addrow");
    var b = button(label, "addone", run);
    b.setAttribute("data-act", "page-add");
    row.appendChild(b);
    made.root.appendChild(row);
    made.btn = b;
    made.key = key;
  }
  function addNote(node, key, text) {
    var made = putAfter(node, "note:" + key);
    made.root.appendChild(el("p", "addnote", text));
  }
  function focusAdd(key) {
    fur.hosts.forEach(function (h) { if (h.key === key && h.btn) h.btn.focus({ preventScroll: true }); });
  }

  /* The three dots at an item's top corner. The host takes no room: it is placed over the corner, inside the item so Tab meets it there. */
  function addHandle(thing) {
    var host = el("div", "");
    host.setAttribute("data-hl-strip", "options");
    host.style.cssText = "position:absolute;width:44px;height:44px;z-index:5;margin:0;padding:0";
    var made = { outer: host, root: host.attachShadow({ mode: "open" }), corner: thing.el };
    var b = button("", "dots", function () { openSheet(itemCtx(thing, b)); });
    var pill = el("span", "");
    pill.appendChild(icon("dots"));
    b.appendChild(pill);
    b.setAttribute("aria-label", thing.name + ": options");
    b.setAttribute("aria-haspopup", "dialog");
    made.root.appendChild(b);
    /* Words that are an item by themselves are typed over, so nothing is put inside them. */
    if (thing.el.hasAttribute("data-hl-f")) putHost(made, thing.el, thing.el.parentNode);
    else putHost(made, thing.el.firstChild, thing.el);
    made.btn = b;
    thing.btn = b;
    fur.things.push(thing);
  }
  /* Half above the item's top edge, so it covers neither the words nor a price at the end of the first line. */
  function positionHandles() {
    fur.hosts.forEach(function (h) {
      if (!h.corner) return;
      var r = h.corner.getBoundingClientRect();
      var from = h.outer.offsetParent;
      if (!from || r.width === 0) return;
      var o = from.getBoundingClientRect();
      h.outer.style.left = Math.round(r.right - 44 - o.left - from.clientLeft) + "px";
      h.outer.style.top = Math.round(r.top - (h.corner.hasAttribute("data-hl-f") ? 34 : 24) - o.top - from.clientTop) + "px";
    });
  }
  function docWord(kind) {
    var word = "";
    ((st && st.collections) || []).forEach(function (c) { if (c.kind === kind) word = c.word; });
    return cap(word || "item");
  }
  /* The elements of a collection's items in one section, in page order: the marked element, or the list item around it. */
  function docEls(wrap, kind) {
    return Array.prototype.filter.call(wrap.querySelectorAll(DOC_NODE), function (n) {
      return String(n.getAttribute("data-hl-doc")).indexOf("item:" + kind + "/") === 0;
    }).map(function (n) {
      var li = n.closest("li");
      return li && li !== n && wrap.contains(li) && li.querySelectorAll(DOC_NODE).length === 1 ? li : n;
    });
  }

  function drawFurniture() {
    dropFurniture();
    /* Nothing can be added or moved while a change goes live. */
    if (!pageEl || !st || lay.frozen || (st.draft && st.draft.published)) return;
    (st.lists || []).forEach(drawList);
    pageEl.querySelectorAll("[data-hl-b]").forEach(function (wrap) {
      var key = wrap.getAttribute("data-hl-b");
      var e = entryByKey(key);
      if (e && e.removed) return;
      if (key.charAt(0) === "@") drawWaiting(wrap, key);
      collectionsOf(key).forEach(function (c) { drawCollection(wrap, key, c); });
      drawDay(wrap, key);
    });
    furnitureShown();
    positionHandles();
  }
  /* Show before is the page as it was, so none of it shows there. */
  function furnitureShown() {
    fur.hosts.forEach(function (h) { h.outer.style.display = showBefore ? "none" : "block"; });
    handlesShown();
  }
  /* The dots are for a page at rest: while words are typed or the sheet is up they are out of the way. */
  function handlesShown() {
    var away = !!session || sh.open;
    fur.hosts.forEach(function (h) { if (h.corner) h.outer.style.visibility = away ? "hidden" : ""; });
  }
  function drawList(list) {
    var wrap = wrapOf(String(list.block));
    if (!wrap) return;
    var found = itemEls(wrap, list.pointer);
    var all = Object.keys(found.els).map(function (k) { return found.els[k]; });
    var last = lastOf(all);
    if (!last) return;
    list.refs.forEach(function (ref, place) {
      var n = found.els[ref];
      var mode = n ? n.getAttribute("data-hl-item") : "removed";
      if (mode === "removed" || mode === "hidden") return;
      addHandle({ el: n, list: list, ref: ref, doc: null, word: list.itemWord, name: itemName(list, typeof ref === "number" ? ref : place) });
    });
    var key = list.block + list.pointer;
    if (list.canAdd) addButton(last, key, "Add " + withA(itemOne(list)), function () { addItem(freshList(list) || list); });
    else addNote(last, key, "This list holds " + list.max + " " + itemMany(list) + ".");
  }
  /* A section that is not on the site yet: the draft keeps its words apart from its lists, so its lists wait. */
  function drawWaiting(wrap, key) {
    var seen = {};
    wrap.querySelectorAll("[data-hl-f]").forEach(function (n) {
      var m = ITEM_F.exec(n.getAttribute("data-hl-f") || "");
      if (m && m[3]) seen[m[1]] = true;
    });
    Object.keys(seen).forEach(function (pointer) {
      var els = itemEls(wrap, pointer).els;
      var last = lastOf(Object.keys(els).map(function (k) { return els[k]; }));
      if (last) addNote(last, key + pointer, "Publish this section first, then add to it.");
    });
  }
  function drawCollection(wrap, key, c) {
    var els = docEls(wrap, c.kind);
    var fresh = key.charAt(0) === "@";
    if (!fresh) els.forEach(function (n, i) {
      var marked = n.hasAttribute("data-hl-doc") ? n : n.querySelector(DOC_NODE);
      var item = docItemOfNode(marked);
      if (item && !docIsOut(item.key)) addHandle({ el: n, list: null, ref: null, doc: item, sectionKey: key, word: cap(c.word), name: cap(c.word) + " " + (i + 1) });
    });
    var last = lastOf(els);
    /* The design's own examples stand in a new part only until it has something of its own. */
    if (fresh) els.forEach(function (n) {
      if (((st && st.items) || []).some(function (it) { return it.kind === c.kind; })) n.setAttribute("data-hl-item", "hidden");
      else n.removeAttribute("data-hl-item");
    });
    ((st && st.items) || []).filter(function (it) { return it.kind === c.kind; }).forEach(function (it, i) {
      var n = drawDoc(els, it);
      var after = last || lastOf(Array.prototype.slice.call(wrap.querySelectorAll("[data-hl-f]")));
      if (!after) return;
      if (!n) { docStrip(after, it, c); return; }
      after.parentNode.insertBefore(n, after.nextSibling);
      last = n;
      addHandle({ el: n, list: null, ref: null, doc: { kind: it.kind, key: it.key, word: c.word }, fresh: it, col: c, sectionKey: key, word: cap(c.word), name: cap(c.word) + " " + (els.length + i + 1) });
    });
    if (!c.canAdd) return;
    var end = last || lastOf(Array.prototype.slice.call(wrap.querySelectorAll("[data-hl-f]")));
    if (end) addButton(end, key + c.kind, "Add " + withA(c.word), function () { openDocForm(c, null, key); });
  }
  /* With no item beside it to be drawn from, a new item is one plain button that opens its form again. */
  function docStrip(after, it, c) {
    var made = putAfter(after, "new:" + it.key);
    var row = el("div", "addrow");
    made.btn = button("New, not published: " + it.name, "act", function () { openDocForm(c, it, String(c.block)); });
    row.appendChild(made.btn);
    made.root.appendChild(row);
    made.key = "new:" + it.key;
  }

  /* ---------- drawing an item that is not on the site yet, from a copy of one beside it ---------- */

  var LEFT_MARKS = ["data-hl-editable", "data-hl-photo", "data-hl-changed", "data-hl-empty", "data-hl-editing", "data-hl-pop", "data-hl-target", "data-hl-hover", "data-hl-found", "data-hl-item", "data-hl-off", "data-hl-docout", "tabindex", "role", "aria-label", "aria-describedby", "contenteditable"];
  function plainCopy(node, suffix) {
    var c = node.cloneNode(true);
    Array.prototype.forEach.call(c.querySelectorAll("[data-hl-strip]"), function (n) { n.remove(); });
    [c].concat(Array.prototype.slice.call(c.querySelectorAll("*"))).forEach(function (n) {
      if (n.tagName === "DETAILS") n.setAttribute("open", "");
      if (n !== c && !n.hasAttribute("data-hl-f")) return;
      LEFT_MARKS.forEach(function (a) { n.removeAttribute(a); });
    });
    uniqueIds(c, suffix);
    return c;
  }
  /* A number the design draws beside each item (a step's) is the new item's own. */
  function renumber(node, place) {
    Array.prototype.forEach.call(node.querySelectorAll("[aria-hidden=true]"), function (n) {
      if (n.children.length === 0 && /^\d+$/.test(n.textContent.trim())) n.textContent = String(place);
    });
  }
  /* Of a list's items on the page, the one that shows the most of its lines: a copy of it has a place for every word. */
  function fullest(nodes) {
    var best = null;
    var most = -1;
    nodes.forEach(function (n) {
      var count = n.querySelectorAll("[data-hl-f]").length + (n.hasAttribute("data-hl-f") ? 1 : 0);
      if (count >= most) { best = n; most = count; }
    });
    return best;
  }
  function listTemplate(found) {
    return fullest(found.order.filter(function (k) { return k.charAt(0) !== "@" && found.els[k]; }).map(function (k) { return found.els[k]; }));
  }
  function initialsOf(name) {
    var parts = String(name).trim().split(/\s+/).filter(function (w) { return /^[A-Za-z]/.test(w); });
    return parts.length === 0 ? "" : (parts[0].charAt(0) + (parts.length > 1 ? parts[parts.length - 1].charAt(0) : "")).toUpperCase();
  }
  /* What the form's answers put in each place of the item, by the place's pointer. */
  function docWords(it) {
    var out = {};
    Object.keys(it.values).forEach(function (k) { if (it.values[k] !== "" && k !== "day" && k !== "time" && k !== "body" && k !== "url") out["/" + k] = it.values[k]; });
    if (it.values.day) out["/start"] = HLWhen.formatEventWhen(it.values.day + (it.values.time ? "T" + it.values.time : ""));
    return out;
  }
  function drawDoc(els, it) {
    var words1 = docWords(it);
    var from = null;
    var least = 1e9;
    els.forEach(function (n) {
      var here = Array.prototype.map.call(n.querySelectorAll("[data-hl-f]"), function (f) { return f.getAttribute("data-hl-f"); });
      var off = here.filter(function (p) { return !words1[p]; }).length + Object.keys(words1).filter(function (p) { return here.indexOf(p) < 0; }).length + (n.querySelector("img") ? 1 : 0);
      if (off < least) { from = n; least = off; }
    });
    if (!from) return null;
    var marked = from.hasAttribute("data-hl-doc") ? from : from.querySelector(DOC_NODE);
    var key = marked.getAttribute("data-hl-doc");
    var was = {};
    ((st && st.docs) || []).forEach(function (d) { if (d.key === key) d.fields.forEach(function (f) { if (typeof f.value === "string") was[f.pointer] = f.value; }); });
    var c = plainCopy(from, "d" + it.key.replace(/[^a-z0-9]/g, ""));
    var places = {};
    Array.prototype.forEach.call(c.querySelectorAll("[data-hl-f]"), function (f) { places[f.getAttribute("data-hl-f")] = f; });
    /* A design that does not mark a line (a post's card) still shows it: it is found by its words. */
    Object.keys(words1).forEach(function (p) {
      if (places[p] || !was[p]) return;
      Array.prototype.forEach.call(c.querySelectorAll("*"), function (n) { if (n.children.length === 0 && n.textContent.trim() === was[p].trim()) places[p] = n; });
    });
    Object.keys(places).forEach(function (p) {
      var n = places[p];
      n.removeAttribute("data-hl-f");
      if (words1[p]) renderText(n, words1[p]);
      else if (!n.querySelector("img")) n.remove();
    });
    Array.prototype.forEach.call(c.querySelectorAll("img"), function (n) { n.remove(); });
    Array.prototype.forEach.call(c.querySelectorAll("time"), function (n) { if (!it.values.day) n.textContent = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }); });
    var old = initialsOf(was["/name"] || "");
    if (old && it.values.name) Array.prototype.forEach.call(c.querySelectorAll("[aria-hidden=true]"), function (n) { if (n.children.length === 0 && n.textContent.trim() === old) n.textContent = initialsOf(it.values.name); });
    /* Its links lead to the item it was copied from. */
    Array.prototype.forEach.call(c.querySelectorAll("a[href]"), function (a) { a.removeAttribute("href"); });
    [c].concat(Array.prototype.slice.call(c.querySelectorAll(DOC_NODE))).forEach(function (n) { n.removeAttribute("data-hl-doc"); });
    c.setAttribute("data-hl-newdoc", it.key);
    c.setAttribute("data-hl-item", "new");
    var first = places["/name"] || places["/title"];
    if (first && words1[first === places["/name"] ? "/name" : "/title"]) {
      /* A heading stays a heading: the words inside it are the button. */
      var inside = el("span", "");
      while (first.firstChild) inside.appendChild(first.firstChild);
      first.appendChild(inside);
      first = inside;
      first.setAttribute("tabindex", "0");
      first.setAttribute("role", "button");
      first.setAttribute("aria-label", it.name + ", new, not published. Change it");
      first.addEventListener("keydown", function (e) {
        if (session || (e.key !== "Enter" && e.key !== " ")) return;
        e.preventDefault();
        var ctx = ctxFor(first);
        if (ctx) openThing(ctx);
      });
    }
    return c;
  }

  var listsBaseApply = applyLists;
  applyLists = function () {
    dropFurniture();
    /* The item just saved comes back from the answer, so the one drawn while it was typed goes. */
    if (pend && pend.sent) pend.el.remove();
    listsBaseApply();
    drawFurniture();
  };
  var listsBasePaint = paintLists;
  paintLists = function () {
    listsBasePaint();
    furnitureShown();
  };
  var listsBaseMarks = positionMarks;
  positionMarks = function () {
    listsBaseMarks();
    positionHandles();
  };

  var listsBaseUpdate = update;
  update = function () {
    listsBaseUpdate();
    handlesShown();
  };
  var listsBaseOpen = openSheet;
  openSheet = function (ctx, first) {
    listsBaseOpen(ctx, first);
    handlesShown();
  };
  var listsBaseTeardown = teardown;
  teardown = function (opts) {
    listsBaseTeardown(opts);
    handlesShown();
  };
  /* Back to normal before focus goes to the dots the sheet was opened from. */
  var listsBaseBack = focusBack;
  focusBack = function () {
    handlesShown();
    listsBaseBack();
  };

  /* ---------- which item is under a tap, and the item's own sheet ---------- */

  function thingAt(node) {
    var found = null;
    fur.things.forEach(function (t) { if (t.el.contains(node) && (!found || found.el.contains(t.el))) found = t; });
    return found;
  }
  function firstWordsOf(thing) {
    if (thing.fresh) return "\u201c" + cut(thing.fresh.name, 40) + "\u201d";
    var found = "";
    slots.forEach(function (s) {
      if (found || !s.node.isConnected || !thing.el.contains(s.node) || s.field.word === "Date") return;
      if (s.field.kind === "text") found = cut(visible(s, shown(s)), 40);
    });
    if (!found) slots.forEach(function (s) { if (!found && s.node.isConnected && thing.el.contains(s.node) && s.field.kind === "image") found = cut((shown(s) || {}).alt || "", 40); });
    if (!found) found = cut((thing.el.querySelector("h3") || thing.el).textContent, 40);
    return found ? "\u201c" + found + "\u201d" : "";
  }
  function itemCtx(thing, node) {
    var key = thing.list ? String(thing.list.block) : thing.sectionKey;
    var wrap = wrapOf(key);
    return { node: node || thing.btn, mark: thing.el, kind: "item", item: thing, slot: null, heading: "This " + thing.word.toLowerCase(), note: "", sectionKey: key, sectionName: wrap ? sectionName(wrap, key) : "", href: "", outDoc: null, alts: null };
  }
  /* The list and place of the item a sheet is about, as the list is now; null for anything else. */
  function itemHere(ctx) {
    if (!ctx) return null;
    var it = ctx.kind === "item" ? (ctx.item.list ? { list: ctx.item.list, ref: ctx.item.ref } : null) : itemOf(ctx.slot);
    if (!it) return null;
    var list = freshList(it.list);
    return list ? { list: list, ref: it.ref } : null;
  }
  var listsBaseCtx = ctxFor;
  ctxFor = function (t) {
    if (t && t.closest) {
      var made = t.closest("[data-hl-newdoc]");
      if (made) {
        var fresh = thingAt(made);
        return fresh ? { node: made.querySelector("[role=button]") || fresh.btn, mark: made, kind: "docform", col: fresh.col, fresh: fresh.fresh, slot: null, heading: "This " + fresh.word.toLowerCase(), note: "", sectionKey: fresh.sectionKey, sectionName: "", href: "", outDoc: null, alts: null } : null;
      }
    }
    var c = listsBaseCtx(t);
    /* Empty space inside an item is the item. The element around an item's lines (a list's li) is a words tag, but its space is no words. */
    var space = c && (c.kind === "section" || (c.kind === "fixed" && c.mark && c.mark.tagName !== "IMG" && !!c.mark.querySelector("[data-hl-f]")));
    if (!space) return c;
    var thing = thingAt(t);
    return thing ? itemCtx(thing) : c;
  };

  /* The four things one item can do, each off with its reason where it cannot. An item of a collection can only be taken out: the site orders those itself. */
  function itemPairs(host, ctx) {
    var why = lay.frozen ? FROZEN : "";
    var here = itemHere(ctx);
    if (here) {
      var list = here.list;
      var few = list.canRemove ? "" : "This section needs at least " + list.min + " " + (list.min === 1 ? itemOne(list) : itemMany(list)) + ", so this one can't be taken out.";
      var isNew = typeof here.ref !== "number" ? "This new " + itemOne(list) + " isn't published yet, so it can't be hidden. Remove it instead." : "";
      pairs(host, [
        [["Move up", "item-up", function () { moveItem(list, here.ref, "up"); }, moveWhy(list, here.ref, "up")], ["Move down", "item-down", function () { moveItem(list, here.ref, "down"); }, moveWhy(list, here.ref, "down")]],
        [["Hide", "item-hide", function () { toggleItem(list, here.ref, true, true); }, why || few || isNew], ["Remove", "item-out", function () { removeItem(list, here.ref); }, why || few]]
      ]);
      return true;
    }
    var doc = ctx.kind === "item" ? ctx.item.doc : docItemOf(ctx.slot);
    if (!doc || docIsOut(doc.key)) return false;
    var link = docLinkOf(doc);
    if (link) addAct(host, "Change the address", function () { sh.tile = "doc-link"; docLinkView(doc, link); }, "", "doc-link");
    addAct(host, "Remove", function () { takeOutDoc(doc, ctx.sectionKey); }, why, "doc-out").classList.add("mid");
    return true;
  }
  function itemMain(body, ctx) {
    itemPairs(body, ctx);
  }
  /* More, opened from a thing inside an item, starts with the item's own group. */
  function itemGroup(body, ctx) {
    if (ctx.outDoc) { addAct(body, "Take back this " + ctx.outDoc.word, function () { restoreDoc(ctx.outDoc); }, lay.frozen ? FROZEN : "", "doc-back"); return; }
    if (ctx.kind === "item" || !ctx.slot) return;
    var group = el("div", "grp");
    group.setAttribute("role", "group");
    group.setAttribute("aria-labelledby", "hl-item-label");
    var here = itemHere(ctx);
    var doc = here ? null : docItemOf(ctx.slot);
    if (!here && !doc) return;
    var head = el("h3", "part", here ? here.list.itemWord : cap(doc.word));
    head.id = "hl-item-label";
    group.appendChild(head);
    var thing = thingAt(ctx.slot.node);
    var words1 = thing ? firstWordsOf(thing) : "";
    if (words1) group.appendChild(el("p", "partsub", words1));
    if (itemPairs(group, ctx)) body.appendChild(group);
  }
  function moveItem(list, ref, dir) {
    return layoutCall({ action: "move-item", block: list.block, list: list.pointer, index: ref, direction: dir }, function () {
      announce("Moved " + (typeof ref === "number" ? itemName(list, ref).toLowerCase() : "the new " + itemOne(list)) + " " + dir + ", not published.");
      var thing = null;
      fur.things.forEach(function (t) { if (t.list && t.list.block === list.block && t.list.pointer === list.pointer && t.ref === ref) thing = t; });
      var stays = sh.open && (sh.view === "more" || (sh.view === "main" && sh.ctx.kind === "item"));
      if (thing && thing.el.scrollIntoView) thing.el.scrollIntoView({ block: "center", behavior: reduced() || stays ? "auto" : "smooth" });
      if (stays) {
        /* The sheet stays, so an item can go up twice. */
        if (sh.ctx.kind === "item" && thing) { sh.ctx = itemCtx(thing); sh.opener = thing.btn; setTarget(thing.el); }
        sh.keepFocus = "item-" + dir;
        if (sh.view === "more") moreView(sh.ctx); else renderMain();
        return;
      }
      closeSheet({ noFocus: true });
      if (thing) thing.btn.focus({ preventScroll: true });
      else focusMark(list.block);
    }, sheetSay);
  }

  /* ---------- the card's other modes ---------- */

  /* A card with its own boxes. spec: label, nodes, first (the box to start in), done (the main button's word), finish(next, outside), cancel, quiet. */
  function openBoxes(slot, spec) {
    if (showBefore) toggleBefore();
    var d = el("dialog", "card");
    d.setAttribute("aria-labelledby", "hl-card-label");
    var lab = el("p", "fld", spec.label);
    lab.id = "hl-card-label";
    var err = el("p", "err");
    err.id = "hl-card-err";
    err.setAttribute("role", "alert");
    var acts = el("div", "acts");
    var done = button(spec.done || "Done", "primary", function () { cardDone(); });
    acts.appendChild(done);
    acts.appendChild(button("Cancel", "", function () { cardCancel(); }));
    var live = el("div", "sr");
    live.setAttribute("aria-live", "polite");
    session = { slot: slot, raw: null, saving: false, card: d, ta: spec.first, err: err, acts: acts, live: live, done: done, measure: true, off: [], sel: null, finish: spec.finish, cancel: spec.cancel || null };
    session.quiet = spec.quiet ? quietRow(null, leaveWords) : el("div", "");
    [lab].concat(spec.nodes, [err, acts, session.quiet, live]).forEach(function (n) { d.appendChild(n); });
    d.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.isComposing && e.target.tagName === "INPUT") { e.preventDefault(); cardDone(); }
    });
    d.addEventListener("input", function () { err.textContent = ""; });
    if (slot.node.setAttribute) slot.node.setAttribute("data-hl-editing", "");
    cardUp(d);
    spec.first.focus({ preventScroll: true });
    update();
    window.requestAnimationFrame(cardPlace);
    window.setTimeout(cardPlace, 350);
  }
  var listsBaseDone = cardDone;
  cardDone = function (next) {
    if (!session || !session.card || !session.finish) { listsBaseDone(next); return; }
    var outside = session.outside === true;
    session.outside = false;
    if (!session.saving) session.finish(next, outside);
  };
  var listsBaseCancel = cardCancel;
  cardCancel = function () {
    if (session && session.card && session.cancel) { if (!session.saving) session.cancel(); return; }
    listsBaseCancel();
  };
  /* Keeps a value from a card with its own boxes, as Done keeps words. */
  function keepValue(slot, value, next) {
    var s = session;
    s.err.textContent = "";
    s.saving = true;
    commitTextOne(slot, value).then(function (r) {
      s.saving = false;
      if (!r.ok) { s.err.textContent = r.message; return; }
      closeCard();
      if (slot.drawn) drawFurniture();
      if (slot.drawn && fur.dates[slot.full]) fur.dates[slot.full].focus({ preventScroll: true });
      pop(slot.node);
      announce(CHANGED);
      if (next) next();
    }).catch(function (err) {
      s.saving = false;
      if (isSignin(err)) { closeCard(); signedOut(); } else s.err.textContent = NETWORK;
    });
  }

  /* ---------- a price is a price: the words around the number stay, and only the number is typed ---------- */

  var NOT_A_PRICE = "Type the price as a number, like 45 or 12.50.";
  function signOf(parts) {
    var before = /[$\u00a3\u20ac]\s?$/.exec(parts.before);
    var after = /^\s?[$\u00a3\u20ac]/.exec(parts.after);
    return { before: before ? before[0] : "", after: after ? after[0] : "", decimals: parts.decimals, grouped: parts.grouped, number: parts.number };
  }
  /* parts: the words around the number; now: the number there, or null for a new item; keep(text, next, outside) takes the new words. */
  function priceCard(slot, parts, now, opts, keep) {
    var row = el("div", "valuerow");
    var around = function (text) { if (text.trim() !== "") row.appendChild(el("span", "", text.trim())); };
    around(parts.before);
    var box = el("input", "");
    box.id = "hl-price-box";
    box.setAttribute("type", "text");
    box.setAttribute("inputmode", "decimal");
    box.setAttribute("autocomplete", "off");
    box.setAttribute("enterkeyhint", "done");
    box.setAttribute("aria-labelledby", "hl-card-label");
    box.setAttribute("aria-describedby", "hl-card-err");
    box.value = now === null ? "" : HLPrice.formatPrice(Object.assign({}, parts, { before: "", after: "" }), now);
    row.appendChild(box);
    around(parts.after);
    box.addEventListener("input", function () {
      var n = HLPrice.readTyped(box.value);
      if (!slot.nowhere && n !== null) { slot.node.removeAttribute("data-hl-standin"); renderText(slot.node, HLPrice.formatPrice(parts, n)); }
      cardPlace();
    });
    var ask = el("div", "");
    ask.hidden = true;
    openBoxes(slot, Object.assign({ label: slot.field.word, nodes: [row, ask], first: box }, opts, {
      finish: function (next, outside) {
        var s = session;
        /* The question waits for its own two buttons. */
        if (!ask.hidden) return;
        if (box.value.trim() === "" && now === null) { keep("", next, outside); return; }
        var n = HLPrice.readTyped(box.value);
        if (n === null) { s.err.textContent = NOT_A_PRICE; box.focus({ preventScroll: true }); return; }
        var text = HLPrice.formatPrice(parts, n);
        if (text.length > slot.field.max) { s.err.textContent = TOO_LONG; return; }
        if (now === null || !HLPrice.bigChange(now, n)) { keep(text, next, outside); return; }
        var sign = signOf(parts);
        var to = HLPrice.formatPrice(sign, n);
        clear(ask);
        var q = el("p", "", "That's a big change: " + HLPrice.formatPrice(sign, now) + " to " + to + ". Is that right?");
        q.id = "hl-price-ask";
        ask.appendChild(q);
        var acts = el("div", "acts two");
        var yes = button("Yes, " + to, "primary", function () { if (!s.saving) keep(text, next, outside); });
        yes.setAttribute("aria-describedby", q.id);
        acts.appendChild(yes);
        acts.appendChild(button("Fix it", "", function () {
          ask.hidden = true;
          s.acts.hidden = false;
          s.quiet.hidden = false;
          box.focus({ preventScroll: true });
          box.select();
        }));
        ask.appendChild(acts);
        ask.hidden = false;
        s.acts.hidden = true;
        s.quiet.hidden = true;
        s.err.textContent = "";
        s.measure = true;
        cardPlace();
        yes.focus({ preventScroll: true });
      }
    }));
    box.select();
  }

  /* ---------- a day is picked, never typed as words ---------- */

  function today() {
    var d = new Date();
    return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
  }
  function isDaySlot(slot) {
    return slot.field.kind === "date" || slot.field.kind === "datetime";
  }
  /* The day as the page writes it: an event's with its time (its end moves along), or the site's own word and the day. */
  function dayText(slot, value) {
    if (typeof value !== "string" || value === "") return "";
    if (slot.field.kind === "datetime") {
      var end = "";
      ((st && st.docs) || []).forEach(function (d) { if (d.key === slot.target) d.fields.forEach(function (f) { if (f.pointer === "/end" && typeof f.value === "string") end = f.value; }); });
      return HLWhen.formatEventWhen(value, end ? HLWhen.movedEnd(slot.field.value, value, end) : undefined);
    }
    var drawn = (slot.orig || []).map(function (n) { return n.textContent; }).join("");
    var word = /^(.*?)\s*(?:January|February|March|April|May|June|July|August|September|October|November|December)\b/.exec(drawn);
    return HLEnds.endLine(word && word[1] ? word[1] : "Ends", value, today());
  }
  function makeDaySlot(slot) {
    var node = slot.node;
    node.setAttribute("data-hl-editable", "");
    node.setAttribute("tabindex", "0");
    node.setAttribute("role", "button");
    node.setAttribute("aria-describedby", "hl-edit-hint");
    node.addEventListener("keydown", function (e) {
      if (session || (e.key !== "Enter" && e.key !== " ")) return;
      e.preventDefault();
      openFor(slot);
    });
    nameDay(slot);
  }
  function nameDay(slot) {
    slot.node.setAttribute("aria-label", slot.field.word + ": " + slot.node.textContent.trim());
  }
  function paintDay(slot, value, changed) {
    if (!changed) restoreText(slot);
    else slot.node.textContent = dayText(slot, value) || EMPTY_LINE;
    nameDay(slot);
  }
  function dayCard(slot) {
    var now = String(shown(slot) || "");
    var row = el("div", "valuerow");
    var make = function (label, type, value) {
      var lab = el("label", "daybox", label);
      var inp = el("input", "");
      inp.setAttribute("type", type);
      inp.setAttribute("aria-describedby", "hl-card-err");
      inp.value = value;
      lab.appendChild(inp);
      row.appendChild(lab);
      return inp;
    };
    var day = make("Day", "date", now.slice(0, 10));
    var time = now.length > 10 ? make("Time", "time", now.slice(11)) : null;
    openBoxes(slot, {
      label: slot.field.word,
      nodes: [row],
      first: day,
      quiet: true,
      /* The part has nothing of its own to go back to, so focus goes to what the editor drew, else to the part's mark. */
      cancel: slot.drawn ? function () {
        closeCard();
        if (fur.dates[slot.full]) fur.dates[slot.full].focus({ preventScroll: true });
        else focusMark(slot.full.split("/")[2]);
      } : null,
      finish: function (next) {
        var value = day.value === "" ? null : day.value + (time && time.value ? "T" + time.value : "");
        if (value === null && slot.field.required) { session.err.textContent = "Pick a day."; day.focus({ preventScroll: true }); return; }
        if (value === (now || null)) { closeCard(); if (next) next(); return; }
        keepValue(slot, value, next);
      }
    });
  }
  /* A part that can have a last day and has none shows nothing to tap, so its own sheet offers one. */
  function dayFieldOf(key) {
    var found = null;
    ((st && st.page && st.page.blocks) || []).forEach(function (b) {
      if (String(b.index) !== String(key)) return;
      b.fields.forEach(function (f) { if (f.kind === "date" && !f.required && !f.value && /^\/[^\/]+$/.test(f.pointer)) found = f; });
    });
    return found;
  }
  function daySlotOf(key, field, node) {
    var full = "/blocks/" + key + "/content" + field.pointer;
    return { node: node || wrapOf(key) || document.body, field: field, full: full, target: pagePath, ptr: full, orig: null, painted: false, arrow: "", hrefOrig: null, lookOrig: null, drawn: true };
  }
  function dayRow(host, ctx) {
    var key = ctx.sectionKey;
    var field = key === null || key === undefined || ctx.bare ? null : dayFieldOf(key);
    if (!field || shown(daySlotOf(key, field))) return;
    addAct(host, "Give it a last day", function () { giveDay(key, field, ctx); }, lay.frozen ? FROZEN : "", "last-day");
  }
  function giveDay(key, field, ctx) {
    closeSheet({ noFocus: true, quiet: true });
    dayCard(daySlotOf(key, field));
    if (session) session.ctx = ctx;
  }
  /* A last day given in this draft: the page has no place for it until it is published, so the editor writes it under the part's words. */
  function drawDay(wrap, key) {
    var field = dayFieldOf(key);
    if (!field) return;
    var value = shown(daySlotOf(key, field));
    var after = lastOf(Array.prototype.filter.call(wrap.querySelectorAll("[data-hl-f]"), function (n) { return !/\/label$/.test(n.getAttribute("data-hl-f")); }));
    if (!value || !after) return;
    var made = putAfter(after, "day:" + key);
    var row = el("div", "daynote");
    var text = dayText(daySlotOf(key, field), value);
    var b = made.btn = button(text, "", function () { giveDay(key, field, sectionCtx(wrap, key)); });
    b.setAttribute("aria-label", field.word + ": " + text);
    row.appendChild(b);
    made.root.appendChild(row);
    fur.dates["/blocks/" + key + "/content" + field.pointer] = b;
  }

  /* The card a value that is not plain words opens in; false for words. */
  function openValue(slot) {
    if (isDaySlot(slot)) { dayCard(slot); return true; }
    var parts = slot.field.word === "Price" ? HLPrice.parsePrice(String(visible(slot, shown(slot)))) : null;
    if (!parts) return false;
    priceCard(slot, parts, parts.number, { quiet: true }, function (text, next) {
      if (text === shown(slot)) { closeCard(); if (next) next(); return; }
      /* Never "also in 2 other places": two things that cost the same are still two things. */
      keepValue(slot, text, next);
    });
    slot.painted = true;
    return true;
  }
  /* Words a customer said are theirs: nothing here offers to rewrite them. */
  function isReview(slot) {
    return /^item:testimonials\//.test(String(slot.target));
  }

  /* ---------- a new item, line by line: nothing is saved until the last Done ---------- */

  function addItem(list) {
    closeSheet({ noFocus: true, quiet: true });
    if (session || pend || lay.busy || lay.frozen) return;
    if (showBefore) toggleBefore();
    var wrap = wrapOf(String(list.block));
    var found = wrap ? itemEls(wrap, list.pointer) : null;
    var from = found ? listTemplate(found) : null;
    var last = found ? lastOf(Object.keys(found.els).map(function (k) { return found.els[k]; })) : null;
    if (!from || !last) return;
    var node = plainCopy(from, "p" + list.block);
    renumber(node, list.refs.length + 1);
    node.setAttribute("data-hl-item", "new");
    pend = { list: list, el: node, values: {}, photos: {}, nodes: {}, names: {}, steps: [], at: 0, sent: false };
    var wanted = {};
    var photos = [];
    var lines = [];
    list.fields.forEach(function (f) {
      if (f.kind === "image") { if (f.required || list.needsPhoto) { photos.push(f); wanted[f.name] = f; } } else { lines.push(f); wanted[f.name] = f; }
    });
    [node].concat(Array.prototype.slice.call(node.querySelectorAll("[data-hl-f]"))).forEach(function (n) {
      var m = ITEM_F.exec(n.getAttribute("data-hl-f") || "");
      n.removeAttribute("data-hl-f");
      if (!m || m[1] !== list.pointer) return;
      var f = wanted[(m[3] || "").slice(1)];
      if (!f) { n.remove(); return; }
      pend.nodes[f.name] = n;
      if (f.kind === "image") Array.prototype.forEach.call(n.querySelectorAll("img"), function (i) { i.removeAttribute("srcset"); i.removeAttribute("sizes"); i.style.visibility = "hidden"; });
      else standIn(n, f);
    });
    list.fields.forEach(function (f) {
      /* Two lines that go by the same word (a step's two) are told apart by the names their changes go by. */
      var row = "";
      slots.forEach(function (s) { if (s.full.indexOf("/blocks/" + list.block + "/content" + list.pointer + "/") === 0 && s.full.slice(-f.name.length - 1) === "/" + f.name && s.field.row) row = s.field.row; });
      pend.names[f.name] = row.indexOf(", ") > 0 ? cap(row.split(", ")[1]) : f.word;
    });
    last.parentNode.insertBefore(node, last.nextSibling);
    /* An item that is only photos (a gallery's, a pair) is one screen, with its optional line on it. */
    if (photos.length > 0 && !lines.some(function (f) { return f.required; })) pend.steps = [{ photos: photos, lines: lines }];
    else {
      pend.steps = lines.map(function (f) { return { line: f }; });
      if (photos.length > 0) pend.steps.push({ photos: photos, lines: [] });
    }
    openStep(0);
  }
  /* The design's own example words, in grey, until the owner types. */
  function standIn(node, f) {
    renderText(node, f.example || f.word);
    node.setAttribute("data-hl-standin", "");
  }
  function pendSlot(f) {
    var node = pend.nodes[f.name];
    var full = "/blocks/" + pend.list.block + "/content" + pend.list.pointer + "/@0/" + f.name;
    return { node: node || pend.el, nowhere: !node, field: { pointer: full, kind: "text", word: f.word, label: f.word, max: f.max || 200, min: 1, required: f.required, value: pend.values[f.name] || "" }, full: full, target: pagePath, ptr: full, orig: null, painted: false, arrow: "", hrefOrig: null, lookOrig: null, pending: f };
  }
  function openStep(at, message) {
    pend.at = at;
    var step = pend.steps[at];
    var word = at === pend.steps.length - 1 ? "Done" : "Next";
    if (step.photos) photoStep(step, word);
    else if (step.line.kind === "date") dateStep(step.line, word);
    else {
      var slot = pendSlot(step.line);
      var twice = pend.list.fields.filter(function (f) { return f.word === step.line.word; }).length > 1;
      var label = (twice ? pend.names[step.line.name] : step.line.word) + (step.line.required ? "" : " (optional)");
      var sign = step.line.word === "Price" ? neighborSign() : null;
      if (sign) {
        var was = HLPrice.parsePrice(slot.field.value);
        priceCard(slot, sign, null, { label: label, done: word, cancel: dropPend }, function (text, next, outside) { keepLine(step.line, text, outside); });
        if (was) session.ta.value = String(was.number);
      } else {
        openCard(slot);
        session.card.querySelector("#hl-card-label").textContent = label;
        session.done.textContent = word;
        session.card.querySelector(".quietrow").remove();
        session.ta.setAttribute("enterkeyhint", word === "Next" ? "next" : "done");
        session.cancel = dropPend;
        session.finish = function (next, outside) {
          var raw = readRaw(session.ta);
          if (raw.length > room(slot)) { session.err.textContent = TOO_LONG; session.ta.focus({ preventScroll: true }); return; }
          keepLine(step.line, raw.trim(), outside);
        };
      }
    }
    if (message && session) session.err.textContent = message;
  }
  /* A new price is written the way the list writes its others: the same sign on the same side. */
  function neighborSign() {
    var found = null;
    var head = "/blocks/" + pend.list.block + "/content" + pend.list.pointer + "/";
    slots.forEach(function (s) {
      var parts = s.full.indexOf(head) === 0 && s.field.word === "Price" ? HLPrice.parsePrice(String(shown(s))) : null;
      if (parts) found = signOf(parts);
    });
    return found && (found.before || found.after) ? found : null;
  }
  function finishFirst() {
    session.err.textContent = "Finish this " + itemOne(pend.list) + ", or tap Cancel.";
    if (session.ta) session.ta.focus({ preventScroll: true });
  }
  /* A line typed: on to the next one, or the whole item is saved. A tap outside saves it whole, or not at all. */
  function keepLine(f, value, outside) {
    if (value === "" && f.required) {
      if (outside) finishFirst();
      else { session.err.textContent = f.kind === "date" ? "Pick a day." : "This line can't be empty."; session.ta.focus({ preventScroll: true }); }
      return;
    }
    pend.values[f.name] = value;
    if (outside) { if (pendWhole()) sendPend(); else finishFirst(); return; }
    if (pend.at === pend.steps.length - 1) { sendPend(); return; }
    var n = pend.nodes[f.name];
    closeCard();
    if (n && value === "") standIn(n, f);
    openStep(pend.at + 1);
  }
  function pendWhole() {
    return pend.steps.every(function (step) {
      if (step.photos) return step.photos.every(function (f) { return pend.photos[f.name] && pend.photos[f.name].alt.trim() !== ""; });
      return !step.line.required || !!pend.values[step.line.name];
    });
  }
  function dropPend() {
    var key = pend.list.block + pend.list.pointer;
    var node = pend.el;
    closeCard();
    node.remove();
    pend = null;
    positionMarks();
    focusAdd(key);
  }
  function sendPend() {
    var p = pend;
    var s = session;
    var list = p.list;
    var content = {};
    Object.keys(p.values).forEach(function (k) { if (p.values[k] !== "") content[k] = p.values[k]; });
    Object.keys(p.photos).forEach(function (k) { content[k] = { src: "upload:" + p.photos[k].id, alt: p.photos[k].alt.trim() }; });
    s.saving = true;
    s.err.textContent = "";
    s.done.setAttribute("aria-disabled", "true");
    p.sent = true;
    layoutCall({ action: "add-item", block: list.block, list: list.pointer, content: content }, function (res) {
      closeCard();
      pend = null;
      var node = lay.clones[list.block + "|" + list.pointer + "|" + String(res.id || "").replace("@", "")];
      announce("Added the new " + itemOne(list) + ", not published.");
      if (!node) return;
      if (node.scrollIntoView) node.scrollIntoView({ block: "center", behavior: reduced() ? "auto" : "smooth" });
      pop(node);
      var first = firstSlotIn(node);
      if (first) first.node.focus({ preventScroll: true });
    }, function (text) { s.err.textContent = text; }).then(function (ok) {
      if (ok || pend !== p) return;
      p.sent = false;
      s.saving = false;
      s.done.removeAttribute("aria-disabled");
      var said = s.err.textContent;
      /* Signed out: the bar says so, and it is behind the card. */
      if (!said) { dropPend(); return; }
      /* A refusal about an earlier line opens that line again. */
      var at = -1;
      p.steps.forEach(function (step, i) { if (at < 0 && step.line && said.indexOf(thisThing(step.line.word) + " ") === 0) at = i; });
      if (at >= 0 && at !== p.at) { closeCard(); openStep(at, said); }
    });
  }
  function dateStep(f, word) {
    var inp = el("input", "");
    inp.setAttribute("type", "date");
    inp.setAttribute("aria-labelledby", "hl-card-label");
    inp.value = pend.values[f.name] || "";
    openBoxes(pendSlot(f), { label: f.word + (f.required ? "" : " (optional)"), nodes: [inp], first: inp, done: word, cancel: dropPend, finish: function (next, outside) {
      var n = pend.nodes[f.name];
      if (n && inp.value) { n.removeAttribute("data-hl-standin"); n.textContent = HLEnds.endLine("", inp.value, today()).trim(); }
      keepLine(f, inp.value, outside);
    } });
  }
  /* The photos of a new item, each with its description, and the optional lines of an item that is only photos. */
  function photoStep(step, word) {
    var one = itemOne(pend.list);
    var nodes = [];
    var parts = step.photos.map(function (f, i) {
      var name = pend.names[f.name];
      var box = el("div", "newphoto");
      box.setAttribute("role", "group");
      box.setAttribute("aria-label", name);
      if (step.photos.length > 1) box.appendChild(el("p", "sub", name));
      var row = el("div", "row");
      var thumb = el("img", "");
      thumb.setAttribute("alt", "");
      thumb.hidden = true;
      var choose = button("Choose a photo", "primary", null);
      choose.setAttribute("data-act", "choose");
      row.appendChild(thumb);
      row.appendChild(choose);
      box.appendChild(row);
      var note = el("p", "help");
      note.setAttribute("role", "status");
      box.appendChild(note);
      var said = el("div", "");
      said.hidden = true;
      var lab = el("label", "fld", "Describe the photo");
      var alt = el("textarea", "");
      alt.id = "hl-new-alt-" + i;
      lab.setAttribute("for", alt.id);
      alt.setAttribute("maxlength", "200");
      alt.setAttribute("rows", "2");
      alt.setAttribute("aria-describedby", alt.id + "-h hl-card-err");
      var help = el("p", "help", "Say what the photo shows, for people who can't see it.");
      help.id = alt.id + "-h";
      [lab, alt, help].forEach(function (n) { said.appendChild(n); });
      box.appendChild(said);
      alt.addEventListener("input", function () { if (pend.photos[f.name]) pend.photos[f.name].alt = alt.value; });
      if (!BOOT.uploadsOn) {
        var off = el("p", "why", NO_UPLOADS);
        off.id = "hl-new-off-" + i;
        choose.setAttribute("aria-disabled", "true");
        choose.setAttribute("aria-describedby", off.id);
        box.appendChild(off);
      } else choose.addEventListener("click", function () {
        if (choose.getAttribute("aria-disabled") === "true") return;
        var p = pend;
        var s = session;
        chooseFile("image/*", function (input) {
          upload(input, {
            error: function (text) { s.err.textContent = text || ""; },
            busy: function (on) { s.waits = (s.waits || 0) + (on ? 1 : -1); busyOf(choose)(on); },
            close: function () { if (pend === p) dropPend(); },
            done: function (rec) {
              if (pend !== p || session !== s) return;
              note.textContent = "";
              p.photos[f.name] = { id: rec.id, alt: alt.value };
              thumb.hidden = false;
              said.hidden = false;
              choose.classList.remove("primary");
              var img = p.nodes[f.name] ? p.nodes[f.name].querySelector("img") : null;
              if (img) { img.setAttribute("src", previewUrl("upload:" + rec.id)); img.setAttribute("alt", ""); img.style.visibility = ""; img.style.objectPosition = "center"; }
              s.measure = true;
              cardPlace();
              alt.focus({ preventScroll: true });
            }
          }, thumb, note, { id: null });
        }, s.card);
      });
      nodes.push(box);
      return { f: f, choose: choose, alt: alt };
    });
    var boxes = step.lines.filter(function (f) { return f.kind === "text"; }).map(function (f, i) {
      var lab = el("label", "fld", f.word + " (optional)");
      var inp = el("input", "");
      inp.id = "hl-new-line-" + i;
      inp.setAttribute("type", "text");
      inp.setAttribute("autocomplete", "off");
      lab.setAttribute("for", inp.id);
      nodes.push(lab, inp);
      var n = pend.nodes[f.name];
      inp.addEventListener("input", function () {
        if (!n) return;
        if (inp.value === "") standIn(n, f);
        else { n.removeAttribute("data-hl-standin"); n.textContent = inp.value; }
      });
      return { f: f, inp: inp };
    });
    openBoxes({ node: pend.el, field: { word: "Photo" }, full: "new", target: pagePath, ptr: "", arrow: "" }, {
      label: "New " + one, nodes: nodes, first: parts[0].choose, done: word, cancel: dropPend,
      finish: function (next, outside) {
        var s = session;
        if (s.waits > 0) return;
        for (var i = 0; i < parts.length; i++) {
          var got = pend.photos[parts[i].f.name];
          if (got && got.alt.trim() !== "") continue;
          if (outside) { finishFirst(); return; }
          s.err.textContent = got ? "Describe the photo so people who can't see it know what it shows." : "Choose a photo first.";
          (got ? parts[i].alt : parts[i].choose).focus({ preventScroll: true });
          return;
        }
        for (var j = 0; j < boxes.length; j++) {
          if (boxes[j].inp.value.trim().length > boxes[j].f.max) { s.err.textContent = TOO_LONG; boxes[j].inp.focus({ preventScroll: true }); return; }
          pend.values[boxes[j].f.name] = boxes[j].inp.value.trim();
        }
        if (outside && !pendWhole()) { finishFirst(); return; }
        sendPend();
      }
    });
  }
  var listsBaseCardPaint = cardPaint;
  cardPaint = function () {
    var slot = session && session.card ? session.slot : null;
    if (!slot || !slot.pending) { listsBaseCardPaint(); return; }
    var raw = readRaw(session.ta);
    if (!slot.nowhere) {
      if (raw.trim() === "") standIn(slot.node, slot.pending);
      else { slot.node.removeAttribute("data-hl-standin"); renderText(slot.node, raw); }
    }
    limitPaint();
  };
  /* The words of an item that is saved nowhere yet cannot be asked about. */
  var listsBaseSuggestOk = suggestOk;
  suggestOk = function (slot) { return !slot.pending && listsBaseSuggestOk(slot); };

  /* ---------- a new item of a collection: its short form, in one screen with one Save ---------- */

  var CONSENT = "These are a real customer's words and they said I can use them.";
  var CONSENT_OFF = "Tick the box to say these are a real customer's words.";
  /* From the page: the form is the sheet's first screen. item is one added in this draft, to change it again. */
  function openDocForm(c, item, sectionKey) {
    if (session || lay.busy) return;
    var opener = null;
    fur.hosts.forEach(function (h) { if (h.key === (item ? "new:" + item.key : sectionKey + c.kind)) opener = h.btn; });
    openSheet({ node: opener || ui.more, mark: opener ? opener.getRootNode().host : null, kind: "docform", col: c, fresh: item, slot: null, heading: "This " + c.word, note: "", sectionKey: sectionKey, sectionName: "", href: "", outDoc: null, alts: null });
  }
  function addDocView(c, item) {
    var err = el("p", "err");
    err.setAttribute("role", "alert");
    err.id = "hl-doc-err";
    var host = el("div", "");
    var inputs = {};
    var helps = {};
    c.fields.forEach(function (f) {
      var id = "hl-doc-" + f.name;
      var long = f.kind === "text" && f.max >= 300;
      var inp = el(long ? "textarea" : "input", "");
      inp.id = id;
      if (!long) inp.setAttribute("type", f.kind === "date" || f.kind === "time" ? f.kind : "text");
      if (f.kind !== "date" && f.kind !== "time") inp.setAttribute("maxlength", String(f.max));
      inp.setAttribute("autocomplete", "off");
      if (f.kind === "video" || f.kind === "audio") { inp.setAttribute("inputmode", "url"); inp.setAttribute("autocapitalize", "off"); }
      if (item) inp.value = item.values[f.name] || "";
      var lab = el("label", "fld", f.label);
      lab.setAttribute("for", id);
      host.appendChild(lab);
      if (f.help) {
        var h = el("p", "help", f.help);
        h.id = id + "-h";
        host.appendChild(h);
        helps[f.name] = h.id;
        inp.setAttribute("aria-describedby", h.id);
      }
      host.appendChild(inp);
      inputs[f.name] = inp;
    });
    var tick = null;
    var off = null;
    var go = button("Save", "primary", function () {
      if (go.getAttribute("aria-disabled") === "true") { if (off && !off.hidden) announce(CONSENT_OFF); return; }
      var values = {};
      c.fields.forEach(function (f) { values[f.name] = inputs[f.name].value.replace(/[\r\n\u2028\u2029]+/g, " "); });
      err.textContent = "";
      c.fields.forEach(function (f) {
        inputs[f.name].removeAttribute("aria-invalid");
        if (helps[f.name]) inputs[f.name].setAttribute("aria-describedby", helps[f.name]);
        else inputs[f.name].removeAttribute("aria-describedby");
      });
      var body = item ? { action: "change-doc", key: item.key, values: values } : { action: "add-doc", kind: c.kind, values: values };
      if (tick) body.consent = tick.checked;
      layoutCall(body, function (res) {
        closeSheet({ noFocus: true });
        announce((item ? "Changed the new " : "Added the new ") + c.word + ", not published.");
        var key = res.item || (item && item.key);
        var node = document.querySelector('[data-hl-newdoc="' + key + '"]');
        if (!node) { focusAdd("new:" + key); return; }
        node.scrollIntoView({ block: "center", behavior: reduced() ? "auto" : "smooth" });
        pop(node);
        var first = node.querySelector("[role=button]");
        if (first) first.focus({ preventScroll: true });
      }, function (t) {
        err.textContent = t;
        if (!t) return;
        /* The field at fault: the first one the message names, else the address or the day. */
        var at = null;
        var atIndex = -1;
        c.fields.forEach(function (f) {
          var i = t.indexOf('"' + f.label + '"');
          if (i >= 0 && (atIndex < 0 || i < atIndex)) { at = f; atIndex = i; }
        });
        if (!at) c.fields.forEach(function (f) { if (!at && f.kind !== "text") at = f; });
        var bad = inputs[(at || c.fields[0]).name];
        bad.setAttribute("aria-invalid", "true");
        bad.setAttribute("aria-describedby", (helps[(at || c.fields[0]).name] ? helps[(at || c.fields[0]).name] + " " : "") + err.id);
        bad.focus({ preventScroll: true });
      });
    });
    var acts = el("div", "acts");
    if (c.kind === "testimonials") {
      var lab2 = el("label", "tick");
      tick = el("input", "");
      tick.setAttribute("type", "checkbox");
      lab2.appendChild(tick);
      lab2.appendChild(el("span", "", CONSENT));
      host.appendChild(lab2);
      off = el("p", "why", CONSENT_OFF);
      off.id = "hl-doc-off";
      var ready = function () {
        off.hidden = tick.checked;
        if (tick.checked) { go.removeAttribute("aria-disabled"); go.removeAttribute("aria-describedby"); }
        else { go.setAttribute("aria-disabled", "true"); go.setAttribute("aria-describedby", off.id); }
      };
      tick.addEventListener("change", ready);
      ready();
    }
    acts.appendChild(go);
    host.appendChild(acts);
    if (off) host.appendChild(off);
    if (item) {
      var out = button("Remove", "", function () { takeOutDoc({ kind: item.kind, key: item.key, word: c.word }, sh.ctx.sectionKey); });
      out.setAttribute("data-act", "doc-out");
      acts.appendChild(out);
    }
    showView({ id: "add-doc", title: item ? cap(c.word) : "Add " + withA(c.word), sub: item ? "New, not published" : "", nodes: [host, err], focus: inputs[c.fields[0].name], form: true });
    sh.err = err;
  }`;

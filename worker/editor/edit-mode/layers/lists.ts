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
      "button.dots{display:flex;align-items:flex-start;justify-content:center;width:44px;height:44px;padding:0;border:0;background:transparent}",
      ".dots span{display:flex;align-items:center;justify-content:center;width:36px;height:22px;border:1px solid " + C.acc + ";border-radius:999px;background:" + C.white + ";color:" + C.acc2 + "}",
      ".dots svg{stroke-width:4}",
      /* These sit on the site's own page, which can be dark: the ring stands on white, like the ring of the words. */
      "button.addone:focus-visible,button.dots:focus-visible{box-shadow:0 0 0 7px " + C.white + "}",
      ".daynote{padding:8px 0}",
      ".dayoffer{margin:4px 0}",
      ".dayoffer .quietbtn{padding-left:0}",
      ".endline{margin:8px 0 0;color:" + C.ink + "}",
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
    return "[data-hl-standin]{min-width:3em;min-height:1.2em;border-radius:6px;background:rgba(109,40,217,.14)}" +
      "[data-hl-standin=inline]{display:inline-block;min-width:5em;vertical-align:middle}" +
      "[data-hl-skipped]{display:none!important}" +
      "[data-hl-newdoc]{cursor:pointer;position:relative}" +
      "[data-hl-newdoc]:not([data-hl-off])::before{content:'New, not published';position:absolute;z-index:4;left:0;bottom:calc(100% - 10px);max-width:calc(100% - 48px);padding:3px 10px;border-radius:10px;font:600 14px/1.3 system-ui,sans-serif;color:" + C.white + ";background:" + C.acc + "}" +
      "[data-hl-newdoc][data-hl-nophoto]:not([data-hl-off])::before{bottom:100%}" +
      "[data-hl-newdoc] [role=button]:focus-visible{outline:3px solid " + C.acc + ";outline-offset:3px;box-shadow:0 0 0 7px " + C.white + "}";
  }

  /* Everything drawn around the items now: hosts to take away again, and which element is which item. */
  var fur = { hosts: [], things: [], dates: {}, sorts: [] };
  /* The item being added: drawn on the page, saved nowhere until its last Done. */
  var pend = null;
  var DOC_NODE = "[data-hl-doc]";

  function dropFurniture() {
    fur.hosts.forEach(function (h) { h.outer.remove(); });
    fur.hosts = [];
    fur.things = [];
    fur.dates = {};
    fur.sorts = [];
    document.querySelectorAll("[data-hl-newdoc]").forEach(function (n) { n.remove(); });
  }
  function putHost(made, before, parent) {
    parent.insertBefore(made.outer, before);
    addStyles(made.root);
    fur.hosts.push(made);
    return made;
  }
  /* A table's row or cell and a term have nothing after them but their own kind: what is drawn there goes after the whole table or list. */
  function outOf(node) {
    var home = node.parentNode;
    if (/^(TABLE|THEAD|TBODY|TFOOT|TR)$/.test(home.tagName)) return home.closest("table");
    if (home.tagName === "DL") return home;
    return inTerms(home) ? home.parentNode : node;
  }
  function putAfter(last, key) {
    var node = outOf(last);
    /* The dots that had to stand after the table too (cornerHome) come first, in the order of the items. */
    if (node !== last) while (fur.hosts.some(function (h) { return h.corner && h.outer === node.nextSibling; })) node = node.nextSibling;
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
  /* The heading of a part of the page, for the names of the controls drawn in it: two lists of one kind are told apart by it. */
  function partOf(wrap, key) {
    return sectionName(wrap, key).replace(/^\u201c([^\u201c\u201d]*)\u201d$/, "$1");
  }
  /* What the Add under a list is called. */
  function addLabel(list) { return "Add " + withA(itemOne(list)); }
  function addButton(node, key, label, part, run, note) {
    var made = putAfter(node, "add:" + key);
    if (note) made.root.appendChild(el("p", "addnote", note));
    var row = el("div", "addrow");
    var b = button(label, "addone", function () { afterWords(run); });
    b.setAttribute("data-act", "page-add");
    if (part) b.setAttribute("aria-label", label + (/\?$/.test(label) ? " In " : " to ") + part);
    row.appendChild(b);
    made.root.appendChild(row);
    made.btn = b;
    made.key = key;
  }
  /* Words being typed are kept first, as Done keeps them. */
  function afterWords(run) {
    if (!session) run();
    else if (session.card) cardDone(run);
    else finishEdit(true, run);
  }
  function focusAdd(key) {
    fur.hosts.forEach(function (h) { if (h.key === key && h.btn) h.btn.focus({ preventScroll: true }); });
  }

  function nameThing(thing) {
    var words1 = ownWordsOf(thing);
    thing.btn.setAttribute("aria-label", (words1 || thing.name) + ": options");
    thing.says.textContent = words1 ? thing.name + (thing.part ? ", in " + thing.part : "") : thing.part ? "In " + thing.part : "";
  }
  /* The first words an item shows, cut at 40 letters; "" for one that shows none, such as a photo. A post's title is in no field here, so there it is read off the page. */
  function ownWordsOf(thing) {
    if (thing.fresh) return cutWords(thing.fresh.name, 40);
    var found = "";
    /* A word every item of the list shows ("Before") is not its own. */
    var mine = thing.list ? "/blocks/" + thing.list.block + "/content" + thing.list.pointer + "/" : "";
    slots.forEach(function (s) {
      if (!found && s.node.isConnected && thing.el.contains(s.node) && s.full.indexOf(mine) === 0 && s.field.kind === "text" && s.field.word !== "Date") found = cutWords(visible(s, shown(s)), 40);
    });
    var head = found || thing.list ? null : thing.el.querySelector("h2,h3,h4");
    return found || (head ? cutWords(head.textContent, 40) : "");
  }
  /* Where an item's dots stand in the page, so Tab meets them at the item: inside it, or in the first cell or term of its own that is not itself typed over. */
  function cornerHome(thing) {
    var item = thing.el;
    var mark = item.hasAttribute("data-hl-f");
    if (/^(TBODY|TR|DL)$/.test(item.tagName) || inTerms(item)) {
      return Array.prototype.filter.call(cornerOf(thing) === item ? item.querySelectorAll("td,th,dt,dd") : [cornerOf(thing)], function (n) { return !n.hasAttribute("data-hl-f"); })[0] || null;
    }
    return mark ? null : item;
  }
  /* What an item's dots stand at the corner of: the item, or its own first term where a list of terms has no element around each item. */
  function cornerOf(thing) {
    if (thing.el.tagName !== "DL" || !thing.list) return thing.el;
    var mine = "/blocks/" + thing.list.block + "/content" + thing.list.pointer + "/" + thing.ref;
    var own = slots.filter(function (s) { return thing.el.contains(s.node) && (s.full === mine || s.full.indexOf(mine + "/") === 0); })[0];
    return (own && own.node.closest("dt,dd")) || thing.el;
  }
  /* The three dots at an item's top corner. The host takes no room: it is placed over the corner, inside the item so Tab meets it there. */
  function addHandle(thing) {
    var host = el("div", "");
    host.setAttribute("data-hl-strip", "options");
    host.style.cssText = "position:absolute;width:44px;height:44px;z-index:5;margin:0;padding:0";
    var made = { outer: host, root: host.attachShadow({ mode: "open" }), corner: cornerOf(thing) };
    var b = button("", "dots", function () { openSheet(itemCtx(thing, b)); });
    var pill = el("span", "");
    pill.appendChild(icon("dots"));
    b.appendChild(pill);
    /* Named by its own first words (nameThings), and by its kind and place where it has none; the place and the part are read after. */
    thing.says = el("span", "sr");
    thing.says.id = "hl-dots-part";
    made.root.appendChild(thing.says);
    b.setAttribute("aria-describedby", thing.says.id);
    b.setAttribute("aria-haspopup", "dialog");
    made.root.appendChild(b);
    var home = cornerHome(thing);
    var out = outOf(thing.el);
    if (home) putHost(made, home.firstChild, home);
    else if (out !== thing.el) {
      while (fur.hosts.some(function (h) { return h.outer === out.nextSibling; })) out = out.nextSibling;
      putHost(made, out.nextSibling, out.parentNode);
    } else {
      /* Words that are an item by themselves are typed over, so nothing is put inside them. */
      var up = thing.el.parentNode;
      if (up.tagName === "UL" || up.tagName === "OL") {
        made.outer = el("li", "");
        made.outer.style.cssText = host.style.cssText + ";list-style:none";
        host.style.cssText = "display:block";
        made.outer.appendChild(host);
      }
      putHost(made, thing.el, up);
    }
    made.btn = b;
    thing.btn = b;
    fur.things.push(thing);
    nameThing(thing);
  }
  /* Half above the item's top edge, so it covers no price at the end of the first line; and never up over the end of what stands above, which is another thing to tap. The dots keep their place where the target moves down. */
  function positionHandles() {
    var above = [];
    fur.hosts.forEach(function (h) {
      if (!h.corner) return;
      var r = h.corner.getBoundingClientRect();
      var from = h.outer.offsetParent;
      if (!from || r.width === 0) return;
      var wrap = h.corner.closest("[data-hl-b]");
      var seen = null;
      above.forEach(function (x) { if (x.wrap === wrap) seen = x; });
      if (!seen) {
        seen = { wrap: wrap, all: Array.prototype.map.call(wrap ? wrap.querySelectorAll("[data-hl-f],svg,img,button") : [], function (n) { return { node: n, r: n.getBoundingClientRect() }; }) };
        above.push(seen);
      }
      var want = r.top - (h.corner.hasAttribute("data-hl-f") ? 34 : 24);
      var top = want;
      seen.all.forEach(function (x) {
        if (x.r.width === 0 || x.r.height === 0 || h.corner.contains(x.node) || x.r.right <= r.right - 44 || x.r.left >= r.right) return;
        if (x.r.bottom <= r.top + 2 && x.r.bottom > top) top = Math.min(r.top, x.r.bottom);
      });
      h.btn.style.paddingTop = Math.max(0, Math.round(11 - (top - want))) + "px";
      var o = from.getBoundingClientRect();
      h.outer.style.left = Math.round(r.right - 44 - o.left - from.clientLeft) + "px";
      h.outer.style.top = Math.round(top - o.top - from.clientTop) + "px";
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

  /* A new page that holds only its name: one plain way on under it, to the list of sections. */
  function drawFirstPart() {
    var live = ((st && st.newPages) || []).some(function (p) { return p.path === pagePath; }) && st.layout ? liveEntries() : [];
    var wrap = live.length === 1 ? wrapOf(live[0].key) : null;
    var title = wrap ? wrap.querySelector("h1") : null;
    if (!title) return;
    addButton(title, "part", "Add a part to this page", "", function () {
      var b = fur.hosts.filter(function (h) { return h.key === "part"; })[0];
      openSheet(Object.assign(sectionCtx(wrap, live[0].key), b ? { node: b.btn } : {}), "more");
      sh.tile = "new";
      openPickerView(live[0], true);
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
      collectionsOf(key).forEach(function (c) { drawCollection(wrap, key, c); });
      drawDay(wrap, key);
      drawEnded(wrap, key, e);
    });
    drawFirstPart();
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
    var part = partOf(wrap, String(list.block));
    /* Numbered as they stand on the page, whatever was moved. */
    var here = list.refs.filter(function (ref) {
      var mode = found.els[ref] ? found.els[ref].getAttribute("data-hl-item") : "removed";
      return mode !== "removed" && mode !== "hidden";
    });
    here.forEach(function (ref, place) {
      addHandle({ el: found.els[ref], list: list, ref: ref, doc: null, word: list.itemWord, place: place + 1, total: here.length, part: part, name: list.itemWord + " " + (place + 1) + " of " + here.length });
    });
    var key = list.block + list.pointer;
    if (list.canAdd) {
      addButton(last, key, addLabel(list), part, function () { addItem(freshList(list) || list); }, bendNote(list, 1));
    } else {
      addButton(last, "full:" + key, "Need more " + itemMany(list) + "?", part, function () { fullView(freshList(list) || list); }, HLLimits.fullLine(mostOf(list), listWord(list)));
    }
  }
  /* A day or a line of one item as the page shows it now, or before the changes under Show before. */
  function docValue(key, pointer) {
    var e = edits[key + pointer] || pubs[key + pointer];
    if (e) return showBefore ? e.before : e.value;
    var found = "";
    ((st && st.docs) || []).forEach(function (d) { if (d.key === key) d.fields.forEach(function (f) { if (f.pointer === pointer) found = f.value; }); });
    return found;
  }
  function startOf(it) { return it.values.day + (it.values.time ? "T" + it.values.time : ""); }
  /* The events stand by their day, as the published page will have them: a new one, and one whose day changed. */
  function arrange(all) {
    if (all.some(function (x) { return !x.start(); })) return;
    var want = all.slice().sort(function (a, b) {
      var sa = a.start();
      var sb = b.start();
      return sa === sb ? (a.slug < b.slug ? -1 : 1) : sa < sb ? -1 : 1;
    }).map(function (x) { return x.el; });
    swapInto(want);
  }
  function drawCollection(wrap, key, c) {
    var els = docEls(wrap, c.kind);
    /* A new part drawn from its design's example, not from a part of this page. */
    var fresh = key.charAt(0) === "@" && !wrap.hasAttribute("data-hl-copied");
    var part = partOf(wrap, key);
    var mine = ((st && st.items) || []).filter(function (it) { return it.kind === c.kind; });
    /* The design's own examples stand in a new part only until it has something of its own. */
    if (fresh) els.forEach(function (n) {
      if (mine.length > 0) n.setAttribute("data-hl-item", "hidden");
      else n.removeAttribute("data-hl-item");
    });
    var all = fresh ? [] : els.map(function (n) {
      var item = docItemOfNode(n.hasAttribute("data-hl-doc") ? n : n.querySelector(DOC_NODE));
      return { el: n, doc: item, slug: item ? item.key.split("/")[1] : "", start: function () { return item ? docValue("item:" + item.key, "/start") : ""; } };
    });
    var last = lastOf(els);
    /* A new post, video or episode has today's date, so it comes first; anything in an order of its own comes last; an event goes by its day. */
    var newest = c.kind === "posts" || c.kind === "videos" || c.kind === "episodes";
    var first = newest && els.length > 0 ? els.reduce(function (a, b) { return a.compareDocumentPosition(b) & 4 ? a : b; }) : null;
    (newest ? mine.slice().sort(function (a, b) { return a.key < b.key ? -1 : 1; }) : mine).forEach(function (it) {
      var n = drawDoc(els, it);
      var after = last || lastOf(Array.prototype.slice.call(wrap.querySelectorAll("[data-hl-f]")));
      if (!after) return;
      if (!n) { docStrip(after, it, c); return; }
      if (first) first.parentNode.insertBefore(n, first);
      else { after.parentNode.insertBefore(n, after.nextSibling); last = n; }
      all.push({ el: n, doc: { kind: it.kind, key: it.key, word: c.word }, fresh: it, slug: it.key.split("/")[1], start: function () { return startOf(it); } });
    });
    if (c.kind === "events") {
      arrange(all);
      fur.sorts.push(function () { arrange(all); });
      if (all.length > 0) last = lastOf(all.map(function (x) { return x.el; }));
    }
    var here = all.filter(function (x) { return x.doc && !docIsOut(x.doc.key); }).sort(function (a, b) { return a.el.compareDocumentPosition(b.el) & 4 ? -1 : 1; });
    here.forEach(function (x, i) {
      addHandle({ el: x.el, list: null, ref: null, doc: x.doc, fresh: x.fresh || null, col: c, sectionKey: key, word: cap(c.word), part: part, name: cap(c.word) + " " + (i + 1) + " of " + here.length });
    });
    if (!c.canAdd) return;
    var end = last || lastOf(Array.prototype.slice.call(wrap.querySelectorAll("[data-hl-f]")));
    if (end) addButton(end, key + c.kind, "Add " + withA(c.word), part, function () { openDocForm(c, null, key); });
  }
  /* With no item beside it to be drawn from, a new item is one plain button that opens its form again. */
  function docStrip(after, it, c) {
    var made = putAfter(after, "new:" + it.key);
    var row = el("div", "addrow");
    made.btn = button("New, not published: " + it.name, "act", function () { afterWords(function () { openDocForm(c, it, String(c.block)); }); });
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
    Object.keys(it.values).forEach(function (k) { if (it.values[k] !== "" && k !== "day" && k !== "time" && k !== "end" && k !== "body" && k !== "url") out["/" + k] = it.values[k]; });
    if (it.values.day) out["/start"] = HLWhen.formatEventWhen(startOf(it), it.values.end ? it.values.day + "T" + it.values.end : undefined);
    return out;
  }
  /* A new post's top as the page will show it: its photo, or what the design shows without one (a hidden copy beside a card with a photo). */
  function drawTop(c, image) {
    var img = c.querySelector("img");
    var bare = c.querySelector("[data-hl-bare]");
    if (img) dropSources(img);
    if (image && img) {
      ["srcset", "sizes", "loading"].forEach(function (a) { img.removeAttribute(a); });
      img.setAttribute("src", previewUrl(image.src));
      img.setAttribute("alt", image.alt || "");
      img.style.objectPosition = image.focus || "center";
    } else if (bare) {
      while (bare.previousSibling) bare.previousSibling.remove();
      while (bare.firstChild) bare.parentNode.insertBefore(bare.firstChild, bare);
    } else if (img) {
      var box = img;
      while (box.parentNode !== c && box.parentNode.children.length === 1 && box.parentNode.textContent.trim() === "") box = box.parentNode;
      box.remove();
    }
    if (bare) bare.remove();
  }
  function drawDoc(els, it) {
    var words1 = docWords(it);
    var image = it.photo || (it.post && it.post.image);
    var from = null;
    var least = 1e9;
    els.forEach(function (n) {
      var here = Array.prototype.map.call(n.querySelectorAll("[data-hl-f]"), function (f) { return f.getAttribute("data-hl-f"); });
      var off = here.filter(function (p) { return !words1[p]; }).length + Object.keys(words1).filter(function (p) { return here.indexOf(p) < 0; }).length + (!n.querySelector("img") === !image ? 0 : 1);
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
    if (it.kind === "posts" || image) {
      drawTop(c, image);
      /* Its first line is the day: the tag stands above it, not over it. */
      if (it.kind === "posts" && !c.querySelector("img")) c.setAttribute("data-hl-nophoto", "");
    }
    else Array.prototype.forEach.call(c.querySelectorAll("img"), function (n) { n.remove(); });
    Array.prototype.forEach.call(c.querySelectorAll("time"), function (n) { if (!it.values.day) n.textContent = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }); });
    var old = initialsOf(was["/name"] || "");
    /* Someone drawn from one who has no photo: theirs goes where that one's letters are. */
    if (image && old && !c.querySelector("img")) Array.prototype.forEach.call(c.querySelectorAll("[aria-hidden=true]"), function (n) {
      if (n.children.length > 0 || n.textContent.trim() !== old) return;
      var pic = el("img", "");
      pic.setAttribute("src", previewUrl(image.src));
      pic.setAttribute("alt", image.alt || "");
      pic.style.cssText = "width:100%;height:100%;object-fit:cover;border-radius:inherit";
      n.textContent = "";
      n.style.overflow = "hidden";
      n.removeAttribute("aria-hidden");
      n.appendChild(pic);
    });
    if (old && it.values.name) Array.prototype.forEach.call(c.querySelectorAll("[aria-hidden=true]"), function (n) { if (n.children.length === 0 && n.textContent.trim() === old) n.textContent = initialsOf(it.values.name); });
    /* Its links and its play button belong to the item it was copied from: they lead nowhere here, and nobody hears that item's name. */
    var title = places["/title"] || places["/name"];
    Array.prototype.forEach.call(c.querySelectorAll("a,button"), function (a) {
      a.removeAttribute("href");
      a.removeAttribute("aria-label");
      if (!title || !a.contains(title)) { a.setAttribute("inert", ""); a.setAttribute("aria-hidden", "true"); a.setAttribute("tabindex", "-1"); }
    });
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
    fur.sorts.forEach(function (go) { go(); });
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
    fur.things.forEach(nameThing);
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

  function thingOf(is) { return fur.things.filter(is)[0] || null; }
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

  /* The five things one item can do, each off with its reason where it cannot. An item of a collection is duplicated or taken out: the site orders those itself. A review is a customer's own words, so there is no second one of it. */
  function itemPairs(host, ctx) {
    var why = lay.frozen ? FROZEN : "";
    var here = itemHere(ctx);
    if (here) {
      var list = here.list;
      var few = fewWhy(list, "taken out");
      var isNew = typeof here.ref !== "number" ? "This new " + itemOne(list) + " isn't published yet, so it can't be hidden. Remove it instead." : "";
      /* A copy of the last one a design holds changes the design, and so does taking out one it needs: said here, before it is pressed. */
      var notes = why ? [] : [bendNote(list, 1), few ? "" : bendNote(list, -1)].filter(Boolean);
      pairs(host, [
        [["Move up", "item-up", function () { moveItem(list, here.ref, "up"); }, moveWhy(list, here.ref, "up")], ["Move down", "item-down", function () { moveItem(list, here.ref, "down"); }, moveWhy(list, here.ref, "down")]],
        [["Duplicate", "item-copy", function () { duplicateItem(list, here.ref); }, why]],
        [["Hide", "item-hide", function () { toggleItem(list, here.ref, true, true); }, why || few || isNew], ["Remove", "item-out", function () { removeItem(list, here.ref); }, why || few]]
      ]);
      notes.forEach(function (text) { host.appendChild(el("p", "why", text)); });
      return true;
    }
    var doc = ctx.kind === "item" ? ctx.item.doc : docItemOf(ctx.slot);
    if (!doc || docIsOut(doc.key)) return false;
    var link = docLinkOf(doc);
    if (link) addAct(host, "Change the address", function () { sh.tile = "doc-link"; docLinkView(doc, link); }, "", "doc-link");
    if (doc.kind !== "testimonials" && doc.kind !== "catalog") addAct(host, "Duplicate", function () { duplicateDoc(doc); }, why, "doc-copy");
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
    if (!here && !doc && !ctx.slot.field.ownButton) return;
    var head = el("h3", "part", here ? here.list.itemWord : doc ? cap(doc.word) : "Button");
    head.id = "hl-item-label";
    group.appendChild(head);
    var thing = here || doc ? thingAt(ctx.slot.node) : null;
    var words1 = thing ? firstWordsOf(thing) : "";
    if (words1) group.appendChild(el("p", "partsub", words1));
    if (itemPairs(group, ctx)) body.appendChild(group);
  }
  function moveItem(list, ref, dir, after) {
    return layoutCall({ action: "move-item", block: list.block, list: list.pointer, index: ref, direction: dir }, function (res) {
      /* In a new section an item is named by its place, so it has another name now. */
      if (inNew(list) && res.id !== undefined) ref = Number(res.id);
      var thing = null;
      fur.things.forEach(function (t) { if (t.list && t.list.block === list.block && t.list.pointer === list.pointer && t.ref === ref) thing = t; });
      if (list.row) announce("Moved this button " + (dir === "up" ? "first" : "second") + ", not published.");
      else announce("Moved this " + itemOne(list) + " " + dir + (thing ? ", now " + thing.place + " of " + thing.total : "") + ", not published.");
      if (after && sh.open) { after(ref); return; }
      /* Said in the ask box, the sheet closes and the page shows where the item went. */
      var stays = !line.mute && sh.open && (sh.view === "more" || (sh.view === "main" && sh.ctx.kind === "item"));
      if (stays) {
        if (thing) thing.el.scrollIntoView({ block: "center", behavior: "auto" });
        /* The sheet stays, so an item can go up twice. */
        if (sh.ctx.kind === "item" && thing) { sh.ctx = itemCtx(thing); sh.opener = thing.btn; setTarget(thing.el); }
        sh.keepFocus = list.row ? "button-move" : "item-" + dir;
        if (sh.view === "more") moreView(sh.ctx); else renderMain();
        return;
      }
      closeSheet({ noFocus: true });
      if (thing) afterPop(function () { if (thing.el.isConnected) bringTo(thing.el); });
      var moved = list.row ? slots.filter(function (s) { return s.target === pagePath && s.ptr === "/blocks/" + list.block + "/content" + list.pointer + "/" + ref + "/action/label" && s.node.isConnected; })[0] : null;
      if (thing) thing.btn.focus({ preventScroll: true });
      else if (moved) stopOf(moved.node).focus({ preventScroll: true });
      else focusMark(list.block);
    }, sheetSay);
  }

  /* ---------- a tap on another thing while something is open goes on to that thing ---------- */

  /* What a tap there would do, as a function to run once the open words are kept; null for a tap that only closes. */
  function thingUnder(t, x, y) {
    if (!t || !t.closest || t === ui.host || t.closest("#hl-edit-host")) return null;
    if (t.hasAttribute("data-hl-strip")) {
      var at = t.shadowRoot ? t.shadowRoot.elementFromPoint(x, y) : null;
      var b = at && at.closest ? at.closest("button") : null;
      if (!b) return null;
      var key = "";
      fur.hosts.forEach(function (h) { if (h.btn === b) key = h.key || ""; });
      return function () {
        if (!b.isConnected && key) fur.hosts.forEach(function (h) { if (h.key === key && h.btn) b = h.btn; });
        if (b.isConnected) b.click();
      };
    }
    var ctx = ctxFor(t);
    if (!ctx || !(typedKind(ctx) || /^(photo|logo|hours|closure|announcement|piece|docform|outdoc|postbody)$/.test(ctx.kind))) return null;
    return function () {
      var node = t;
      if (!t.isConnected && ctx.slot) slots.forEach(function (s) { if (s.full === ctx.slot.full && s.node.isConnected) node = s.node; });
      var now = node.isConnected ? ctxFor(node) : null;
      if (now) openThing(now);
    };
  }
  /* A card or the sheet makes the page behind it inert, so nothing there can be found under a point: it steps aside for the look. */
  function underPoint(x, y, d) {
    var top = window.scrollY;
    var held = ui.root.activeElement;
    d.close();
    var go = thingUnder(document.elementFromPoint(x, y), x, y);
    d.showModal();
    if (window.scrollY !== top) window.scrollTo({ top: top, behavior: "instant" });
    if (held && held.isConnected && held.focus) {
      held.focus({ preventScroll: true });
      if (session && session.card === d && session.ta === held && session.sel) setOffsets(held, session.sel.start, session.sel.end);
    }
    return go;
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
    if (spec.back) acts.appendChild(backButton(spec.back));
    acts.appendChild(button("Cancel", "", function () { cardCancel(); }));
    var live = el("div", "sr");
    live.setAttribute("aria-live", "polite");
    session = { slot: slot, raw: null, saving: false, card: d, ta: spec.first, err: err, acts: acts, live: live, done: done, measure: true, off: [], sel: null, finish: spec.finish, cancel: spec.cancel || null };
    session.quiet = spec.quiet ? quietRow(null, leaveWords) : el("div", "");
    [lab].concat(spec.nodes, [err, acts, session.quiet, live]).forEach(function (n) { d.appendChild(n); });
    d.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.isComposing && e.target.tagName === "INPUT") { e.preventDefault(); cardDone(); }
    });
    d.addEventListener("input", function () { cardWrong("", null); });
    if (slot.node.setAttribute) slot.node.setAttribute("data-hl-editing", "");
    cardUp(d);
    spec.first.focus({ preventScroll: true });
    update();
    window.requestAnimationFrame(cardPlace);
    window.setTimeout(cardPlace, 350);
  }
  /* A refusal, on the box it is about: the box is marked until something is typed again. */
  function cardWrong(text, box) {
    if (!session || !session.card) return;
    session.err.textContent = text;
    Array.prototype.forEach.call(session.card.querySelectorAll("[aria-invalid]"), function (n) { n.removeAttribute("aria-invalid"); });
    if (!box) return;
    box.setAttribute("aria-invalid", "true");
    box.focus({ preventScroll: true });
  }
  /* A day or a time with only part of it filled in reads as empty, so it is asked for again and never taken as "none". */
  function halfTyped(inputs) {
    for (var i = 0; i < inputs.length; i++) {
      if (inputs[i] && inputs[i].validity && inputs[i].validity.badInput) return { box: inputs[i], text: inputs[i].type === "time" ? "Type the whole time, like 6:30 PM." : "Pick a real day." };
    }
    return null;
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
  function keepValue(slot, value, next, more, then) {
    var s = session;
    cardWrong("", null);
    s.saving = true;
    commitTextOne(slot, value, more).then(function (r) {
      s.saving = false;
      if (!r.ok) { s.err.textContent = r.message; return; }
      if (then) then();
      closeCard();
      if (isDaySlot(slot)) drawFurniture();
      if (slot.drawn && fur.dates[slot.full]) fur.dates[slot.full].focus({ preventScroll: true });
      pop(slot.node);
      announce(CHANGED);
      if (next) next();
    }).catch(function (err) {
      s.saving = false;
      if (isSignin(err)) { closeCard(); signedOut(); } else s.err.textContent = lostWords(err);
    });
  }

  /* ---------- a price is a price: the words around the number stay, and only the number is typed ---------- */

  var NOT_A_PRICE = "Type the price as a number, like 45 or 12.50.";
  function signOf(parts) {
    var before = /[$\u00a3\u20ac]\s?$/.exec(parts.before);
    var after = /^\s?[$\u00a3\u20ac]/.exec(parts.after);
    return { before: before ? before[0] : "", after: after ? after[0] : "", decimals: parts.decimals, grouped: parts.grouped, number: parts.number };
  }
  /* parts: the words around the number; now: the number there; keep(text, next) takes the new words. */
  function priceCard(slot, parts, now, keep) {
    var row = el("div", "valuerow");
    var said = [];
    var around = function (text, id) {
      if (text.trim() === "") return;
      var span = el("span", "", text.trim());
      span.id = id;
      said.push(id);
      row.appendChild(span);
    };
    around(parts.before, "hl-price-before");
    var box = el("input", "");
    box.id = "hl-price-box";
    box.setAttribute("type", "text");
    box.setAttribute("inputmode", "decimal");
    box.setAttribute("autocomplete", "off");
    box.setAttribute("enterkeyhint", "done");
    box.setAttribute("aria-labelledby", "hl-card-label");
    box.value = HLPrice.formatPrice(Object.assign({}, parts, { before: "", after: "" }), now);
    row.appendChild(box);
    around(parts.after, "hl-price-after");
    /* The words beside the box are heard with it. */
    box.setAttribute("aria-describedby", said.concat("hl-card-err").join(" "));
    box.addEventListener("input", function () {
      /* Another number: the question was about the one before. */
      if (!ask.hidden) settle();
      var n = HLPrice.readTyped(box.value);
      if (n !== null) { renderText(slot.node, HLPrice.formatPrice(parts, n)); }
      cardPlace();
    });
    var ask = el("div", "");
    ask.hidden = true;
    var settle = function () {
      ask.hidden = true;
      session.acts.hidden = false;
      session.quiet.hidden = false;
    };
    openBoxes(slot, { label: slot.field.word, nodes: [row, ask], first: box, quiet: true,
      finish: function (next) {
        var s = session;
        /* The question waits for its own two buttons. */
        if (!ask.hidden) { ask.querySelector("button").focus({ preventScroll: true }); return; }
        var n = HLPrice.readTyped(box.value);
        if (n === null) { cardWrong(NOT_A_PRICE, box); return; }
        var text = HLPrice.formatPrice(parts, n);
        if (text.length > slot.field.max) { cardWrong(TOO_LONG, box); return; }
        if (!HLPrice.bigChange(now, n)) { keep(text, next); return; }
        var sign = signOf(parts);
        var to = HLPrice.formatPrice(sign, n);
        clear(ask);
        var q = el("p", "", "That's a big change: " + HLPrice.formatPrice(sign, now) + " to " + to + ". Is that right?");
        q.id = "hl-price-ask";
        ask.appendChild(q);
        var acts = el("div", "acts two");
        var yes = button("Yes, " + to, "primary", function () { if (!s.saving) keep(text, next); });
        yes.setAttribute("aria-describedby", q.id);
        acts.appendChild(yes);
        acts.appendChild(button("Fix it", "", function () {
          settle();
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
    });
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
  function siteToday() { return (st && st.today) || today(); }
  /* When an event ends, for a start: the end chosen for it, else its own end moved along with the start; "" for none. */
  function endOf(slot, start) {
    var e = edits[slot.target + "/end"] || pubs[slot.target + "/end"];
    if (e) return (showBefore ? e.before : e.value) || "";
    var live = "";
    ((st && st.docs) || []).forEach(function (d) { if (d.key === slot.target) d.fields.forEach(function (f) { if (f.pointer === "/end") live = f.value || ""; }); });
    return live && typeof start === "string" ? HLWhen.movedEnd(slot.field.value, start, live) : "";
  }
  function endChanged(slot) {
    return slot.field.kind === "datetime" && !!(edits[slot.target + "/end"] || pubs[slot.target + "/end"]);
  }
  /* The day as the page writes it: an event's with its time (its end moves along), or the site's own word and the day. */
  function dayText(slot, value) {
    if (typeof value !== "string" || value === "") return "";
    if (slot.field.kind === "datetime") {
      return HLWhen.formatEventWhen(value, endOf(slot, value) || undefined);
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
    var event = slot.field.kind === "datetime";
    var nowEnd = event ? endOf(slot, now) : "";
    var ends = HLWords.isEnding(changeName(slot.field));
    var row = el("div", "valuerow");
    var make = function (label, type, value) {
      var lab = el("label", "daybox", label);
      var inp = el("input", "");
      inp.setAttribute("type", type);
      inp.setAttribute("aria-describedby", "hl-card-err" + (ends ? " hl-day-line" : ""));
      inp.value = value;
      lab.appendChild(inp);
      row.appendChild(lab);
      return inp;
    };
    var day = make("Day", "date", now.slice(0, 10));
    var starts = event ? make("Starts (optional)", "time", now.slice(11)) : null;
    var stops = event ? make("Ends (optional)", "time", nowEnd.slice(11)) : null;
    var line1 = el("p", "endline");
    line1.id = "hl-day-line";
    line1.setAttribute("role", "status");
    var tell = function () {
      line1.textContent = ends && day.value ? HLWords.endsNote(day.value, siteToday(), comesDownAlone()) : "";
      if (session) session.measure = true;
    };
    tell();
    day.addEventListener("input", tell);
    openBoxes(slot, {
      label: slot.field.word,
      nodes: [row, line1],
      first: day,
      quiet: true,
      /* The part has nothing of its own to go back to, so focus goes to what the editor drew, else to the part's mark. */
      cancel: slot.drawn ? function () {
        closeCard();
        if (fur.dates[slot.full]) fur.dates[slot.full].focus({ preventScroll: true });
        else focusMark(slot.full.split("/")[2]);
      } : null,
      finish: function (next) {
        var half = halfTyped([day, starts, stops]);
        if (half) { cardWrong(half.text, half.box); return; }
        var value = day.value === "" ? null : day.value + (starts && starts.value ? "T" + starts.value : "");
        if (value === null && slot.field.required) { cardWrong("Pick a day.", day); return; }
        var end = "";
        if (stops && stops.value) {
          if (!starts.value) { cardWrong("Type when it starts too.", starts); return; }
          /* On the start's own day, unless the event already runs over several: then its last day moves along. */
          var several = nowEnd !== "" && nowEnd.slice(0, 10) !== now.slice(0, 10);
          end = (several ? HLWhen.movedEnd(now, value, nowEnd).slice(0, 10) : day.value) + "T" + stops.value;
          if (end < value) { cardWrong("The end can't be before the start.", stops); return; }
        }
        if (value === (now || null) && end === nowEnd) { closeCard(); if (next) next(); return; }
        if (!event) { keepValue(slot, value, next); return; }
        keepValue(slot, value, next, { end: end || null }, function () {
          var key = slot.target + "/end";
          var was = null;
          ((st && st.docs) || []).forEach(function (d) { if (d.key === slot.target) d.fields.forEach(function (f) { if (f.pointer === "/end") was = f.value || null; }); });
          delete edits[key];
          if ((endOf(slot, value) || null) !== (end || null)) edits[key] = { page: slot.target, pointer: "/end", value: end || null, before: was, label: "Ends" };
        });
      }
    });
  }
  /* A part that can have a last day and has none shows nothing to tap, so its own sheet offers one. */
  function dayFieldOf(key) {
    var field = anyDayOf(key);
    return field && !field.value ? field : null;
  }
  function anyDayOf(key) {
    var found = null;
    ((st && st.page && st.page.blocks) || []).forEach(function (b) {
      if (String(b.index) !== String(key)) return;
      b.fields.forEach(function (f) { if (f.kind === "date" && !f.required && /^\/[^\/]+$/.test(f.pointer)) found = f; });
    });
    return found;
  }
  function daySlotOf(key, field, node) {
    var full = "/blocks/" + key + "/content" + field.pointer;
    return { node: node || wrapOf(key) || document.body, field: field, full: full, target: pagePath, ptr: full, orig: null, painted: false, arrow: "", hrefOrig: null, lookOrig: null, drawn: true };
  }
  function dayRow(host, ctx) {
    var key = ctx.sectionKey;
    var day = key === null || key === undefined || ctx.bare ? null : lastDayOf(key);
    if (!day) return;
    if (day.line) host.appendChild(el("p", "endline", day.line));
    addAct(host, day.label, function () { openLastDay(key, ctx); }, lay.frozen ? FROZEN : "", "last-day");
  }
  /* What a part that ends, or can end, says about its last day, and what its button is called; null for any other part. */
  function lastDayOf(key) {
    var field = anyDayOf(key);
    if (!field) return null;
    var slot = daySlotOf(key, field);
    var value = shown(slot);
    return { line: value ? dayText(slot, value) : "", label: value ? "Change the last day" : "Give it a last day" };
  }
  /* The day's own mark on the page when it has one, else the day the editor writes under the part. */
  function openLastDay(key, ctx) {
    var field = anyDayOf(key);
    if (!field) return;
    var mark = null;
    slots.forEach(function (s) { if (s.full === "/blocks/" + key + "/content" + field.pointer && s.node.isConnected) mark = s; });
    if (!mark) { giveDay(key, field, ctx); return; }
    closeSheet({ noFocus: true, quiet: true });
    dayCard(mark);
    if (session) session.ctx = ctx;
  }
  /* The same button under words being typed: what was typed is kept first, as a tap on another thing keeps it. */
  function dayUnderWords(host, before) {
    var slot = session && session.slot;
    var at = slot && !slot.pending && slot.target === pagePath ? /^\/blocks\/(\d+|@[a-z0-9]{6})\/content\//.exec(String(slot.full)) : null;
    var day = at ? lastDayOf(at[1]) : null;
    if (!day || lay.frozen) return;
    var row = el("div", "dayoffer");
    if (day.line) row.appendChild(el("p", "endline", day.line));
    var b = button(day.label, "quietbtn", function () {
      var ctx = session ? session.ctx : null;
      afterWords(function () { openLastDay(at[1], ctx); });
    });
    b.setAttribute("data-act", "last-day");
    row.appendChild(b);
    host.insertBefore(row, before);
  }
  var listsBaseCard = openCard;
  openCard = function (slot) {
    if (session) return;
    listsBaseCard(slot);
    if (!session || !session.card) return;
    dayUnderWords(session.card, session.card.querySelector(".acts"));
    session.measure = true;
    cardPlace();
  };
  var listsBaseToolbar = openToolbar;
  openToolbar = function () {
    listsBaseToolbar();
    dayUnderWords(ui.tb, ui.tb.querySelector(".quietrow"));
    placeToolbar();
  };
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
    var b = made.btn = button(text, "", function () { afterWords(function () { giveDay(key, field, sectionCtx(wrap, key)); }); });
    b.setAttribute("aria-label", field.word + ": " + text);
    row.appendChild(b);
    made.root.appendChild(row);
    fur.dates["/blocks/" + key + "/content" + field.pointer] = b;
  }

  /* A part whose last day has passed is not on the page: where it stood, one quiet bar says so, with the two ways on. Once another day is chosen the bar says that. */
  function drawEnded(wrap, key, e) {
    var day = wrap.getAttribute("data-hl-ended");
    var field = day ? anyDayOf(key) : null;
    if (!field || !e || !wrap.parentNode) return;
    var slot = daySlotOf(key, field);
    var name = changeName(field);
    var chosen = edits[slot.full] || pubs[slot.full];
    var text = chosen ? HLWords.endsRow(name, chosen.value, siteToday()) : name + ", ended " + HLEnds.endLine("", day, siteToday()).trim();
    var made = putAfter(wrap, "ended:" + key);
    var box = el("div", "sbar thin");
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", text);
    var row = el("div", "row");
    row.appendChild(el("div", "lab", text));
    var act = function (label, run) {
      var b = button(label, "", function () { afterWords(run); });
      b.setAttribute("aria-label", label + ": " + name);
      row.appendChild(b);
      return b;
    };
    made.btn = act("Change the last day", function () { giveDay(key, field, sectionCtx(wrap, key)); });
    act("Remove", function () { removeSection(e); });
    box.appendChild(row);
    made.root.appendChild(box);
    fur.dates[slot.full] = made.btn;
  }

  /* The card a value that is not plain words opens in, or that needs more than its words (a review's needs the owner's tick); false for words. */
  function openValue(slot) {
    if (isDaySlot(slot)) { dayCard(slot); return true; }
    if (isReview(slot) && /^\/(quote|name)$/.test(String(slot.ptr))) {
      openCard(slot);
      session.tick = el("input", "");
      session.card.insertBefore(tickBox(session.tick), session.err);
      session.measure = true;
      cardPlace();
      return true;
    }
    var parts = slot.field.word === "Price" ? HLPrice.parsePrice(String(visible(slot, shown(slot)))) : null;
    if (!parts) return false;
    priceCard(slot, parts, parts.number, function (text, next) {
      if (text === shown(slot)) { closeCard(); if (next) next(); return; }
      /* Never "also in 2 other places": two things that cost the same are still two things. */
      keepValue(slot, text, next);
    });
    slot.painted = true;
    return true;
  }
  function tickBox(tick) {
    var lab = el("label", "tick");
    tick.setAttribute("type", "checkbox");
    lab.appendChild(tick);
    lab.appendChild(el("span", "", CONSENT));
    return lab;
  }
  /* Words a customer said are theirs: nothing here offers to rewrite them. */
  function isReview(slot) {
    return /^item:testimonials\//.test(String(slot.target));
  }

  /* ---------- a new item, line by line: nothing is saved until the last Done ---------- */

  function addItem(list) {
    closeSheet({ noFocus: true, quiet: true });
    if (session || pend || lay.frozen) return;
    if (lay.busy) { inTurn(function () { if (!lay.busy) addItem(freshList(list) || list); }); return; }
    if (showBefore) toggleBefore();
    var wrap = wrapOf(String(list.block));
    var found = wrap ? itemEls(wrap, list.pointer) : null;
    var from = found ? listTemplate(found) : null;
    var last = found ? lastOf(Object.keys(found.els).map(function (k) { return found.els[k]; })) : null;
    if (!from || !last) return;
    var node = plainCopy(from, "p" + list.block);
    renumber(node, list.refs.length + 1);
    node.setAttribute("data-hl-item", "new");
    /* Nothing in it can be used until it is saved. */
    node.setAttribute("inert", "");
    pend = { list: list, el: node, values: {}, photos: {}, nodes: {}, steps: [], at: 0, sent: false };
    var wanted = {};
    var photos = [];
    var lines = [];
    var bare = [];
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
      if (f.kind === "image") Array.prototype.forEach.call(n.querySelectorAll("img"), function (i) { dropSources(i); i.removeAttribute("srcset"); i.removeAttribute("sizes"); i.style.visibility = "hidden"; });
      else bare.push(n);
    });
    last.parentNode.insertBefore(node, last.nextSibling);
    bare.forEach(standIn);
    /* An item that is only photos (a gallery's, a pair) is one screen, with its optional line on it. */
    if (photos.length > 0 && !lines.some(function (f) { return f.required; })) pend.steps = [{ photos: photos, lines: lines }];
    else {
      pend.steps = lines.map(function (f) { return { line: f }; });
      if (photos.length > 0) pend.steps.push({ photos: photos, lines: [] });
    }
    openStep(0);
  }
  /* A line not typed yet is an empty pale bar: no words that could be taken for the site's own. There is nothing in it to read out. */
  function standIn(node) {
    clear(node);
    node.removeAttribute("data-hl-skipped");
    node.removeAttribute("data-hl-standin");
    node.setAttribute("data-hl-standin", window.getComputedStyle(node).display === "inline" ? "inline" : "block");
    node.setAttribute("aria-hidden", "true");
  }
  function typedIn(node) {
    ["data-hl-standin", "data-hl-skipped", "aria-hidden"].forEach(function (a) { node.removeAttribute(a); });
  }
  /* An optional line left empty is on the page no more. */
  function skipped(node) {
    standIn(node);
    node.setAttribute("data-hl-skipped", "");
  }
  /* While a new item is made, all of it stands below the card, the lines typed before too. */
  cardUnder = function () { return pend && pend.el.isConnected ? pend.el : session.slot.node; };
  function pendSlot(f) {
    var node = pend.nodes[f.name];
    var full = "/blocks/" + pend.list.block + "/content" + pend.list.pointer + "/@0/" + f.name;
    /* A long text is drawn with its new lines and lists as it is typed, as it will be on the page. */
    if (node) formatBox(node, f);
    return { node: node || pend.el, nowhere: !node, field: { format: f.format, pointer: full, kind: "text", word: f.word, label: f.word, max: f.max || 200, min: 1, required: f.required, value: pend.values[f.name] || "" }, full: full, target: pagePath, ptr: full, orig: null, painted: false, arrow: "", hrefOrig: null, lookOrig: null, pending: f };
  }
  /* What a card of a new item is part of, read before its own name: "New question, step 1 of 2:". */
  function stepLead() {
    var lead = el("span", "sr", "New " + itemOne(pend.list) + (pend.steps.length > 1 ? ", step " + (pend.at + 1) + " of " + pend.steps.length : "") + ": ");
    lead.id = "hl-card-step";
    session.card.insertBefore(lead, session.card.firstChild);
    session.card.setAttribute("aria-labelledby", lead.id + " hl-card-label");
  }
  function openStep(at, message) {
    pend.at = at;
    var step = pend.steps[at];
    var shownNow = step.line ? pend.nodes[step.line.name] : null;
    if (shownNow && !pend.values[step.line.name]) standIn(shownNow);
    var word = at === pend.steps.length - 1 ? "Done" : "Next";
    var back = at > 0 ? function (keep) { stepBack(keep); } : null;
    if (step.photos) photoStep(step, word, back);
    else if (step.line.kind === "date") dateStep(step.line, word, back);
    else {
      var slot = pendSlot(step.line);
      openCard(slot);
      session.card.querySelector("#hl-card-label").textContent = boxLabel(step.line);
      session.done.textContent = word;
      if (back) session.done.parentNode.insertBefore(backButton(function () { back(function () { pend.values[step.line.name] = fmClean(readRaw(session.ta)).trim(); }); }), session.done.nextSibling);
      session.card.querySelector(".quietrow").remove();
      session.ta.setAttribute("enterkeyhint", allows(slot, "newline") ? "enter" : word === "Next" ? "next" : "done");
      session.cancel = dropPend;
      session.finish = function (next, outside) {
        var raw = fmClean(readRaw(session.ta)).trim();
        /* A number alone is written the way the list writes its other prices. */
        if (step.line.word === "Price") raw = HLPrice.newPrice(raw, neighborSign() || { before: "", after: "" }, neighborCents());
        if (HLMarks.visibleLength(raw, marksOf(slot.field)) > room(slot)) { cardWrong(TOO_LONG, session.ta); return; }
        var leak = fmLeak(session.ta);
        if (leak) { cardWrong(leak, session.ta); return; }
        if (step.line.word === "Price" && raw !== "" && !slot.nowhere) { typedIn(slot.node); renderText(slot.node, raw); }
        keepLine(step.line, raw, outside, next);
      };
      session.ta.addEventListener("input", function () { session.ta.removeAttribute("aria-invalid"); });
    }
    /* An item that is one screen of photos is named for the item already. */
    if (session && (!step.photos || pend.steps.length > 1)) stepLead();
    if (message && session) session.err.textContent = message;
  }
  function boxLabel(f) {
    return (f.box || f.word) + (f.required ? "" : " (optional)");
  }
  function backButton(run) {
    var b = button("Back", "", run);
    b.setAttribute("data-act", "step-back");
    return b;
  }
  /* The line before, with what was typed on both kept. */
  function stepBack(keep) {
    if (!session || session.saving || session.waits > 0) return;
    keep();
    closeCard();
    openStep(pend.at - 1);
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
  /* Whether the list's other prices are written with two decimals. */
  function neighborCents() {
    var head = "/blocks/" + pend.list.block + "/content" + pend.list.pointer + "/";
    return slots.some(function (s) { return s.full.indexOf(head) === 0 && s.field.word === "Price" && HLPrice.withCents(String(shown(s))); });
  }
  /* A new item just saved is brought into sight with its tag, between the site's own top bar and the editor's. Closing the sheet steps back in the browser's history, which puts the page back where it was: then it is done once more. */
  function showNew(node) {
    var go = function () {
      if (!node.isConnected) return;
      window.scrollBy({ top: Math.round(scrollFor(node, window.innerHeight - ui.bar.offsetHeight, true)), behavior: "instant" });
    };
    go();
    if (sh.ignorePop > 0) window.addEventListener("popstate", function () { window.requestAnimationFrame(go); }, { once: true });
  }
  function finishFirst() {
    cardWrong("Finish this " + itemOne(pend.list) + ", or tap Cancel.", session.ta);
  }
  /* A line typed: on to the next one, or the whole item is saved. A tap outside saves it whole, or not at all. */
  function keepLine(f, value, outside, next) {
    if (value === "" && f.required) {
      if (outside) finishFirst();
      else cardWrong(f.kind === "date" ? "Pick a day." : "This line can't be empty.", session.ta);
      return;
    }
    pend.values[f.name] = value;
    if (outside) { if (pendWhole()) sendPend(next); else finishFirst(); return; }
    if (pend.at === pend.steps.length - 1) { sendPend(); return; }
    var n = pend.nodes[f.name];
    closeCard();
    if (n && value === "") skipped(n);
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
    afterClose();
  }
  function sendPend(next) {
    var p = pend;
    var s = session;
    var list = p.list;
    var content = {};
    Object.keys(p.values).forEach(function (k) { if (p.values[k] !== "") content[k] = p.values[k]; });
    Object.keys(p.photos).forEach(function (k) { content[k] = photoValue(p.photos[k].id, p.photos[k].alt, p.photos[k].focus); });
    s.saving = true;
    s.err.textContent = "";
    s.done.setAttribute("aria-disabled", "true");
    p.sent = true;
    layoutCall({ action: "add-item", block: list.block, list: list.pointer, content: content }, function (res) {
      closeCard();
      pend = null;
      var node = itemNode(list, inNew(list) ? Number(res.id) : "@" + String(res.id || "").replace("@", ""));
      announce("Added the new " + itemOne(list) + ", not published.");
      if (!node) return;
      if (!next) showNew(node);
      pop(node);
      var first = firstSlotIn(node);
      if (first) first.node.focus({ preventScroll: true });
      afterClose();
      if (next) next();
    }, function (text) { s.err.textContent = text; }).then(function (ok) {
      if (ok === "kept" && pend === p) {
        /* It is in the draft and only not drawn: never offered to be sent again. */
        closeCard();
        p.el.remove();
        pend = null;
        say("Saved, but the page can't show it yet. Check your connection.");
        return;
      }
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
  function dateStep(f, word, back) {
    var inp = el("input", "");
    inp.setAttribute("type", "date");
    inp.setAttribute("aria-labelledby", "hl-card-label");
    inp.setAttribute("aria-describedby", "hl-card-err");
    inp.value = pend.values[f.name] || "";
    openBoxes(pendSlot(f), { label: boxLabel(f), nodes: [inp], first: inp, done: word, cancel: dropPend, back: back ? function () { back(function () { pend.values[f.name] = inp.value; }); } : null, finish: function (next, outside) {
      var half = halfTyped([inp]);
      if (half) { cardWrong(half.text, half.box); return; }
      var n = pend.nodes[f.name];
      if (n && inp.value) { typedIn(n); n.textContent = HLEnds.endLine("", inp.value, today()).trim(); }
      keepLine(f, inp.value, outside, next);
    } });
  }
  /* The photos of a new item, each with its description, and the optional lines of an item that is only photos. */
  function photoStep(step, word, back) {
    var one = itemOne(pend.list);
    var nodes = [];
    var parts = step.photos.map(function (f, i) {
      var name = f.box || f.word;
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
      var had = pend.photos[f.name];
      if (had) {
        thumb.setAttribute("src", previewUrl("upload:" + had.id));
        thumb.hidden = false;
        said.hidden = false;
        alt.value = had.alt;
        choose.classList.remove("primary");
      }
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
        chooseFile("image/*", function (picked) {
          readyPhoto(picked, f.shape, p.nodes[f.name], { note: note, choose: choose, tell: function (text) { s.err.textContent = text || ""; }, busy: function (on) { s.waits = (s.waits || 0) + (on ? 1 : -1); busyOf(choose)(on); }, here: function () { return pend === p && session === s; }, show: function (url) { thumb.setAttribute("src", url); thumb.hidden = false; s.measure = true; cardPlace(); } }, function (input) {
            upload(input, {
              error: function (text) { s.err.textContent = text || ""; },
              busy: function (on) { s.waits = (s.waits || 0) + (on ? 1 : -1); busyOf(choose)(on); },
              close: function () { if (pend === p) dropPend(); },
              done: function (rec) {
                if (pend !== p || session !== s) return;
                note.textContent = "";
                p.photos[f.name] = { id: rec.id, alt: alt.value, focus: input.focus };
                thumb.hidden = false;
                said.hidden = false;
                choose.classList.remove("primary");
                var img = p.nodes[f.name] ? p.nodes[f.name].querySelector("img") : null;
                if (img) { img.setAttribute("src", previewUrl("upload:" + rec.id)); img.setAttribute("alt", ""); img.style.visibility = ""; img.style.objectPosition = input.focus || "center"; }
                s.measure = true;
                cardPlace();
                alt.focus({ preventScroll: true });
              }
            }, thumb, note, { id: null });
          });
        }, s.card);
      });
      nodes.push(box);
      return { f: f, choose: choose, alt: alt };
    });
    var boxes = step.lines.filter(function (f) { return f.kind === "text"; }).map(function (f, i) {
      var lab = el("label", "fld", boxLabel(f));
      var inp = el("input", "");
      inp.id = "hl-new-line-" + i;
      inp.setAttribute("aria-describedby", "hl-card-err");
      inp.value = pend.values[f.name] || "";
      inp.setAttribute("type", "text");
      inp.setAttribute("autocomplete", "off");
      lab.setAttribute("for", inp.id);
      nodes.push(lab, inp);
      var n = pend.nodes[f.name];
      inp.addEventListener("input", function () {
        if (!n) return;
        if (inp.value === "") standIn(n);
        else { typedIn(n); n.textContent = inp.value; }
      });
      return { f: f, inp: inp };
    });
    openBoxes({ node: pend.el, field: { word: "Photo" }, full: "new", target: pagePath, ptr: "", arrow: "" }, {
      label: "New " + one, nodes: nodes, first: parts[0].choose, done: word, cancel: dropPend,
      back: back ? function () { back(function () { boxes.forEach(function (x) { pend.values[x.f.name] = x.inp.value.trim(); }); }); } : null,
      finish: function (next, outside) {
        var s = session;
        if (s.waits > 0) return;
        for (var i = 0; i < parts.length; i++) {
          var got = pend.photos[parts[i].f.name];
          if (got && got.alt.trim() !== "") continue;
          if (outside) { finishFirst(); return; }
          if (got) cardWrong("Describe the photo so people who can't see it know what it shows.", parts[i].alt);
          else { cardWrong("Choose a photo first.", null); parts[i].choose.focus({ preventScroll: true }); }
          return;
        }
        for (var j = 0; j < boxes.length; j++) {
          if (boxes[j].inp.value.trim().length > boxes[j].f.max) { cardWrong(TOO_LONG, boxes[j].inp); return; }
          pend.values[boxes[j].f.name] = boxes[j].inp.value.trim();
        }
        if (outside && !pendWhole()) { finishFirst(); return; }
        sendPend(next);
      }
    });
  }
  var listsBaseCardPaint = cardPaint;
  cardPaint = function () {
    var slot = session && session.card ? session.slot : null;
    if (!slot || !slot.pending) { listsBaseCardPaint(); return; }
    var raw = readRaw(session.ta);
    if (!slot.nowhere) {
      if (raw.trim() === "") standIn(slot.node);
      else { typedIn(slot.node); renderText(slot.node, raw); }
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
    if (session) return;
    if (lay.busy) { inTurn(function () { if (!lay.busy) openDocForm(c, item, sectionKey); }); return; }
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
    /* Two times stand side by side, so the form leaves room above it for the part of the page it adds to. */
    var beside = null;
    c.fields.forEach(function (f) {
      var into = host;
      if (f.kind === "time") {
        if (!beside) { beside = el("div", "pair"); host.appendChild(beside); }
        into = el("div", "");
        beside.appendChild(into);
      } else beside = null;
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
      into.appendChild(lab);
      if (f.help) {
        var h = el("p", "help", f.help);
        h.id = id + "-h";
        into.appendChild(h);
        helps[f.name] = h.id;
        inp.setAttribute("aria-describedby", h.id);
      }
      into.appendChild(inp);
      inputs[f.name] = inp;
    });
    var tick = null;
    var off = null;
    var send = function (next) {
      if (go.getAttribute("aria-disabled") === "true") {
        if (off && !off.hidden) { if (next) err.textContent = CONSENT_OFF; else announce(CONSENT_OFF); }
        return;
      }
      var half = halfTyped(c.fields.map(function (f) { return inputs[f.name]; }));
      if (half) {
        err.textContent = half.text;
        half.box.setAttribute("aria-invalid", "true");
        half.box.setAttribute("aria-describedby", err.id);
        half.box.focus({ preventScroll: true });
        return;
      }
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
        if (next) { next(); return; }
        if (!node) { focusAdd("new:" + key); return; }
        showNew(node);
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
        if (t === "The end can't be before the start.") c.fields.forEach(function (f) { if (f.name === "end") at = f; });
        if (t === "Type when it starts too.") c.fields.forEach(function (f) { if (f.name === "time") at = f; });
        if (!at) c.fields.forEach(function (f) { if (!at && f.kind !== "text") at = f; });
        var bad = inputs[(at || c.fields[0]).name];
        bad.setAttribute("aria-invalid", "true");
        bad.setAttribute("aria-describedby", (helps[(at || c.fields[0]).name] ? helps[(at || c.fields[0]).name] + " " : "") + err.id);
        bad.focus({ preventScroll: true });
      }).then(function (ok) {
        if (ok !== "kept") return;
        closeSheet({});
        say("Saved, but the page can't show it yet. Check your connection.");
      });
    };
    var go = button("Save", "primary", function () { send(null); });
    var acts = el("div", "acts");
    if (c.kind === "testimonials") {
      tick = el("input", "");
      host.appendChild(tickBox(tick));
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
    /* A tap on another thing keeps a form that has something typed in it. */
    var began = JSON.stringify(c.fields.map(function (f) { return inputs[f.name].value; }));
    sh.finish = { typed: function () { return JSON.stringify(c.fields.map(function (f) { return inputs[f.name].value; })) !== began; }, save: send };
  }`;

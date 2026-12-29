// The demo's twin of the buttons layer (../../layers/buttons.ts), put in at /*HL_BUTTONS*/: a new button, every place it can go, and
// the menu, answered from the tab's memory. The screens are the owner's own; nothing is sent anywhere.
// Spliced after the owner's layer of the same name, so a function defined here wins in the demo.
// Same rules as script.ts: plain ES2020, no backticks or dollar-brace, nodes only through createElement and textContent.
export const TRY_IT_BUTTONS_SCRIPT = String.raw`  /* Where a link may go in the demo: the sample's own pages, a spot on this page, a number, an address, the demo, a web address. */
  var tryPageNow = null;
  function tryPlaceHref(value) {
    /* A PDF the visitor added stays in this tab. */
    if (/^upload:/.test(value)) return T.files.some(function (f) { return "upload:" + f.id === value && f.kind === "pdf"; }) ? { value: value } : { problem: "That file isn't in your files any more." };
    if (/^tel:\+?[0-9]{7,}$/.test(value) || /^mailto:/.test(value) && HLPristine.isEmail(value.slice(7)) || value === "/?try-it") return { value: value };
    var known = ((st && st.pages) || []).concat(PLACES).some(function (p) { return p.path === value.replace(/#.*$/, ""); });
    if (value.charAt(0) === "/") return known ? { value: value } : { problem: "That page isn't on your site. Pick one of your pages." };
    var v = HLAddress.tidyAddress(value);
    return /^https:\/\/\S+$/.test(v) && v.length <= 300 ? { value: v } : { problem: "Type a web address that starts with https://" };
  }
  /* A spot's address in the demo: the section's own, else one made from its heading as the Worker makes it. */
  function trySpotHref(spot) {
    var spots = (tryPageNow && tryPageNow.spots) || [];
    var found = spots.filter(function (s) { return s.page === (spot && spot.page) && s.block === spot.block; })[0];
    if (!found) return { problem: "That spot isn't on that page any more." };
    if (found.anchor === null) {
      var taken = new Set(spots.map(function (s) { return s.anchor; }).filter(Boolean));
      found.anchor = HLSpots.newAnchor(found.heading, taken);
    }
    return { value: found.page + "#" + found.anchor };
  }
  var tryButtonsState = tryState;
  tryState = function (page, docs, extra) {
    var res = tryButtonsState(page, docs, extra);
    if (page) {
      tryPageNow = page;
      res.linkTo = { spots: page.spots || [], files: [], booking: false, demo: "/?try-it" };
      res.noButtons = (page.noButtons || []).concat((T.lay[pagePath] || []).filter(function (e) { return e.isNew && !e.removed && (tryPieceOf(e) || {}).noButtons; }).map(function (e) { return { block: e.key, reason: tryPieceOf(e).noButtons }; }));
    }
    if (extra) res.menuPages = BOOT.fixedMenu ? null : tryMenuPages(extra.pages || [], extra.menu || []);
    return res;
  };

  var tryButtonsListView = tryListView;
  tryListView = function (page, list) {
    var view = tryButtonsListView(page, list);
    if (!list.row) return view;
    view.row = true;
    /* In a part that is new too, each button is named by its place. */
    if (typeof list.block === "string") {
      view.added = [];
      page.blocks.forEach(function (b) {
        if (b.index !== list.block) return;
        b.fields.forEach(function (f) {
          var m = ITEM_F.exec(f.pointer);
          if (!m || m[1] !== list.pointer || m[3] !== "/action/label") return;
          var full = "/blocks/" + list.block + "/content" + f.pointer;
          var said = T.edits[tryEditKey(full)];
          var goes = T.edits[tryEditKey(full.replace(/label$/, "href"))];
          view.added.push({ id: Number(m[2]), at: Number(m[2]), href: goes ? goes.value : f.href || "", fields: [Object.assign({}, f, { pointer: full, value: said ? said.value : f.value })] });
        });
      });
      return view;
    }
    var d = tryItemDraft(list);
    view.added.forEach(function (a) {
      d.added.forEach(function (kept1) {
        if (kept1.id !== a.id) return;
        var edit = T.edits[tryEditKey("/blocks/" + list.block + "/content" + list.pointer + "/@" + a.id + "/action/href")];
        a.href = edit ? edit.value : kept1.href;
      });
    });
    return view;
  };
  var tryButtonsListAction = tryListAction;
  tryListAction = function (page, body) {
    var list = null;
    (page.lists || []).forEach(function (l) { if (l.row && l.block === body.block && l.pointer === body.list) list = l; });
    if (!list || body.action !== "add-item") return tryButtonsListAction(page, body);
    var d = tryItemDraft(list);
    if (tryShownRefs(list, d).length >= tryRoom(list)) return tryFull(list);
    var action = body.content && body.content.action;
    var says = action && typeof action.label === "string" ? action.label.trim() : "";
    if (says === "") return tryRefuse("Write what the button says.");
    if (says.length > 40) return tryRefuse(HLWords.thisThing("Button") + " is " + says.length + " letters. It fits 40.");
    var made = action.spot ? trySpotHref(action.spot) : action.href ? tryPlaceHref(action.href) : { problem: "Choose where the button goes." };
    if (made.problem) return tryRefuse(made.problem);
    var id = d.nextId;
    d.nextId += 1;
    if (d.order) d.order.push("@" + id);
    d.word = list.itemWord;
    var place = tryShownRefs(list, d).length + 1;
    d.added.push({ id: id, href: made.value, fields: [{ pointer: list.pointer + "/@" + id + "/action/label", kind: "text", word: "Button", row: "Button " + place, label: "Button " + place + ": button text", max: 40, min: 1, required: true, value: says }] });
    return { ok: true, count: tryCount(), layout: tryLayoutOf(pagePath), list: tryListView(page, list), id: "@" + id };
  };

  var tryButtonsSaveHref = trySaveHref;
  trySaveHref = function (site, body) {
    var made = body.spot ? trySpotHref(body.spot) : tryPlaceHref(String(body.value));
    if (made.problem) return tryRefuse(made.problem);
    var full = String(body.pointer);
    var own = /\/buttons\/@[0-9]+\/action\/href$|^\/blocks\/@[a-z0-9]+\/content\/buttons\/[0-9]+\/action\/href$/.test(full);
    /* A new button's words, saved with its place: both or neither. */
    if (own && body.label !== undefined) {
      var said = tryPageNow ? trySave(tryPageNow, { page: body.page, pointer: full.replace(/href$/, "label"), value: body.label }) : tryRefuse("This page isn't ready yet. Try again in a moment.");
      if (!said.ok) return said;
    }
    var slot = null;
    slots.forEach(function (s2) { if (s2.full === full.replace(/\/href$/, "/label")) slot = s2; });
    if (!own && (!slot || slot.hrefOrig === null)) return tryButtonsSaveHref(site, body);
    tryKeep(full, { value: own ? "" : slot.hrefOrig, row: "Where a button goes" }, made.value);
    /* Its words, for its row in Your changes: its own page may not be open then. */
    if (slot && T.edits[tryEditKey(full)]) T.edits[tryEditKey(full)].says = visible(slot, shown(slot));
    return { ok: true, count: tryCount() };
  };

  /* ---------- the demo's menu: the sample's own pages, kept in this tab ---------- */

  var MENU_KEY = "/menu/order";
  function tryMenuNames(pages, menu) {
    var order = menu.map(function (m) { return m.path; });
    pages.forEach(function (p) {
      var edit = T.edits[tryEditKey("/menu", p.path)];
      if (!edit) return;
      var at = order.indexOf(p.path);
      if (edit.value === null && at >= 0) order.splice(at, 1);
      else if (edit.value !== null && at < 0) order.push(p.path);
    });
    var kept1 = T.edits[tryEditKey(MENU_KEY, "/")];
    if (kept1) {
      var first = kept1.value.filter(function (path) { return order.indexOf(path) >= 0; });
      order = first.concat(order.filter(function (path) { return first.indexOf(path) < 0; }));
    }
    return order;
  }
  var tryMenuKept = { pages: [], menu: [] };
  function tryMenuPages(pages, menu) {
    tryMenuKept = { pages: pages, menu: menu };
    var order = tryMenuNames(pages, menu);
    var nameOf1 = function (path) {
      var label = menu.filter(function (m) { return m.path === path; })[0];
      var edit = T.edits[tryEditKey("/menu/label", path)];
      var added = T.edits[tryEditKey("/menu", path)];
      if (edit) return edit.value;
      if (added && added.value) return added.value.label;
      return label ? label.label : pages.filter(function (p) { return p.path === path; })[0].name;
    };
    return order.map(function (path, at) { return { path: path, name: nameOf1(path), inMenu: true, earlier: at > 0, later: at < order.length - 1 }; })
      .concat(pages.filter(function (p) { return order.indexOf(p.path) < 0; }).map(function (p) { return { path: p.path, name: p.name, inMenu: false, earlier: false, later: false }; }));
  }
  function trySaveMenu(body) {
    var path = String(body.page);
    var order = tryMenuNames(tryMenuKept.pages, tryMenuKept.menu);
    var was = tryMenuKept.menu.map(function (m) { return m.path; });
    if (body.pointer === "/menu") {
      var inSite = was.indexOf(path) >= 0;
      var key = tryEditKey("/menu", path);
      if ((body.value !== null) === inSite) delete T.edits[key];
      else T.edits[key] = { page: path, pointer: "/menu", value: body.value, before: null, label: "Menu" };
    } else {
      var at = order.indexOf(path);
      var next = body.value === "earlier" ? at - 1 : at + 1;
      if (at < 0 || next < 0 || next >= order.length) return tryRefuse("This page is already " + (body.value === "earlier" ? "first" : "last") + " in the menu.");
      order[at] = order[next];
      order[next] = path;
      var orderKey = tryEditKey(MENU_KEY, "/");
      if (same(order, was)) delete T.edits[orderKey];
      else T.edits[orderKey] = { page: "/", pointer: MENU_KEY, value: order, before: was, label: "Menu order" };
    }
    return { ok: true, count: tryCount() };
  }
  /* The name of a page this tab put in the menu is part of putting it there. */
  function tryMenuName(body) {
    var key = tryEditKey("/menu", String(body.page));
    var says = String(body.value).trim();
    if (says.length < 1 || says.length > 24) return tryRefuse("Name in the menu needs 1 to 24 characters. It has " + says.length + ".");
    T.edits[key] = Object.assign({}, T.edits[key], { value: Object.assign({}, T.edits[key].value, { label: says }) });
    return { ok: true, count: tryCount() };
  }
  /* The menu's changes in the Worker's words, in Your changes and in Undo. */
  var tryButtonsEditWords = tryEditWords;
  tryEditWords = function (e) {
    if (e.pointer === "/menu") return e.value === null ? "Taken out of the menu" : "Put in the menu: " + tryQuote(String(e.value.label));
    if (e.pointer === MENU_KEY) return "The order of your menu";
    return tryIsPlace(e) ? HLWords.buttonGoes(tryButtonSays(e), String(e.value), tryPlaces(), TRY_PLACE) : tryButtonsEditWords(e);
  };
  /* Where a button goes is said by its words and the name of the place, as the Worker says it. */
  var TRY_PLACE = { upload: uploadName, spot: spotHeading };
  function tryIsPlace(e) { return e.page.charAt(0) === "/" && /^\/blocks\/.+\/href$/.test(String(e.pointer)) && typeof e.value === "string"; }
  function tryPlaces() {
    var known = ((st && st.pages) || []).concat(PLACES);
    return known.concat(Object.keys(T.names).map(function (path) { return { path: path, name: T.names[path] }; }));
  }
  function tryButtonSays(e) {
    var ptr = String(e.pointer).replace(/href$/, "label");
    var typed = T.edits[tryEditKey(ptr, e.page)];
    if (typed && typeof typed.value === "string") return tryQuote(typed.value);
    var said = e.says || "";
    var m = TRY_ITEM.exec(ptr);
    if (m && m[4] !== undefined) ((T.items[e.page + "|" + m[1] + "|" + m[2]] || {}).added || []).forEach(function (a) { if (a.id === Number(m[4])) a.fields.forEach(function (f) { if (/\/action\/label$/.test(f.pointer)) said = f.value; }); });
    return tryQuote(said);
  }
  var tryButtonsWas = tryWas;
  tryWas = function (e) {
    if (!tryIsPlace(e)) return tryButtonsWas(e);
    return typeof e.before === "string" && e.before !== "" ? HLWords.placeName(e.before, tryPlaces(), TRY_PLACE) : undefined;
  };
  var tryButtonsLabel = tryLabelFor;
  tryLabelFor = function (name, body, res, before, changes) {
    if (name === "revert" && body && (body.pointer === "/menu" || body.pointer === MENU_KEY)) {
      var had = (JSON.parse(before).edits || {})[tryEditKey(String(body.pointer), String(body.page))];
      if (body.pointer === MENU_KEY) return "took back the order of your menu";
      return "took back " + (had && had.value === null ? "taking " + tryWhere(body.page) + " out of the menu" : "putting " + tryWhere(body.page) + " in the menu");
    }
    if (name === "draft" && body && (body.pointer === "/menu" || body.pointer === MENU_KEY)) {
      if (body.pointer === MENU_KEY) return "the order of your menu";
      return body.value === null ? "took " + tryWhere(body.page) + " out of the menu" : "put " + tryWhere(body.page) + " in the menu";
    }
    if (name === "draft" && body && body.label !== undefined) return "button on " + tryWhere(body.page);
    return tryButtonsLabel(name, body, res, before, changes);
  };
  var tryButtonsApi = tryApi;
  tryApi = function (method, url, body) {
    if (method === "POST" && /\/draft$/.test(String(url)) && body && body.pointer === "/menu/label" && (T.edits[tryEditKey("/menu", String(body.page))] || {}).value) return Promise.resolve(tryMenuName(body));
    if (method === "POST" && /\/draft$/.test(String(url)) && body && body.label !== undefined && !body.spot) return Promise.all([tryPage(), trySite()]).then(function (got) { tryPageNow = got[0]; return trySaveHref(got[1], body); });
    if (method === "POST" && /\/draft$/.test(String(url)) && body && (body.pointer === "/menu" || body.pointer === MENU_KEY)) return Promise.resolve(trySaveMenu(body));
    if (method === "POST" && /\/draft$/.test(String(url)) && body && body.spot) return Promise.all([tryPage(), trySite()]).then(function (got) {
      tryPageNow = got[0];
      if (/\/href$/.test(String(body.pointer))) return trySaveHref(got[1], body);
      /* A link inside words: the section's address goes where the words wait for it, as the Worker does it. */
      var made = trySpotHref(body.spot);
      if (made.problem) return tryRefuse(made.problem);
      var said = HLSpots.withSpot(String(body.value), body.spot.page, made.value);
      var res = trySave(got[0], Object.assign({}, body, { value: said }));
      return res.ok ? Object.assign(res, { value: said }) : res;
    });
    return tryButtonsApi(method, url, body);
  };`;

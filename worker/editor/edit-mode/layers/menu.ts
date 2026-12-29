// The menu layer of the owner's editor (the last round of build 12), put in at /*HL_QUICK*/ after quick.ts: a tap or Enter on a link of the site's
// menu, in the header or the footer, opens a small sheet for that link, and a new name shows in the menu at once.
// A site whose menu is code (fixedMenu) sends no `menu` in the state answer, so nothing here applies there.
// Build 13, pull request 2: **Your menu**, one screen with every page: In the menu, Move earlier, Move later and its name.
// Same rules as script.ts: plain ES2020, no backticks or dollar-brace, nodes only through createElement and textContent.
import { MENU_FIXED_MESSAGE } from "../../../../src/settings/menu-fixed.ts";

export const MENU_SCRIPT = `  var MENU_FIXED = ${JSON.stringify(MENU_FIXED_MESSAGE)};\n` + String.raw`  /* ---------- the site's menu links (build 12) ---------- */

  /* Each link with the text the build gave it: { a, text, words }. */
  var menuKept = [];
  function menuKeep(a) {
    var kept = menuKept.filter(function (k) { return k.a === a; })[0];
    if (kept) return kept;
    var walker = document.createTreeWalker(a, NodeFilter.SHOW_TEXT);
    while (walker.nextNode() && walker.currentNode.nodeValue.trim() === "") { /* on to the first words */ }
    var text = walker.currentNode.nodeType === 3 ? walker.currentNode : null;
    kept = { a: a, text: text, words: text ? text.nodeValue : "" };
    menuKept.push(kept);
    return kept;
  }
  /* A name as a link draws it: an arrow at its end is a picture there. */
  function menuPlain(name) { return String(name).replace(/\s*[\u2192\u2198\u2193]$/, "").trim(); }
  /* The menu name's own change, in the draft or on its way to the site; null when there is none. */
  function menuEdit(path) {
    var mine = function (e) { return e.page === path && e.pointer === "/menu/label"; };
    var held = st.draft.published ? st.draft.published.edits : [];
    return st.draft.edits.filter(mine)[0] || held.filter(mine)[0] || null;
  }
  /* The page a link of the menu goes to and its name there now, or null: only a link outside the page's own part whose words are that name, so a button of the frame that goes to the same page is not one. */
  function menuEntry(a) {
    if (!st || !Array.isArray(st.menu) || !a || !a.closest("header,footer") || a.closest("main,[data-hl-logo]") || !sameSite(a)) return null;
    var url = new URL(a.href, location.href);
    if (url.hash !== "") return null;
    var path = url.pathname.replace(/(.)\/$/, "$1");
    var page = st.menu.filter(function (m) { return m.path === path; })[0];
    if (!page) return null;
    var e = menuEdit(path);
    var kept = menuKeep(a);
    var names = [page.label].concat(e ? [e.before, e.value] : []).map(menuPlain);
    if (!kept.text || names.indexOf(kept.words.trim()) < 0) return null;
    return { path: path, name: e ? String(e.value) : page.label, edit: e, kept: kept };
  }
  function paintMenu() {
    document.querySelectorAll("header a[href],footer a[href]").forEach(function (a) {
      var m = menuEntry(a);
      if (!m) return;
      var want = m.edit && !showBefore ? menuPlain(m.edit.value) : m.kept.words;
      if (m.kept.text.nodeValue !== want) m.kept.text.nodeValue = want;
    });
  }
  var menuBasePaint = paintAll;
  paintAll = function () {
    menuBasePaint();
    paintMenu();
  };

  var menuBaseCtx = ctxFor;
  ctxFor = function (t) {
    var ctx = menuBaseCtx(t);
    var m = ctx && ctx.kind === "link" && ctx.sectionKey === null ? menuEntry(ctx.node) : null;
    if (!m) return ctx;
    ctx.kind = "menulink";
    ctx.menu = m;
    ctx.note = "";
    ctx.heading = "Menu link: " + m.name;
    return ctx;
  };
  /* In the demo a new page is drawn in place of the page it was made on: going back to that one is closing it. */
  function menuGo(path) {
    if (lay.home && lay.home.path === path) { closeSheet({ noFocus: true }); leaveNewPage(); }
    else leaveTo(pageHref(path));
  }
  function menuMain(body, ctx) {
    var m = ctx.menu;
    if (m.path !== pagePath) addAct(body, "Go to this page", function () { menuGo(m.path); }, "", "go");
    addAct(body, "Change its name in the menu", function () {
      sh.tile = "menu-name";
      var field = { pointer: "/menu/label", label: "Name in the menu", value: m.name };
      metaView(ctx, field.pointer, { page: m.path, field: field, title: "Name in the menu", done: focusBack });
    }, "", "menu-name");
  }
  /* Escape also folds a phone's open menu away, link and all: the cursor then goes to the button that opens it. */
  var menuBaseBack = focusBack;
  focusBack = function () {
    var a = sh.opener;
    var folded = a && a.closest && sh.ctx && sh.ctx.kind === "menulink" ? a.closest("[inert]") : null;
    var opens = folded && folded.id ? document.querySelector('[aria-controls="' + folded.id + '"]') : null;
    if (opens) opens.focus({ preventScroll: true });
    else menuBaseBack();
  };
  /* ---------- Your menu: every page, in or out and in what order (build 13) ---------- */

  function menuSaveChange(path, pointer, value, said, tell, after) {
    api("POST", "/owner/edit/draft", { page: path, pointer: pointer, value: value }).then(function (res) {
      if (!res.ok) { tell(words(res.problems, res.message || "That could not be saved.")); return; }
      return kept(res, function () { announce(said); after(); });
    }).catch(function (e) { if (isSignin(e)) { closeSheet({ noFocus: true }); signedOut(); } else tell(lostWords(e)); });
  }
  function menuScreen(focusKey) {
    var host = el("div", "");
    var err = el("p", "err");
    err.setAttribute("role", "alert");
    var pages = st && st.menuPages;
    var focus = null;
    if (!pages) host.appendChild(el("p", "snote", MENU_FIXED));
    else {
      host.appendChild(el("p", "help", "These changes show on every page once you publish."));
      /* One page in the menu has nowhere to move. */
      var only = pages.filter(function (p) { return p.inMenu; }).length === 1;
      pages.forEach(function (p, at) {
        var group = el("div", "grp");
        group.setAttribute("role", "group");
        group.setAttribute("aria-labelledby", "hl-menu-" + at);
        var name = el("h3", "part", p.name);
        name.id = "hl-menu-" + at;
        group.appendChild(name);
        /* What stops a tap is said under the page it was about, where the owner is looking. */
        var tell = function (text) { group.appendChild(err); err.textContent = text; showNear(err); };
        var act = function (label, key, run, why) {
          var b = addAct(group, label, run, why || "", key + p.path);
          b.setAttribute("aria-label", label + ": " + p.name);
          if (focusKey === key + p.path) focus = b;
          return b;
        };
        var again = function (key) { return function () { if (sh.open) menuScreen(key + p.path); }; };
        var on = button("In the menu: " + (p.inMenu ? "Yes" : "No"), "act", function () {
          if (p.inMenu) menuSaveChange(p.path, "/menu", null, p.name + " is out of the menu, not published.", tell, again("in"));
          else if (p.name.length > 24) menuNameNew(p);
          else menuSaveChange(p.path, "/menu", { label: p.name }, p.name + " is in the menu, not published.", tell, again("in"));
        });
        on.setAttribute("role", "switch");
        on.setAttribute("data-act", "in" + p.path);
        on.setAttribute("aria-checked", String(p.inMenu));
        /* The words on it first, as they are read on the screen, then which page it is about. */
        on.setAttribute("aria-label", "In the menu: " + (p.inMenu ? "Yes" : "No") + ", " + p.name);
        group.appendChild(on);
        if (focusKey === "in" + p.path) focus = on;
        if (p.inMenu && only) {
          group.appendChild(el("p", "snote", p.name + " is the only page in your menu."));
          if (st.layout) act("New page", "new", function () {
            newPageView();
            sh.backTo = function () { menuScreen("new" + p.path); };
            sh.back.hidden = false;
          }, lay.frozen ? FROZEN : "").removeAttribute("aria-label");
        }
        if (p.inMenu && !only) {
          act("Move earlier", "earlier", function () { menuSaveChange(p.path, "/menu/order", "earlier", "Moved " + p.name + " earlier, not published.", tell, again("earlier")); }, p.earlier ? "" : "It is already first.");
          act("Move later", "later", function () { menuSaveChange(p.path, "/menu/order", "later", "Moved " + p.name + " later, not published.", tell, again("later")); }, p.later ? "" : "It is already last.");
        }
        if (p.inMenu) {
          act("Change its name", "name", function () {
            var field = { pointer: "/menu/label", label: "Name in the menu", value: p.name };
            var back = function () { if (sh.open) menuScreen("name" + p.path); };
            metaView(sh.ctx, field.pointer, { page: p.path, field: field, title: "Name in the menu", stay: true, done: back });
            sh.backTo = back;
            sh.back.hidden = false;
          });
        }
        host.appendChild(group);
      });
    }
    /* The list stays where the owner left it, with the control they pressed still under their finger. */
    var pressed = sh.view === "menu" ? Array.prototype.filter.call(sh.body.querySelectorAll("[data-act]"), function (n) { return n.getAttribute("data-act") === focusKey; })[0] : null;
    var was = pressed ? pressed.getBoundingClientRect().top : null;
    showView({ id: "menu", title: "Your menu", nodes: [host, err], focus: focus, form: true });
    if (focus && was !== null) sh.body.scrollTop += focus.getBoundingClientRect().top - was;
    else if (focus) focus.scrollIntoView({ block: "nearest", behavior: "auto" });
  }
  /* A name too long for the menu is shortened first. */
  function menuNameNew(p) {
    var input = el("input", "");
    input.id = "hl-menu-new";
    input.setAttribute("type", "text");
    input.setAttribute("maxlength", "24");
    var lab = el("label", "fld", "Name in the menu");
    lab.setAttribute("for", input.id);
    var err = errLine();
    input.addEventListener("input", function () { if (err.textContent) boxErr(input, err, ""); });
    var save = button("Save", "primary", function () {
      var value = input.value.trim();
      if (value === "") { boxErr(input, err, "Type a short name for the menu."); return; }
      menuSaveChange(p.path, "/menu", { label: value }, value + " is in the menu, not published.", function (t) { if (isLostWords(t)) err.textContent = t; else boxErr(input, err, t); }, function () { if (sh.open) menuScreen("in" + p.path); });
    });
    var acts = el("div", "acts");
    acts.appendChild(save);
    showView({ id: "menu-new", title: "Name in the menu", sub: p.name, nodes: [lab, input, err, acts], focus: input, form: true, backTo: function () { menuScreen("in" + p.path); } });
  }`;

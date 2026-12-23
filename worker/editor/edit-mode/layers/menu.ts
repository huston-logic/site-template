// The menu layer of the owner's editor (the last round of build 12), put in at /*HL_QUICK*/ after quick.ts: a tap or Enter on a link of the site's
// menu, in the header or the footer, opens a small sheet for that link, and a new name shows in the menu at once.
// A site whose menu is code (fixedMenu) sends no `menu` in the state answer, so nothing here applies there.
// Same rules as script.ts: plain ES2020, no backticks or dollar-brace, nodes only through createElement and textContent.
export const MENU_SCRIPT = String.raw`  /* ---------- the site's menu links (build 12) ---------- */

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
  };`;

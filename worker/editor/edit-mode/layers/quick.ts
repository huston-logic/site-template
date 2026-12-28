// The quick layer of the owner's editor (Quick changes, design build 12, 8.1), put in at /*HL_QUICK*/. The bar's button opens
// "What do you want to do?": the ask line, the jobs this site can do (the state answer's `jobs`), in the owner's words, then
// today's tiles under "Everything else".
// A job opens its screen, or goes to its page and opens its Add, or rings the things to tap. A job can also arrive as the
// address's #hl-job= (the owner home's links). Runs inside the editor's own function (script.ts), after the ask box; the
// demo has a twin in ../try-it/layers/. Same rules as script.ts: plain ES2020, no backticks or dollar-brace, nodes only
// through createElement and textContent.
export const QUICK_SCRIPT = `
  /* ---------- Quick changes (build 12) ---------- */

  var QUICK_TITLE = "What do you want to do?";
  var QUICK_PLACE = "Say it in a sentence\\u2026";
  var QUICK_SHOWN = 8;
  var QUICK_KEY = "hl-edit-job";
  /* The fragments this tab has read, by their own words: one that comes back is never run a second time. */
  var QUICK_TAKEN = "hl-edit-jobs-read";
  var QUICK_POINT = {
    words: "Tap the words you want to change.",
    photo: "Tap the photo you want to change.",
    price: "Tap the price you want to change.",
    button: "Tap the button you want to change.",
    section: "Tap the part of the page you want to hide."
  };
  /* A job that asks for a part of the page for something other than hiding it says what for. */
  var QUICK_SAYS = { "add-button": "Tap the part of the page that needs a button." };
  /* The label and the grey words are the same, so saying what is shown finds the box. */
  var QUICK_NAME = "Say it in a sentence";
  var QUICK_NONE = "That can't be added here.";
  /* The jobs about one kind of part: they point inside it only. */
  var QUICK_PARTS = { "hiring": "hiring", "special-offer": "offer", "price-list-item": "price-list" };
  var quick = { all: false, point: "", nodes: [], arrive: null, tile: "", fromNew: false };

  function quickList() { return st && Array.isArray(st.jobs) ? st.jobs : []; }
  function quickJob(id) { return quickList().filter(function (j) { return j.id === id; })[0] || null; }
  function quickCtx() {
    var ctx = lineCtx();
    ctx.node = ui.more;
    return ctx;
  }

  /* The screen: sh.quickFrom says it was opened from More, so Back returns there. */
  function quickView(ctx) {
    sh.base = "quick";
    sh.quickChild = "";
    sh.keepFocus = "";
    var list = quickList();
    var body = el("div", "quick");
    var rest = el("div", "");
    var chosen = null;
    var add = function (host, job) {
      var b = button(job.words, "act", function () { quickChoose(job); });
      b.setAttribute("data-act", "job-" + job.id);
      host.appendChild(b);
      if (job.id === sh.lastJob) chosen = b;
    };
    list.slice(0, QUICK_SHOWN).forEach(function (job) { add(body, job); });
    list.slice(QUICK_SHOWN).forEach(function (job) { add(rest, job); });
    if (chosen && rest.contains(chosen)) quick.all = true;
    if (rest.firstChild) {
      if (quick.all) body.appendChild(rest);
      else {
        var more = button("More things you can do", "act qmore", function () {
          quick.all = true;
          body.replaceChild(rest, more);
          rest.firstChild.focus({ preventScroll: true });
          rest.firstChild.scrollIntoView({ block: "nearest" });
        });
        more.setAttribute("data-act", "quick-more");
        body.appendChild(more);
      }
    }
    /* Today's tiles, under their own heading: nothing that was on the bar's first screen is a tap further away. */
    var other = el("div", "grp qelse");
    /* A tile used since the last job is where Back returns. */
    other.addEventListener("click", function (e) {
      var b = e.target.closest("[data-act]");
      if (!b) return;
      sh.lastJob = "";
      quick.tile = b.getAttribute("data-act");
    }, true);
    other.setAttribute("role", "group");
    other.setAttribute("aria-labelledby", "hl-else-label");
    var head = el("h3", "part", "Everything else");
    head.id = "hl-else-label";
    other.appendChild(head);
    moreTiles(ctx, other);
    /* The ask line is on this screen too, so the way to a person has its line, and takes along what is typed there. */
    var foot = el("div", "personfoot");
    var us = personButton("act askrow", function () { sh.lastAct = "send"; sh.tile = "send"; sendView(ctx, "", line.box.value.trim()); });
    us.setAttribute("data-act", "send");
    us.setAttribute("aria-describedby", "hl-quick-person");
    var says = el("p", "help", PERSON_LINE);
    says.id = "hl-quick-person";
    foot.appendChild(us);
    foot.appendChild(says);
    other.appendChild(foot);
    body.appendChild(other);
    if (!chosen && quick.tile) chosen = other.querySelector('[data-act="' + quick.tile + '"]');
    var err = el("p", "err");
    err.setAttribute("role", "alert");
    /* On a touch screen the box is not focused for the owner: the keyboard would cover the list. */
    showView({ id: "quick", title: QUICK_TITLE, nodes: [body, err], focus: chosen || (useCard() ? body.querySelector("button") : line.box) });
    sh.err = err;
  }

  var quickBaseHere = lineHere;
  lineHere = function () { return sh.view === "quick" || quickBaseHere(); };

  /* A screen opened from the list gets Back to the list (sh.quickChild). */
  var quickBaseShow = showView;
  showView = function (spec) {
    var home = spec.id === "quick";
    if (sh.view === "quick" && !home) sh.quickChild = spec.id;
    quickBaseShow(spec);
    if (home) {
      line.box.setAttribute("placeholder", QUICK_PLACE);
      line.label.textContent = QUICK_NAME;
    } else if (line.label.textContent === QUICK_NAME) {
      line.box.setAttribute("placeholder", LINE_PLACE);
      line.label.textContent = LINE_LABEL;
    }
    if (home) {
      /* The chip stays only when the ask is about one thing. */
      if (!line.chip.on && line.chipWrap) line.chipWrap.hidden = true;
      sh.back.hidden = !sh.quickFrom;
      sh.dlg.classList.add("own");
    } else if (sh.quickChild === spec.id) sh.back.hidden = false;
  };

  var quickBaseBack = backToMain;
  backToMain = function () {
    if (sh.view === "quick") {
      if (!sh.quickFrom) return;
      sh.keepFocus = "quick";
      moreView(sh.ctx);
      sh.quickFrom = false;
      sh.quickChild = "";
      sh.back.hidden = !!sh.ctx.bare;
      var row = sh.body.querySelector('[data-act="quick"]');
      if (row) row.focus({ preventScroll: true });
      return;
    }
    if (quick.fromNew && sh.quickChild && sh.view === sh.quickChild) {
      quick.fromNew = false;
      sh.quickChild = "";
      if (sh.quickCtx) sh.ctx = sh.quickCtx;
      sh.base = "more";
      newView(sh.ctx);
      return;
    }
    if (sh.quickChild && (sh.view === sh.quickChild || sh.base === "quick")) {
      if (sh.quickCtx) sh.ctx = sh.quickCtx;
      quickView(sh.ctx);
      return;
    }
    quickBaseBack();
  };

  var quickBaseOpen = openSheet;
  openSheet = function (ctx, first) {
    if (session) return;
    quickEnd();
    sh.quickChild = "";
    sh.quickCtx = null;
    sh.quickFrom = false;
    sh.lastJob = "";
    quick.all = false;
    quick.fromNew = false;
    quick.tile = "";
    quickBaseOpen(ctx, first);
  };

  var quickBaseThing = openThing;
  openThing = function (ctx) {
    quickEnd();
    quickBaseThing(ctx);
  };

  /* More, from a thing: Quick changes is its first row. */
  var quickBaseMore = moreView;
  moreView = function (ctx) {
    quickBaseMore(ctx);
    if (ctx.bare) return;
    var host = sh.body.firstChild;
    var row = button("Quick changes", "act", function () { sh.quickFrom = true; quick.tile = ""; quickView(ctx); });
    row.setAttribute("data-act", "quick");
    host.insertBefore(row, host.firstChild);
  };

  /* ---------- choosing a job ---------- */

  function quickChoose(job) {
    quick.tile = "";
    sh.lastJob = job.id;
    hintDone();
    quickRun(job);
  }

  /* The things a pointing job asks the owner to tap, on this page, by the same rule the Worker counts them with. */
  function quickThings(job) {
    var kind = job.go.point;
    /* A site's own section that serves the job goes by its own type. */
    var part = QUICK_PARTS[job.id] ? job.part || QUICK_PARTS[job.id] : undefined;
    var inPart = function (n) { return !part || !!n.closest('[data-block="' + part + '"]'); };
    if (kind === "section") {
      var parts = pageEl ? Array.prototype.slice.call(pageEl.querySelectorAll("[data-hl-b]")) : [];
      /* A part that takes no button, or no more of them, is not offered for one. */
      var takes = function (n) { var row = rowOf(n.getAttribute("data-hl-b")); return !!row && row.canAdd; };
      return parts.filter(function (n) { return isShowable(n) && (!part || n.getAttribute("data-block") === part) && (job.id !== "add-button" || takes(n)); });
    }
    var found = slots.filter(function (s) {
      /* An offer's last day is a date on the page: it is pointed at with the offer's words. */
      if (kind === "words") return s.field.kind === "text" || (job.id === "special-offer" && s.field.kind === "date");
      if (kind === "photo") return s.field.kind === "image";
      if (kind === "price") return /\\/price$/.test(String(s.ptr));
      if (!/\\/label$/.test(String(s.ptr)) || s.hrefOrig === null) return false;
      return job.id !== "replace-pdf" || String(s.hrefOrig).indexOf("/files/") === 0;
    }).map(function (s) { return s.node; });
    return found.filter(function (n) { return isShowable(n) && inPart(n); });
  }

  /* A job whose thing is on another page goes there, and is kept for that one page load. */
  function quickAway(job) {
    var go = job.go;
    var at = job.where ? job.where.page : "";
    var to = "";
    if (go.add || go.screen === "post") to = at;
    else if (go.point && quickThings(job).length === 0) to = at || "/";
    else if (go.screen === "new-page" && !(st && st.layout)) to = "/";
    if (!to || to === pagePath) return false;
    try { sessionStorage.setItem(QUICK_KEY, JSON.stringify({ id: job.id, path: to })); } catch (e) { /* no storage: the owner lands on the page */ }
    leaveTo(pageHref(to));
    return true;
  }

  function quickRun(job) {
    if (quickAway(job)) return;
    var go = job.go;
    if (go.add || go.screen === "post") quickAdd(job);
    else if (go.point) quickPoint(job);
    else quickScreen(go);
  }

  /* Scrolls the sheet's own body (never the page) so node is at its top, and gives it the cursor. */
  function quickShow(node, top) {
    if (!node) return;
    sh.body.scrollTop += (top || node).getBoundingClientRect().top - sh.body.getBoundingClientRect().top;
    node.focus({ preventScroll: true });
  }

  /* This page's Google boxes and menu name, at one field, with its label in view. */
  function quickMeta(pointer) {
    var ids = metaFields().map(function (f) { return f.pointer; });
    var at = ids.indexOf(pointer);
    if (at < 0) return false;
    metaView(sh.ctx, pointer);
    var input = sh.body.querySelector("#hl-meta-" + at);
    quickShow(input, sh.body.querySelector('label[for="hl-meta-' + at + '"]'));
    return true;
  }

  function quickScreen(go) {
    var ctx = sh.ctx;
    if (go.screen === "style") styleView(ctx);
    /* A list of the pieces, which the keyboard and a screen reader reach, in place of rings on the cards. */
    else if (go.screen === "catalog") catalogView(ctx);
    else if (go.screen === "menu") menuScreen("");
    else if (go.screen === "search-text") {
      /* This page's search title, in its box; a page without one gets the list of pages. */
      if (!quickMeta("/title")) pageView(ctx);
    } else if (go.screen === "new-page") {
      if (st && st.layout) newPageView();
      else newView(ctx);
    } else if (go.screen === "closure" || go.screen === "hours" || go.screen === "announcement") {
      /* The hours layer's own screens, each with Back to this list. */
      var id = sh.lastJob;
      openHoursJob(go.screen, ctx.date || "", function () {
        sh.ctx = ctx;
        sh.lastJob = id;
        quickView(ctx);
      });
      sh.lastJob = id;
    } else bizView(ctx, go.screen, { focus: go.focus });
  }

  function quickNothing(cols) {
    var told = cols.filter(function (c) { return !!c.why; })[0];
    var send = personButton("act askrow", function () { sendView(sh.ctx); });
    send.setAttribute("data-act", "send");
    showView({ id: "quick-none", title: PART, sub: sh.ctx.sectionName, nodes: [el("p", "snote", told ? told.why : QUICK_NONE), send] });
    sh.base = "quick";
  }

  /* An add: the list's own Add, at its end, is brought into view and pressed: a new item walked line by line, or the short form of
     a team member, a post, an event or a video. Where the part has no Add, one line says so. */
  function quickAdd(job) {
    var key = job.where ? String(job.where.block) : "";
    var wrap = key ? wrapOf(key) : null;
    if (!wrap) { newView(sh.ctx); return; }
    var list = listsOf(key).filter(function (l) { return l.canAdd && !l.row; })[0];
    var cols = collectionsOf(key);
    var col = cols.filter(function (c) { return c.canAdd; })[0];
    var name = col ? key + col.kind : list ? list.block + list.pointer : "";
    var add = fur.hosts.filter(function (h) { return h.key === name && h.btn; })[0];
    if (!add) {
      wrap.scrollIntoView({ block: "start", behavior: "auto" });
      openSheet(sectionCtx(wrap, key));
      sh.lastJob = job.id;
      quickNothing(cols);
    } else {
      var from = sh.ctx;
      closeSheet({ noFocus: true });
      /* The card, or the form's sheet, brings its place on the page into sight by itself. */
      add.btn.click();
      /* A walk is a card of its own; a form is in the sheet, with Back to the list. */
      if (!sh.open) return;
      sh.quickCtx = from;
      sh.lastJob = job.id;
    }
    sh.quickChild = sh.view;
    sh.back.hidden = false;
  }

  /* ---------- New: what this site can add, each straight to its Add (the jobs that add something) ---------- */

  var NEW_ORDER = ["write-post", "add-event", "team-member", "question-answer", "gallery-photos", "add-review", "services", "add-video", "before-and-after"];
  /* away: the things that would go on another page, each saying which; they come after everything for this page. */
  function newAdds(host, ctx, away) {
    var rank = function (j) { var at = NEW_ORDER.indexOf(j.id); return at < 0 ? NEW_ORDER.length : at; };
    /* A thing added from inside its own part has its row there already. */
    var mine = function (j) { return !!j.where && j.where.page === pagePath && ctx.sectionKey !== null && String(j.where.block) === String(ctx.sectionKey); };
    var list = quickList().filter(function (j) { return !!j.adds && !mine(j) && away === (!!j.where && j.where.page !== pagePath); }).sort(function (a, b) { return rank(a) - rank(b); });
    if (list.length === 0) return;
    var group = el("div", "grp newadds");
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", away ? "Things to add on other pages" : "Things to add");
    list.forEach(function (job) {
      var row = addAct(group, job.adds + (away ? ", " : ""), function () {
        quickChoose(job);
        /* Back from what it opened returns here. */
        quick.fromNew = sh.open;
      }, lay.frozen ? FROZEN : "", "new-" + job.id);
      if (away) row.appendChild(el("span", "newat", "on " + placeOf(job.where.page)));
    });
    host.appendChild(group);
  }

  /* ---------- pointing: the sheet closes, the things wear a ring, one line says what to tap ---------- */

  function quickEnd() {
    if (!quick.point) return;
    quick.point = "";
    quick.nodes.forEach(function (n) { n.removeAttribute("data-hl-point"); });
    quick.nodes = [];
    ui.point.textContent = "";
    fitBody();
    hintPlace();
  }
  function quickPoint(job) {
    var kind = job.go.point;
    var nodes = quickThings(job);
    closeSheet({ noFocus: true });
    say("");
    quick.point = kind;
    quick.nodes = nodes;
    nodes.forEach(function (n) { n.setAttribute("data-hl-point", ""); });
    ui.saved.textContent = "";
    ui.point.textContent = QUICK_SAYS[job.id] || QUICK_POINT[kind];
    fitBody();
    hintPlace();
    var first = quickFirst(nodes);
    var on = quickLand(kind, first);
    afterPop(function () {
      /* A tap in the meantime ended the pointing. */
      if (quick.nodes !== nodes) return;
      /* The page may have been put back to where another of them is in sight. */
      var now = quickFirst(nodes);
      if (now !== first) on = quickLand(kind, now);
      if (now && !inSight(now)) bringTo(now);
      /* What the keyboard is on has to be seen too: a tall part can fill the screen while the mark at its top is above it. */
      else if (on && !inSight(on)) bringTo(kind === "section" ? now : on);
    });
  }
  /* The first of the things that is in sight, else the first. */
  function quickFirst(nodes) {
    for (var i = 0; i < nodes.length; i++) if (inSight(nodes[i])) return nodes[i];
    return nodes[0];
  }
  /* The keyboard lands on the first thing; a part of the page is reached by its own quiet mark. Answers what it landed on, or null for the bar. */
  function quickLand(kind, first) {
    var mark = kind === "section" && first ? marks[first.getAttribute("data-hl-b")] : null;
    var to = mark && mark.btn.isConnected ? mark.btn : !useCard() && first && first.hasAttribute("tabindex") ? stopOf(first) : null;
    if (to) to.focus({ preventScroll: true }); else toBar();
    return to;
  }
  var quickBaseHint = hintPlace;
  hintPlace = function () {
    quickBaseHint();
    if (ui.hint && quick.point) ui.hint.hidden = true;
  };

  /* The ring and the line go at the next tap. While a part of the page is asked for, a tap anywhere in one picks it. */
  var quickBaseTap = onTap;
  onTap = function (e) {
    var kind = quick.point;
    var t = e.target;
    if (!kind || !t || !t.closest || t === ui.host || t.closest("#hl-edit-host")) { quickBaseTap(e); return; }
    var wrap = kind === "section" && pageEl && !session && !t.hasAttribute("data-hl-strip") ? t.closest("[data-hl-b]") : null;
    quickEnd();
    if (wrap && pageEl.contains(wrap)) {
      e.preventDefault();
      e.stopPropagation();
      openThing(sectionCtx(wrap, wrap.getAttribute("data-hl-b")));
      return;
    }
    quickBaseTap(e);
  };

  var quickBaseBuild = buildUi;
  buildUi = function () {
    quickBaseBuild();
    var ring = el("style", "");
    ring.textContent = "[data-hl-point]{outline:3px solid " + C.acc + "!important;outline-offset:3px!important;box-shadow:0 0 0 6px " + C.white + "!important}" +
      "[data-hl-point][data-hl-b]{outline-offset:-3px!important;box-shadow:inset 0 0 0 6px " + C.white + "!important}";
    document.head.appendChild(ring);
    ui.root.appendChild(el("style", "", ".quick button.act{height:auto;line-height:1.35;padding-top:8px;padding-bottom:8px;text-wrap:balance}" +
      ".newadds button.act:has(.newat){display:block;height:auto;line-height:1.35;padding-top:8px;padding-bottom:8px}.newat{display:inline-block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:bottom}" +
      ".quick button.qmore{justify-content:center;font-weight:600}" +
      ".quick .qelse{margin:10px 0 0;padding-top:8px;border-top:1px solid " + C.line + "}" +
      /* "Quick changes" is longer than "More": on a phone the bar's buttons are narrower, so with no change it stays one row. */
      "@media (max-width:430px){.bar .row>button{padding-left:8px;padding-right:8px;min-width:44px}}" +
      /* The narrowest phones: the words in the empty ask box, and the longest row of a menu link, stay on one line. */
      "@media (max-width:359px){button.act[data-act=menu-name]{padding-left:8px;padding-right:8px;font-size:.9375rem}.linerow textarea{padding-left:8px;padding-right:2px}.linerow textarea::placeholder{font-size:.8125rem}}"));
    ui.point = el("p", "ol");
    ui.point.setAttribute("role", "status");
    ui.over.appendChild(ui.point);
    /* A button of the bar is a tap too; on the way down, so the button that starts a pointing does not end it. */
    ui.root.addEventListener("click", quickEnd, true);
  };

  /* ---------- a job that arrives with the page: the owner home's link, or one kept from the page before ---------- */

  /* Whether this load only shows an address again (a reload, Back or Forward). A link followed anew is a new ask, even to the same job. */
  function quickAgain() {
    var nav = window.performance && performance.getEntriesByType ? performance.getEntriesByType("navigation")[0] : null;
    return !!nav && (nav.type === "reload" || nav.type === "back_forward");
  }
  /* Marks a fragment as read; true when this tab had read it before. */
  function quickTake(fragment) {
    var read = [];
    try {
      read = JSON.parse(sessionStorage.getItem(QUICK_TAKEN) || "[]");
      if (!Array.isArray(read)) read = [];
      var before = read.indexOf(fragment) >= 0;
      if (!before) sessionStorage.setItem(QUICK_TAKEN, JSON.stringify(read.concat([fragment]).slice(-20)));
      return before;
    } catch (e) { return false; }
  }
  /* Takes the fragment out of the address, and out again when it comes back: the page's own start-up writes the address it was loaded
     with once more, on a busy phone after this has run. Looked at a few times in the first two seconds and once when the browser is
     next idle, the same again when the job opens (the editor may have waited long for its answer), and whenever Back or Forward lands
     on an entry that kept it. It only ever takes out this one fragment on this one page, and changing the address this way starts no
     event, so it can neither loop nor stand in the way of going somewhere. */
  function quickClean(fragment) {
    var path = location.pathname;
    var clean = function () {
      if (location.hash === fragment && location.pathname === path) window.history.replaceState(window.history.state, "", path + location.search);
    };
    quick.clean = function () {
      clean();
      [50, 150, 400, 1000, 2000].forEach(function (ms) { window.setTimeout(clean, ms); });
      window.setTimeout(function () { if (window.requestIdleCallback) window.requestIdleCallback(clean, { timeout: 5000 }); }, 2000);
    };
    quick.clean();
    window.addEventListener("popstate", clean);
  }
  /* Read once, when the editor starts: the fragment leaves the address, and the kept job leaves the tab. */
  function quickArrival() {
    var kept = null;
    try {
      kept = JSON.parse(sessionStorage.getItem(QUICK_KEY) || "null");
      sessionStorage.removeItem(QUICK_KEY);
    } catch (e) { kept = null; }
    if (location.hash.indexOf("#hl-job=") === 0) {
      var m = /^#hl-job=([a-z0-9-]+)(?:&date=(\\d{4}-\\d{2}-\\d{2})|&item=([a-z]+\\/[a-z0-9-]+))?$/.exec(location.hash);
      var before = quickTake(location.hash);
      quickClean(location.hash);
      return m && !(before && quickAgain()) ? { id: m[1], date: m[2] || "", item: m[3] || "" } : null;
    }
    return kept && kept.path === pagePath ? { id: kept.id, date: "" } : null;
  }
  function quickArrive(wanted) {
    if (dead || session || sh.open) return;
    if (wanted.id === "changes") { openChanges(); return; }
    if (wanted.id === "item") {
      /* One item of a list, with its sheet open; an item this page does not show gives its list. */
      var there = docNode({ key: wanted.item });
      var thing = there && isShowable(there) ? thingAt(there) : null;
      if (!thing) return;
      there.scrollIntoView({ block: "start", behavior: "auto" });
      openThing(itemCtx(thing));
      return;
    }
    if (wanted.id === "publish") { reviewDraft(); return; }
    if (wanted.id === "list") { openSheet(quickCtx(), "quick"); return; }
    /* "closure": the screen for one day, filled in when a date came with it. */
    var job = wanted.id === "closure" ? { id: "closure", go: { screen: "closure" } } : quickJob(wanted.id);
    if (!job) return;
    hintDone();
    if (quickAway(job)) return;
    if (job.go.point) { quickPoint(job); return; }
    var ctx = quickCtx();
    ctx.date = wanted.date;
    openSheet(ctx, "quick");
    sh.lastJob = job.id;
    quickRun(job);
  }
  var quickBaseStart = start;
  start = function () {
    quick.arrive = quickArrival();
    quickBaseStart();
  };
  var quickBaseBegin = begin;
  begin = function (res) {
    quickBaseBegin(res);
    var wanted = quick.arrive;
    quick.arrive = null;
    if (wanted) window.setTimeout(function () { if (quick.clean) quick.clean(); quickArrive(wanted); }, 60);
  };
`;

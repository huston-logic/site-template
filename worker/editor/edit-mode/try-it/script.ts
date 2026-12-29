// Try-it mode's browser layer (docs/superpowers/specs/2026-12-10-edit-mode-build-3-design.md, T5, T6, T9). Spliced into build 1's
// script at ASK_MARKER (contract.ts), after the ask box's code when that is on, so it runs inside build 1's function before
// `start` and reassigns its function declarations (api, upload, previewUrl, exitEdit, askDiscard, buildUi, update and, with the
// ask box, askRender, and the EXTRA hooks the sheet reads). Nothing is saved anywhere: the page's own file is read once from /_try-it/pages/, every
// change lives in memory in this tab, and the only other requests are the demo ask box's own route and the Turnstile script.
// Same rules as script.ts: plain ES2020, no backticks or dollar-brace, every node built with createElement and textContent.
// Build 6 adds the Page, Style and link screens' answers (out/_try-it/site.json and brand.json) and keeps the demo's draft in the tab's
// sessionStorage (key hl-try-draft), so a move to another page of the site keeps it; Reset and Exit clear it.
// Build 12: a page file with its own docs or site (the sample page) stands for a site of its own, so its draft has its own key (hl-try-draft:<path>).
// Do not write the owner routes' address in this file: a test checks the script never names it.

export const TRY_IT_SCRIPT = String.raw`  /* ---------- try-it mode: a demo, nothing saved ---------- */

  var TRY = BOOT.tryIt || { ai: false, turnstileSiteKey: null };
  var DEMO = "This is a demo. On your own site, this is where you publish.";
  var PAGE_RE = /^(?:\/|\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)?)$/;
  var TRY_FLAG = "hl-try";
  var TRY_HINT = "hl-try-hint";
  /* The demo's conversation is its own: a signed-in owner's, in the same tab, is never read or written here. */
  CHAT_KEY = "hl-try-chat";
  CHAT_LATER = "hl-try-later";
  LINE_KEY = "hl-try-box";
  SAVED = "Saved in this demo. Your real site does not change.";
  /* The hint is kept per tab, so Reset brings it back. */
  hintSeen = function () {
    try { return sessionStorage.getItem(TRY_HINT) === "1"; } catch (e) { return false; }
  };
  hintKeep = function () {
    try { sessionStorage.setItem(TRY_HINT, "1"); } catch (e) { /* no storage */ }
  };
  var TRY_PARAM = "try-it";
  var TRY_ASK_URL = "/api/try-it/ask";
  var TRY_ACTION = "try-it-ask";
  var TRY_TS_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  var BREAK = /[\r\n\u2028\u2029]/;
  var T = { own: false, noEdit: false, pending: null, loading: null, docsLoading: null, edits: {}, photos: {}, nextPhoto: 1, lastAsk: null, question: null, status: null, ts: null, lay: {}, pages: {}, order: [], pieces: null, sec: [], nextId: 1, site: null, brand: null, files: [], items: {}, dx: {}, look: null, hist: { undo: [], redo: [] }, stamps: {}, names: {}, cat: {}, pr: { table: {}, amounts: {}, exact: {} }, catLoading: null };
  /* The first words of an address that belong to the site (RESERVED_FIRST_SEGMENTS in src/blocks/schema.ts; a test keeps the two equal). */
  var RESERVED = ["blocks", "api", "_next", "mcp", "owner", "oauth", "booking", "gift-cards", "files", "images", "brand"];
  var TOP_WHY = "This is the top of the page. It holds the page's main heading, so it has to stay.";
  lay.inPlace = true;
  /* Catalog editing shows only on a page that has catalog cards (the example catalog). */
  BOOT.catalog = !!document.querySelector('[data-hl-doc^="item:catalog/"]');
  var TRY_DRAFT = "hl-try-draft";
  var SEND_NOTE = "On your own site, this sends your request to Huston Logic.";
  var SENT_NOTE = "Nothing was sent, because this is a demo. " + SEND_NOTE;
  /* No ask is counted here, so nothing is said about one. */
  freeNote = function () { return ""; };
  var BRAND_PAGE = "settings:brand";
  var BUSINESS_PAGE = "settings:business";
  var VOICE_PAGE = "settings:voice";
  var FACTS_DOC = "facts:business";
  var ADDRESS_LINE = /^\/address\/(0|[1-9][0-9]*)$/;
  var FACT_LABELS = { "/hours": "Opening hours", "/social": "Social links", "/serviceArea": HLWords.AREAS, "/address": "Address" };
  var LOOK_POINTERS = ["/colors/brand", "/colors/accent", "/fonts/display", "/fonts/body", "/fonts/accent"];
  var LOOK_GONE = "That look isn't offered any more. Pick another.";
  /* The photo kinds the demo keeps, as data: URLs; never SVG. */
  var PHOTO_DATA = /^data:image\/(jpeg|png|webp|gif|heic|heif|avif)[;,]/;
  /* The same sentences the Worker gives (META_FIELDS in drafts.ts), so the demo says why a limit is there. */
  var WHY_TITLE = "Search results show about 60 characters of a title, so a longer one gets cut off.";
  var WHY_DESCRIPTION = "Search results show about 160 characters of a description, so a longer one gets cut off. Under 50 doesn't tell searchers enough about the page.";
  SEND_HELP = SEND_NOTE;
  PERSON_LINE = SEND_NOTE;
  /* A move to another of the site's pages keeps the demo's draft and its count: the tab's own storage holds it, never anything sent anywhere. */
  pageHref = function (path) {
    return path + "?" + TRY_PARAM;
  };
  function trySaveDraft() {
    var data = { edits: T.edits, photos: T.photos, nextPhoto: T.nextPhoto, lay: T.lay, pages: T.pages, order: T.order, nextId: T.nextId, files: T.files, items: T.items, dx: T.dx, cat: T.cat, pr: T.pr, look: T.look, hist: T.hist, stamps: T.stamps };
    try {
      sessionStorage.setItem(TRY_DRAFT, JSON.stringify(data));
    } catch (e) {
      /* Too big (photos are read into the page as data): keep the rest, and keep working in memory. */
      var kept = {};
      Object.keys(T.edits).forEach(function (k) {
        var v = T.edits[k].value;
        if (!(v && typeof v === "object" && String(v.src).indexOf("upload:") === 0)) kept[k] = T.edits[k];
      });
      try { sessionStorage.setItem(TRY_DRAFT, JSON.stringify({ edits: kept, photos: {}, nextPhoto: T.nextPhoto, lay: T.lay, pages: T.pages, order: T.order, nextId: T.nextId, files: T.files.filter(function (f) { return f.kind === "pdf"; }), items: T.items, dx: T.dx, cat: T.cat, pr: T.pr, look: T.look, hist: { undo: [], redo: [] }, stamps: T.stamps })); } catch (e2) { /* in memory only */ }
    }
  }
  function tryClearDraft() {
    try { sessionStorage.removeItem(TRY_DRAFT); } catch (e) { /* no storage */ }
  }
  /* The look being tried, read back by the save's rules: its five brand edits only, one earlier look at most. */
  function tryReadLook(l, depth) {
    if (!l || typeof l !== "object" || typeof l.id !== "string" || typeof l.name !== "string" || !l.values || typeof l.values !== "object" || !Array.isArray(l.before)) return null;
    var values = {};
    LOOK_POINTERS.forEach(function (ptr) { if (typeof l.values[ptr] === "string") values[ptr] = l.values[ptr]; });
    var before = l.before.filter(function (e) { return e && typeof e === "object" && e.page === BRAND_PAGE && LOOK_POINTERS.indexOf(e.pointer) >= 0 && typeof e.label === "string"; });
    return { id: l.id, name: l.name, values: values, before: before, prior: depth > 0 ? tryReadLook(l.prior, depth - 1) : null };
  }
  /* The steps behind Undo and Redo, read back: a label, a page and the draft as it was (a string), at most 40 each way. */
  function tryReadHist(h) {
    var out = { undo: [], redo: [] };
    ["undo", "redo"].forEach(function (k) {
      if (!h || !Array.isArray(h[k])) return;
      h[k].forEach(function (x) {
        if (x && typeof x.label === "string" && typeof x.page === "string" && typeof x.snap === "string" && x.snap.length < 600000) out[k].push({ label: x.label.slice(0, 120), page: x.page, at: typeof x.at === "string" ? x.at.slice(0, 20) : "", snap: x.snap });
      });
      out[k] = out[k].slice(-40);
    });
    return out;
  }
  /* A draft's changes, read back by the rules a save keeps; the saved draft and every Undo and Redo step come through here. */
  function tryAdopt(d) {
    /* Read back with the same rules a save keeps: a link is one of the site's paths or an https address, a photo a data:image. */
    if (d.edits && typeof d.edits === "object") {
      Object.keys(d.edits).forEach(function (k) {
        var e = d.edits[k];
        if (!e || typeof e !== "object" || typeof e.pointer !== "string") return;
        if (/^item:posts\//.test(String(e.page)) && e.pointer === "/body" && !(tryBodyOk(e.value) && tryBodyOk(e.before))) return;
        if (/\/href$/.test(e.pointer) && !(typeof e.value === "string" && /^(\/[a-z0-9\/-]*|https:\/\/[^\s]+)$/.test(e.value))) return;
        T.edits[k] = e;
      });
    }
    if (d.items && typeof d.items === "object" && !Array.isArray(d.items)) {
      Object.keys(d.items).forEach(function (k) {
        var it = d.items[k];
        if (!/^[^|]+\|\d+\|\/[A-Za-z][A-Za-z0-9_-]*$/.test(k) || !it || typeof it !== "object" || !Array.isArray(it.removed) || !Array.isArray(it.added)) return;
        /* Read back by the save's rules: whole-number indexes, and an added item's fields are its own words or photos only. */
        var whole = function (n) { return typeof n === "number" && n >= 0 && Math.floor(n) === n; };
        var fieldOk = function (f, id) {
          if (!f || typeof f.pointer !== "string" || f.pointer.indexOf("/@" + id + "/") < 0) return false;
          if (f.kind === "text" || f.kind === "date") return typeof f.value === "string";
          if (f.kind !== "image") return false;
          var src = f.value && typeof f.value === "object" ? f.value.src : null;
          return typeof src === "string" && (/^upload:t\d+$/.test(src) || /^\/[A-Za-z0-9._\/-]+$/.test(src));
        };
        if (!it.removed.every(whole)) return;
        if (!it.added.every(function (a) { return a && whole(a.id) && Array.isArray(a.fields) && a.fields.every(function (f) { return fieldOk(f, a.id); }); })) return;
        var keptItem = { removed: it.removed, added: it.added, nextId: typeof it.nextId === "number" ? it.nextId : 1 };
        var okRef = function (r) { return whole(r) || (typeof r === "string" && /^@[1-9][0-9]*$/.test(r)); };
        if (Array.isArray(it.order) && it.order.every(okRef)) { keptItem.order = it.order; }
        if (typeof it.word === "string") keptItem.word = it.word.slice(0, 60);
        if (it.says && typeof it.says === "object") {
          keptItem.says = {};
          it.removed.forEach(function (i) {
            var on = it.says[i];
            if (on && ["words", "shows", "part"].every(function (f) { return typeof on[f] === "string"; })) keptItem.says[i] = { words: on.words.slice(0, 300), shows: on.shows.slice(0, 300), part: on.part.slice(0, 200) };
          });
        }
        T.items[k] = keptItem;
      });
    }
    /* Collection items added or taken out (build 9, T1), read back by the save's rules: a short key and plain words, never markup. */
    if (d.dx && typeof d.dx === "object" && !Array.isArray(d.dx)) {
      Object.keys(d.dx).forEach(function (k) {
        var v = d.dx[k];
        if (!/^[a-z]+\/[a-z0-9-]{1,60}$/.test(k) || !v || typeof v !== "object") return;
        if (v.out === true) { T.dx[k] = { out: true }; return; }
        if (!v.added || typeof v.added !== "object") return;
        var kept = {};
        Object.keys(v.added).forEach(function (f) {
          var x = v.added[f];
          if ((typeof x === "string" && x.length <= 700) || typeof x === "number") kept[f] = x;
          /* A new post's body and photo. */
          else if (f === "body" && tryBodyOk(x)) kept.body = x;
          else if (f === "image" && tryPhotoOk(x)) kept.image = x;
        });
        T.dx[k] = { added: kept };
      });
    }
    /* Catalog pieces changed in this tab, read back by the save's rules: whole values of the known keys only. */
    if (d.cat && typeof d.cat === "object" && !Array.isArray(d.cat)) {
      Object.keys(d.cat).forEach(function (slug) {
        var c = d.cat[slug];
        if (!/^[a-z0-9-]{1,60}$/.test(slug) || !c || typeof c !== "object") return;
        var kept = {};
        if (typeof c.name === "string" && c.name.length <= 80) kept.name = c.name;
        if (typeof c.description === "string" && c.description.length <= 600) kept.description = c.description;
        if (Array.isArray(c.photos) && c.photos.length <= 6 && c.photos.every(function (p) { return p && typeof p.src === "string" && typeof p.alt === "string" && (/^upload:t\d+$/.test(p.src) || /^\/[A-Za-z0-9._\/-]+$/.test(p.src)); })) kept.photos = c.photos.map(function (p) { return p.focus ? { src: p.src, alt: p.alt, focus: p.focus } : { src: p.src, alt: p.alt }; });
        if (c.filters && typeof c.filters === "object" && !Array.isArray(c.filters)) kept.filters = c.filters;
        if (c.available === false || c.available === null) kept.available = c.available;
        if (c.price === "ask" || (c.price && typeof c.price === "object" && Number.isInteger(c.price.low) && Number.isInteger(c.price.high))) kept.price = c.price === "ask" ? "ask" : { low: c.price.low, high: c.price.high };
        if (c.status === "live" || c.status === "archived" || c.status === "draft") kept.status = c.status;
        if (c.added && typeof c.added === "object" && typeof c.added.name === "string" && Array.isArray(c.added.photos)) kept.added = c.added;
        T.cat[slug] = kept;
      });
    }
    /* Price changes, read back by the check's rules: the known whole keys, and per-piece amounts by slug. */
    if (d.pr && typeof d.pr === "object") {
      ["groups", "rounding", "spread", "perPerson", "note"].forEach(function (k) { if (d.pr.table && d.pr.table[k] !== undefined) T.pr.table[k] = d.pr.table[k]; });
      ["amounts", "exact"].forEach(function (kind) {
        var m = d.pr[kind];
        if (m && typeof m === "object" && !Array.isArray(m)) Object.keys(m).forEach(function (slug) { if (/^[a-z0-9-]{1,60}$/.test(slug) && (m[slug] === null || (m[slug] && typeof m[slug] === "object"))) T.pr[kind][slug] = m[slug]; });
      });
    }
    if (d.lay && typeof d.lay === "object") {
      T.lay = d.lay;
      Object.keys(T.lay).forEach(function (path) { (Array.isArray(T.lay[path]) ? T.lay[path] : []).forEach(function (e) { if (e && e.own !== undefined && !tryOwnOk(e.own)) delete e.own; }); });
    }
    if (d.pages && typeof d.pages === "object") T.pages = d.pages;
    if (Array.isArray(d.order)) T.order = d.order;
    if (typeof d.nextId === "number") T.nextId = d.nextId;
    T.look = tryReadLook(d.look, 1);
    if (d.stamps && typeof d.stamps === "object") Object.keys(d.stamps).forEach(function (k) { if (typeof d.stamps[k] === "number") T.stamps[k] = d.stamps[k]; });
  }
  function tryLoadDraft() {
    var raw = null;
    try { raw = sessionStorage.getItem(TRY_DRAFT); } catch (e) { return; }
    if (!raw) return;
    try {
      var d = JSON.parse(raw);
      if (!d || typeof d !== "object") return;
      if (d.photos && typeof d.photos === "object") {
        Object.keys(d.photos).forEach(function (k) {
          if (typeof d.photos[k] === "string" && PHOTO_DATA.test(d.photos[k])) T.photos[k] = d.photos[k];
        });
      }
      if (typeof d.nextPhoto === "number") T.nextPhoto = d.nextPhoto;
      if (Array.isArray(d.files)) {
        d.files.forEach(function (f) {
          if (!f || typeof f.id !== "string" || !/^t\d+$/.test(f.id) || typeof f.name !== "string" || f.name.length > 200) return;
          if (f.kind === "pdf" || (f.kind === "photo" && T.photos[f.id])) T.files.push({ id: f.id, name: f.name, kind: f.kind });
        });
      }
      tryAdopt(d);
      T.hist = tryReadHist(d.hist);
    } catch (e) { /* an unreadable draft is no draft */ }
  }
  tryLoadDraft();

  /* A page that stands for a site of its own (the sample page) has a draft of its own: the site's draft is put down untouched, and this page's is picked up. It runs before the first state answer, so nothing has been drawn from the site's draft. */
  function tryOwnDraft(path) {
    TRY_DRAFT = TRY_DRAFT + ":" + path;
    Object.assign(T, { own: true, edits: {}, photos: {}, nextPhoto: 1, lay: {}, pages: {}, order: [], nextId: 1, files: [], items: {}, dx: {}, look: null, hist: { undo: [], redo: [] }, stamps: {}, cat: {}, pr: { table: {}, amounts: {}, exact: {} } });
    tryLoadDraft();
  }

  function tryFileName(path) {
    return path === "/" ? "home" : path.slice(1).split("/").join("--");
  }
  /* The page's own file, once; a missing, unreadable or odd file is the same as a page with nothing to edit. */
  function tryPage() {
    if (T.loading) return T.loading;
    if (!PAGE_RE.test(pagePath)) { T.loading = Promise.resolve(null); return T.loading; }
    T.loading = fetch("/_try-it/pages/" + tryFileName(pagePath) + ".json", { credentials: "same-origin", headers: { accept: "application/json" } }).then(function (response) {
      return response.ok ? response.json() : null;
    }).then(function (page) {
      if (!page || typeof page !== "object" || !Array.isArray(page.blocks)) return null;
      if (page.docs || page.site) tryOwnDraft(pagePath);
      return page;
    }).catch(function () { return null; });
    return T.loading;
  }
  /* What the page's own file says about the whole site (docs, site or brand), else the build's file for the site (the request given). */
  function tryOwnOr(name, request) {
    var shared = request.then(function (response) {
      return response.ok ? response.json() : null;
    }).catch(function () { return null; });
    return Promise.all([tryPage(), shared]).then(function (got) {
      return got[0] && got[0][name] ? got[0][name] : got[1];
    });
  }
  /* The documents a page shows (posts, team members, the business details), once: every live one a visitor can already see. */
  function tryDocs() {
    if (T.docsLoading) return T.docsLoading;
    T.docsLoading = tryOwnOr("docs", fetch("/_try-it/docs.json", { credentials: "same-origin", headers: { accept: "application/json" } })).then(function (list) {
      T.docList = Array.isArray(list) ? list : [];
      return T.docList;
    });
    return T.docsLoading;
  }
  function tryDocFor(docs, key) {
    for (var i = 0; i < docs.length; i++) if (docs[i] && docs[i].key === key) return docs[i];
    return null;
  }
  function tryRefuse(problems, limit) {
    var list = Array.isArray(problems) ? problems : [problems];
    return { ok: false, message: list[0], problems: list, limit: limit };
  }
  function tryDemo() {
    return { ok: false, message: DEMO };
  }
  /* Text and photo changes on sections that are still there, each added, moved or removed section, and each new page. */
  function tryCount() {
    var n = 0;
    Object.keys(T.edits).forEach(function (k) {
      var e = T.edits[k];
      var list = T.lay[e.page];
      var m = /^\/blocks\/(@[a-z0-9]+|\d+)\//.exec(String(e.pointer));
      var gone = false;
      if (list && m) list.forEach(function (x) { if (x.key === m[1] && x.removed) gone = true; });
      if (!gone && tryItemGone(e)) gone = true;
      if (!gone) n += 1;
    });
    Object.keys(T.items).forEach(function (k) {
      var parts = k.split("|");
      var removedBlock = false;
      (T.lay[parts[0]] || []).forEach(function (x) { if (x.key === parts[1] && x.removed) removedBlock = true; });
      if (!removedBlock) n += T.items[k].removed.length + T.items[k].added.length + tryMoveCount(T.items[k]);
    });
    n += Object.keys(T.dx).length;
    n += Object.keys(T.cat).length + Object.keys(T.pr.table).length + Object.keys(T.pr.amounts).length + Object.keys(T.pr.exact).length;
    Object.keys(T.lay).forEach(function (path) {
      tryEntries(path).forEach(function (e) {
        if (T.pages[path]) return;
        if (e.isNew) { if (!e.removed) n += 1; }
        else if (e.removed || e.moved) n += 1;
      });
    });
    /* The edits a look covers count as one change. */
    var covered = tryLookCovered(T.look);
    if (covered > 1) n -= covered - 1;
    return n + T.order.length;
  }
  function tryLookCovered(look) {
    if (!look) return 0;
    var n = 0;
    LOOK_POINTERS.forEach(function (ptr) {
      var e = T.edits[tryEditKey(ptr, BRAND_PAGE)];
      if (e && e.value === look.values[ptr]) n += 1;
    });
    return n;
  }
  function tryPlace(e) {
    return { key: e.key, from: e.from, type: e.type, variant: e.variant, title: e.title, position: e.position, maxPerPage: e.maxPerPage, keep: e.keep || null, heads: e.heads || {}, isNew: !!e.isNew, removed: false, copyOf: e.copyOf, own: e.own, hid: e.hid };
  }
  /* The page's sections in this tab's order, from the page file's layout the first time the page is asked about. */
  function tryEnsure(page) {
    if (!page || !Array.isArray(page.layout)) return null;
    if (!T.lay[page.path]) {
      T.lay[page.path] = page.layout.map(function (l) {
        var placed = tryPlace({ key: String(l.index), from: l.index, type: l.type, variant: l.variant, title: l.title, position: l.position, maxPerPage: l.maxPerPage, keep: l.keep, heads: tryHeads(((page.blocks || []).filter(function (b) { return b.index === l.index; })[0] || {}).fields) });
        placed.fileHidden = l.hidden === true;
        return placed;
      });
    }
    return T.lay[page.path];
  }
  /* Why a section may not move: the same rules as src/edit-mode/sections.ts (moveLimits), over the sections that are still there. */
  function tryLimits(live) {
    return live.map(function (e, i) {
      var up = null;
      var down = null;
      if (i === 0 || e.position === "first") {
        up = "The top section stays at the top of the page.";
        down = up;
      } else if (e.position === "last") {
        up = "This section closes the page, so it stays last.";
        down = up;
      } else {
        if (i === 1) up = "Nothing can go above the top section.";
        if (i === live.length - 1) down = "It is already the last section.";
        else if (live[i + 1].position === "last") down = "The closing section stays last.";
      }
      return { up: up, down: down };
    });
  }
  /* Why a section can't be duplicated: the same rules as copyLimit in src/edit-mode/sections.ts. */
  function tryCopyWhy(live, i) {
    var e = live[i];
    if (i === 0 || e.position === "first") return HLLimits.ONE_TOP;
    if (e.position === "last") return HLLimits.ONE_CLOSING;
    return tryRoomWhy(live, e, true);
  }
  /* The page is full, or has the most of this kind; null when there is room. here: a part that is on the page, whose design is never named. */
  function tryRoomWhy(live, e, here) {
    if (live.length >= HLLimits.MAX_SECTIONS) return HLLimits.pageFullLine(HLLimits.MAX_SECTIONS);
    var fits = function (x) { return typeof x.maxPerPage !== "number" || live.filter(function (y) { return y.type === x.type; }).length < x.maxPerPage; };
    return fits(e) ? null : here ? HLLimits.mostHereLine(e.maxPerPage) : HLLimits.mostLine(e.maxPerPage, e.title, HLLimits.nearestTo(e.type, T.sec.filter(function (x) { return x.pickable && fits(x); })));
  }
  /* The largest set of existing sections that keep their order (a longest increasing run); the rest are the moved ones. The same rule as stayingSet in layout.ts. */
  function tryStaying(order) {
    var n = order.length;
    var length = [];
    var previous = [];
    var best = -1;
    for (var i = 0; i < n; i++) {
      length[i] = 1;
      previous[i] = -1;
      for (var j = 0; j < i; j++) {
        if (order[j] < order[i] && length[j] + 1 > length[i]) { length[i] = length[j] + 1; previous[i] = j; }
      }
      if (best === -1 || length[i] > length[best]) best = i;
    }
    var out = {};
    for (var at = best; at !== -1; at = previous[at]) out[order[at]] = true;
    return out;
  }
  /* A section's own heading as this tab has it: the draft's words, else the page file's, else (a section added here) the design's example. */
  function tryHeading(path, e) {
    var words = "";
    ["title", "heading"].forEach(function (name) {
      var edit = T.edits[tryEditKey("/blocks/" + e.key + "/content/" + name, path)];
      var v = edit ? edit.value : e.heads ? e.heads[name] : "";
      if (typeof v === "string" && v.trim() !== "") words = v;
    });
    return cutPart(words);
  }
  function tryHeads(fields) {
    var out = {};
    (fields || []).forEach(function (f) { if ((f.pointer === "/title" || f.pointer === "/heading") && typeof f.value === "string") out[f.pointer.slice(1)] = f.value; });
    return out;
  }
  function tryEntries(path) {
    var list = T.lay[path] || [];
    var live = list.filter(function (e) { return !e.removed; });
    var limits = tryLimits(live);
    var staying = tryStaying(list.filter(function (e) { return !e.isNew && !e.removed; }).map(function (e) { return e.from; }));
    return list.map(function (e) {
      var i = live.indexOf(e);
      var lim = i >= 0 ? limits[i] : { up: null, down: null };
      var keep = i === 0 ? TOP_WHY : e.isNew ? null : e.keep;
      var gone = T.edits[tryEditKey("/blocks/" + e.key + "/hidden", path)];
      var fileHidden = !e.isNew && e.fileHidden === true;
      return { key: e.key, type: e.type, variant: e.variant, title: e.title, heading: tryHeading(path, e), isNew: e.isNew, removed: e.removed, moved: !e.isNew && !e.removed && !staying[e.from], hidden: e.isNew ? e.hid === true : gone ? gone.value === true : fileHidden, fileHidden: fileHidden, keep: keep, up: lim.up, down: lim.down, dup: i >= 0 ? tryCopyWhy(live, i) : null, copyOf: e.copyOf };
    });
  }
  function tryLayoutOf(path) {
    return T.lay[path] ? { page: path, isNew: !!T.pages[path], entries: tryEntries(path) } : null;
  }
  function tryNewPages() {
    return T.order.map(function (path) { return { path: path, name: T.pages[path].name }; });
  }
  /* Today (YYYY-MM-DD) in the site's business time zone, the date of a new item. */
  function tryToday() {
    try {
      var parts = new Intl.DateTimeFormat("en-US", { timeZone: BOOT.timeZone || "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
      var get = function (type) { for (var i = 0; i < parts.length; i++) if (parts[i].type === type) return parts[i].value; return ""; };
      return get("year") + "-" + get("month") + "-" + get("day");
    } catch (e) { return new Date().toISOString().slice(0, 10); }
  }
  /* The items one publish would change, as the Worker counts them: those added or taken out and those whose words changed. */
  function tryTouched() {
    var seen = {};
    Object.keys(T.dx).forEach(function (k) { seen[k] = true; });
    Object.keys(T.edits).forEach(function (k) {
      var m = /^item:([a-z]+\/[a-z0-9-]+)$/.exec(String(T.edits[k].page));
      if (m) seen[m[1]] = true;
    });
    return seen;
  }
  function tryTakenSlugs(docs, kind) {
    var taken = new Set();
    var add = function (key) { if (key.indexOf(kind + "/") === 0) taken.add(key.split("/")[1]); };
    document.querySelectorAll('[data-hl-doc^="item:' + kind + '/"]').forEach(function (n) { add(String(n.getAttribute("data-hl-doc")).slice(5)); });
    docs.forEach(function (d) { if (d) add(String(d.key).slice(5)); });
    Object.keys(T.dx).forEach(add);
    return taken;
  }
  /* A live item as this tab has it, in its file's shape, from the lines the demo knows of it. */
  function tryDocWhole(doc) {
    var out = {};
    var now = function (ptr, value) { var e = T.edits[tryEditKey(ptr, doc.key)]; return e ? e.value : value; };
    doc.fields.concat(doc.body ? [Object.assign({ pointer: "/body" }, doc.body)] : [], doc.link ? [doc.link] : []).forEach(function (f) { if (/^\/[a-zA-Z]+$/.test(String(f.pointer))) out[f.pointer.slice(1)] = now(f.pointer, f.value); });
    if (typeof doc.order === "number") out.order = doc.order;
    if (/^item:(videos|episodes|posts)\//.test(doc.key)) out.date = tryToday();
    /* An event whose day was changed ends when it does now, as the page shows it, unless its end was changed too. */
    var began = doc.fields.filter(function (f) { return f.pointer === "/start"; })[0];
    if (began && out.end && !T.edits[tryEditKey("/end", doc.key)]) out.end = HLWhen.movedEnd(String(began.value), String(out.start), String(out.end)) || out.end;
    return out;
  }
  /* Whether a page or a post of the site, or a post added in this tab, already has this title or summary: no two may share one. */
  function tryUsed(site, docs) {
    var plain = function (text) { return HLMarks.plainText(String(text || "")).replace(/\s+/g, " ").trim().toLowerCase(); };
    var used = { title: new Set(), description: new Set() };
    var add = function (one) { ["title", "description"].forEach(function (k) { if (one[k]) used[k].add(plain(one[k])); }); };
    site.forEach(function (p) { add({ title: p.title, description: p.description }); add(["title", "description"].reduce(function (o, k) { var e = T.edits[tryEditKey("/" + k, p.path)]; if (e) o[k] = e.value; return o; }, {})); });
    docs.forEach(function (d) { if (d && String(d.key).indexOf("item:posts/") === 0) add(tryDocWhole(d)); });
    Object.keys(T.dx).forEach(function (k) { if (k.indexOf("posts/") === 0 && T.dx[k].added) add(T.dx[k].added); });
    return function (text, field) { return used[field].has(plain(text)); };
  }
  /* Add, take out and take back a collection item in this tab only (build 9, T1): the same short forms and words the Worker uses (window.HLItems). */
  function tryDocAction(body) {
    var H = window.HLItems;
    if (!H) return Promise.resolve(tryRefuse("That can't be changed in the demo."));
    return Promise.all([tryPage(), tryDocs(), trySite()]).then(function (got) {
      var page = got[0];
      var docs = got[1];
      var cols = (page && page.collections ? page.collections.map(function (c) { return tryCollection(page, c); }) : []).concat(tryAddedCollections(pagePath));
      var may = { reviews: tryReviews(page) };
      var answer = function (key, word) { return { ok: true, count: tryCount(), item: key, word: word }; };
      var cap = function (word, next) { return HLLimits.itemsFullLine(10, next + " " + word); };
      var touched = tryTouched();
      if (body.action === "add-doc") {
        var kind = String(body.kind || "");
        var col = null;
        cols.forEach(function (c) { if (c.kind === kind) col = c; });
        if (!col) return tryRefuse("That can't be added on this page.");
        if (!col.canAdd) return tryRefuse(col.why || "That can't be added here.");
        if (kind === "testimonials" && body.consent !== true) return tryRefuse(H.consentWhy);
        var takenSet = tryTakenSlugs(docs, kind);
        if (Object.keys(touched).length >= 10) return tryRefuse(cap(col.word, "add the next"));
        /* The place after the highest one, as the Worker works it out. */
        var top = 0;
        docs.forEach(function (d) { if (d && String(d.key).indexOf("item:" + kind + "/") === 0 && typeof d.order === "number" && d.order > top) top = d.order; });
        Object.keys(T.dx).forEach(function (k) { if (k.indexOf(kind + "/") === 0 && T.dx[k].added && typeof T.dx[k].added.order === "number" && T.dx[k].added.order > top) top = T.dx[k].added.order; });
        var made = H.newItemFor(kind, body.values, tryToday(), Math.min(top + 1, 999), takenSet, may);
        if (!made.ok) return tryRefuse(made.problems);
        T.dx[kind + "/" + made.slug] = { added: made.item };
        return answer(kind + "/" + made.slug, col.word);
      }
      if (body.action === "duplicate-doc") {
        var from = String(body.item || "");
        var type = from.split("/")[0];
        if (type === "testimonials") return tryRefuse(HLLimits.NO_REVIEW_COPY);
        var doc = tryDocFor(docs, "item:" + from);
        var held = T.dx[from];
        if (!H.words[type] || (held ? !held.added : !doc)) return tryRefuse("That " + (H.words[type] || "item") + " isn't on the site.");
        if (Object.keys(touched).length >= 10) return tryRefuse(cap(H.words[type], "duplicate this"));
        var copy = H.copyItem(type, held ? held.added : tryDocWhole(doc), tryToday(), tryTakenSlugs(docs, type), tryUsed(got[2], docs));
        T.dx[type + "/" + copy.slug] = { added: copy.item };
        return answer(type + "/" + copy.slug, H.words[type]);
      }
      if (body.action === "change-doc") return tryChangeDoc(String(body.key || ""), body, may, answer);
      var key = String(body.item || "");
      var kindOf = key.split("/")[0];
      var word = H.words[kindOf];
      if (!/^[a-z]+\/[a-z0-9-]+$/.test(key) || !word) return tryRefuse("Say which item.");
      var here = T.dx[key];
      if (body.action === "remove-doc") {
        if (here && here.added) delete T.dx[key];
        else if (here) return tryRefuse("That " + word + " is already taken out.");
        else if (!document.querySelector('[data-hl-doc="item:' + key + '"]')) return tryRefuse("That " + word + " isn't on this page.");
        else if (!touched[key] && Object.keys(touched).length >= 10) return tryRefuse(cap(word, "take out this"));
        else T.dx[key] = { out: true };
        return answer(key, word);
      }
      if (!here || here.added) return tryRefuse("That " + word + " isn't taken out.");
      delete T.dx[key];
      return answer(key, word);
    });
  }
  /* The sections the visitor added in this tab that list a collection (the events list), so New offers Add an event there too. */
  function tryAddedCollections(path) {
    var H = window.HLItems;
    var out = [];
    (T.lay[path] || []).forEach(function (e) {
      if (e.removed || !e.isNew || !H) return;
      var kind = "";
      T.sec.forEach(function (x) { if (x.type === e.type && x.collection) kind = x.collection; });
      var form = kind ? H.forms[kind] : null;
      if (!form) return;
      var gone = [];
      Object.keys(T.dx).forEach(function (k) { if (T.dx[k].out && k.indexOf(kind + "/") === 0) gone.push(k); });
      out.push({ block: e.key, kind: kind, word: H.words[kind], canAdd: true, out: gone, fields: form.fields });
    });
    return out;
  }
  /* A section's design: one of the designs the build lists for its block (sections.json), kept as this tab's change to its /variant. */
  function trySaveVariant(page, body) {
    var added = tryAddedEntry(String(body.pointer).split("/")[2]);
    if (added) return trySections().then(function () {
      if (!T.sec.some(function (x) { return x.type === added.type && x.variant === body.value; })) return tryRefuse("That isn't one of this section's designs.");
      var full = tryDesignWhy(tryPageNowOf(page), added.key, body.value);
      if (full) return tryRefuse(full, "design");
      added.variant = body.value;
      return { ok: true, count: tryCount(), design: partWords(tryHeading(pagePath, added)) };
    });
    var m = /^\/blocks\/(\d+)\/variant$/.exec(String(body.pointer));
    var entry = null;
    ((page && page.layout) || []).forEach(function (e) { if (m && String(e.index) === m[1]) entry = e; });
    if (!entry || T.pages[pagePath]) return Promise.resolve(tryRefuse("That can't be changed on this page."));
    return trySections().then(function () {
      var ok = false;
      T.sec.forEach(function (x) { if (x.type === entry.type && x.variant === body.value) ok = true; });
      if (!ok) return tryRefuse("That isn't one of this section's designs.");
      var full = tryDesignWhy(page, Number(m[1]), body.value);
      if (full) return tryRefuse(full, "design");
      tryKeep(body.pointer, { value: entry.variant, row: "Design" }, body.value);
      return { ok: true, count: tryCount() };
    });
  }
  function trySections() {
    if (T.pieces) return T.pieces;
    T.pieces = fetch("/_try-it/sections.json", { credentials: "same-origin", headers: { accept: "application/json" } }).then(function (response) {
      return response.ok ? response.json() : null;
    }).then(function (file) {
      var got = file && Array.isArray(file.sections) ? { sections: file.sections } : { sections: [] };
      T.sec = got.sections;
      return got;
    }).catch(function () { return { sections: [] }; });
    return T.pieces;
  }
  function tryLayoutAnswer(path, extra) {
    var live = (T.lay[path] || []).filter(function (e) { return !e.removed; });
    var out = { ok: true, count: tryCount(), layout: tryLayoutOf(path) };
    Object.keys(extra || {}).forEach(function (k) { out[k] = extra[k]; });
    out.total = live.length;
    return out;
  }
  /* add, move, remove and restore on a section list, with the placement rules the build would apply, in plain words. */
  function tryLayout(body) {
    if (body && (body.action === "add-doc" || body.action === "duplicate-doc" || body.action === "change-doc" || body.action === "remove-doc" || body.action === "restore-doc")) return tryDocAction(body);
    var path = body && body.page;
    if (typeof path !== "string") return Promise.resolve(tryRefuse("That isn't this page."));
    /* From another page only what Your changes takes back: that page's own file is read, and the same rules run as if it were open. */
    if (path !== pagePath && !(PAGE_RE.test(path) && /^(?:remove|restore|move|remove-item|restore-item|reset-order)$/.test(String(body.action)))) return Promise.resolve(tryRefuse("That isn't this page."));
    return tryPageFile(path).then(function (page) { return tryOnPage(path, function () {
      if (/^(add-item|duplicate-item|remove-item|restore-item|move-item|reset-order|remove-batch)$/.test(String(body.action))) return typeof body.block === "string" ? tryAddedList(page, body) : tryListBent(tryPageNowOf(page), body);
      var list = T.pages[path] ? T.lay[path] : tryEnsure(page);
      if (!list) return tryRefuse("Sections can't be changed on this page.");
      var at = -1;
      list.forEach(function (e, i) { if (e.key === body.block) at = i; });
      var live = list.filter(function (e) { return !e.removed; });
      if (body.action === "add") return tryAdd(path, list, live, body);
      if (at < 0) return tryRefuse("That section isn't on this page.");
      var e = list[at];
      if (body.action === "restore") {
        if (!e.removed) return tryRefuse("That section isn't removed.");
        e.removed = false;
        return tryLayoutAnswer(path);
      }
      if (e.removed) return tryRefuse("That section is removed. Take it back first.");
      var entry = tryEntries(path)[at];
      if (body.action === "duplicate") return trySections().then(function () {
        var no = tryCopyWhy(live, live.indexOf(e));
        if (no) return tryRefuse(no, "most");
        var id = "t" + String(T.nextId).padStart(5, "0");
        T.nextId += 1;
        var own = tryWholeOf(page, e);
        list.splice(at + 1, 0, tryPlace({ key: "@" + id, type: e.type, variant: entry.variant, title: e.title, position: e.position, maxPerPage: e.maxPerPage, heads: tryHeads(own.fields), isNew: true, copyOf: e.key, own: own, hid: entry.hidden || undefined }));
        return tryLayoutAnswer(path, { id: "@" + id, position: live.indexOf(e) + 2 });
      });
      if (body.action === "remove") {
        if (entry.keep) return tryRefuse(entry.keep);
        /* One that was never on the site leaves nothing behind, as the Worker has it: Undo brings it back. */
        if (e.isNew) {
          list.splice(at, 1);
          Object.keys(T.edits).forEach(function (k) { if (k.indexOf(path + "|/blocks/" + e.key + "/") === 0) delete T.edits[k]; });
          Object.keys(T.items).forEach(function (k) { if (k.indexOf(path + "|" + e.key + "|") === 0) delete T.items[k]; });
        } else e.removed = true;
        return tryLayoutAnswer(path, { was: entry.heading });
      }
      if (body.action === "move" && typeof body.to === "number") {
        if (body.to < 1 || body.to > live.length || Math.floor(body.to) !== body.to) return tryRefuse("There is no such place on this page.");
        var was = live.indexOf(e) + 1;
        if (body.to !== was && (e.position === "last" || e.position === "first" || was === 1)) return tryRefuse(entry.up);
        var to = Math.max(body.to, 2);
        var edge = to === body.to ? "" : "top";
        if (live[live.length - 1].position === "last" && to === live.length && was !== to) { to -= 1; edge = "closing"; }
        if (was === 1) to = 1;
        var rest = list.filter(function (x) { return x !== e; });
        var keptRest = rest.filter(function (x) { return !x.removed; });
        var before = keptRest[to - 1];
        rest.splice(before ? rest.indexOf(before) : rest.length, 0, e);
        list.length = 0;
        rest.forEach(function (x) { list.push(x); });
        return tryLayoutAnswer(path, { position: to, said: edge && was !== 1 ? HLLimits.clampLine(edge, to === was ? null : to) : undefined });
      }
      if (body.action === "move") {
        var dir = body.direction === "up" ? "up" : body.direction === "down" ? "down" : "";
        if (!dir) return tryRefuse("Move a section up or down.");
        if (entry[dir]) return tryRefuse(entry[dir]);
        var k = live.indexOf(e);
        var other = live[dir === "up" ? k - 1 : k + 1];
        list.splice(at, 1);
        var j = list.indexOf(other);
        list.splice(dir === "up" ? j : j + 1, 0, e);
        var now = list.filter(function (x) { return !x.removed; }).indexOf(e) + 1;
        return tryLayoutAnswer(path, { position: now });
      }
      return tryRefuse("That can't be done here.");
    }); });
  }
  function tryOnPage(path, run) {
    var here = pagePath;
    pagePath = path;
    try { return run(); } finally { pagePath = here; }
  }
  function tryAdd(path, list, live, body) {
    var said = body.after === null || body.after === undefined ? HLLimits.PUT_UNDER_TOP : undefined;
    var at = -1;
    list.forEach(function (e, i) { if (e.key === (said ? (live[0] || {}).key : body.after)) at = i; });
    if (at < 0 || list[at].removed) return tryRefuse("That section isn't on this page.");
    return trySections().then(function (file) {
      var piece = null;
      file.sections.forEach(function (x) { if (x.type === body.type && x.variant === body.variant && x.pickable) piece = x; });
      if (!piece) return tryRefuse("That section can't be added here.");
      var no = tryRoomWhy(live, piece);
      if (no) return tryRefuse(no, "most");
      if (piece.position === "last") {
        if (live[live.length - 1] !== list[at]) said = HLLimits.PUT_LAST;
        at = list.length - 1;
      } else if (list[at].position === "last" && live.length > 1) {
        said = HLLimits.PUT_ABOVE_CLOSING;
        at = list.indexOf(live[live.length - 2]);
      }
      var id = "t" + String(T.nextId).padStart(5, "0");
      T.nextId += 1;
      list.splice(at + 1, 0, tryPlace({ key: "@" + id, type: piece.type, variant: piece.variant, title: piece.title, position: piece.position, maxPerPage: piece.maxPerPage, heads: tryHeads(piece.fields), isNew: true }));
      return tryLayoutAnswer(path, { id: "@" + id, said: said });
    });
  }
  /* A new page is drawn in this tab with its top section; nothing is made anywhere. */
  function tryNewPage(body) {
    var b = body || {};
    var slug = slugOf(typeof b.name === "string" ? b.name : "");
    if (typeof b.name === "string" && b.name.trim().length > 60) return Promise.resolve(tryRefuse("Give the page a name of up to 60 characters."));
    if (typeof b.name === "string" && b.menu === true && b.name.trim().length > 24) return Promise.resolve(tryRefuse("A name shown in the menu can be at most 24 characters. Use a shorter name, or leave the page out of the menu."));
    if (!slug) return Promise.resolve(tryRefuse("Type a name for the page using letters or numbers."));
    if (slug.length + 1 > 40) return Promise.resolve(tryRefuse("That name is too long for a page address. Use a shorter name."));
    var path = "/" + slug;
    if (RESERVED.indexOf(slug) >= 0) return Promise.resolve(tryRefuse('"' + slug + '" is used by the site already. Pick another name.'));
    if (typeof b.title !== "string" || b.title.trim() === "" || b.title.length > 60) return Promise.resolve(tryRefuse("The title on Google needs 1 to 60 characters."));
    if (typeof b.description !== "string" || b.description.trim().length < 50 || b.description.trim().length > 160) return Promise.resolve(tryRefuse("The line under the title needs 50 to 160 characters."));
    if (T.order.length >= 5) return Promise.resolve(tryRefuse("A change can hold at most 5 new pages."));
    var taken = T.pages[path] ? Promise.resolve(true) : tryTaken(path);
    return Promise.all([taken, trySections()]).then(function (got) {
      if (got[0]) return tryRefuse("You already have a page with that address. Pick another name.");
      var hero = null;
      got[1].sections.forEach(function (x) { if (x.position === "first" && !hero) hero = x; });
      if (!hero) return tryRefuse("New pages can't be made here.");
      var id = "t" + String(T.nextId).padStart(5, "0");
      T.nextId += 1;
      T.pages[path] = { path: path, name: b.name.trim(), title: b.title.trim(), description: b.description.trim(), menu: b.menu === true };
      T.order.push(path);
      T.lay[path] = [tryPlace({ key: "@" + id, type: hero.type, variant: hero.variant, title: hero.title, position: hero.position, maxPerPage: hero.maxPerPage, heads: { title: b.name.trim() }, isNew: true })];
      return { ok: true, count: tryCount(), path: path };
    });
  }
  /* A page file exists for every live page, so a candidate address that has one is taken; a page that stands for a site of its own has that site's list. */
  function tryTaken(path) {
    return tryPage().then(function (page) {
      if (page && page.site) return page.site.pages.some(function (p) { return p.path === path; });
      return tryTakenFile(path);
    });
  }
  function tryTakenFile(path) {
    return fetch("/_try-it/pages/" + tryFileName(path) + ".json", { credentials: "same-origin", headers: { accept: "application/json" } }).then(function (response) {
      return response.ok;
    }).catch(function () { return false; });
  }
  function tryDropPage(body) {
    var path = body && body.path;
    if (typeof path !== "string" || !T.pages[path]) return tryRefuse("That page isn't a new page.");
    delete T.pages[path];
    delete T.lay[path];
    T.order = T.order.filter(function (p) { return p !== path; });
    return { ok: true, count: tryCount() };
  }
  /* The site's pages (names and search text) and the brand, once each, from the build's own files. */
  function trySite() {
    if (T.site) return T.site;
    T.site = tryOwnOr("site", fetch("/_try-it/site.json", { credentials: "same-origin", headers: { accept: "application/json" } })).then(function (file) {
      T.shows = file && file.shows && typeof file.shows === "object" ? file.shows : {};
      var list = Array.isArray(file) ? file : file && Array.isArray(file.pages) ? file.pages : [];
      return list.filter(function (p) { return p && typeof p.path === "string"; }).map(function (p) {
        var menu = p.menuLabel || (p.menu && typeof p.menu === "object" ? p.menu.label : typeof p.menu === "string" ? p.menu : "") || "";
        return { path: p.path, name: String(p.name || menu || p.title || p.path), title: String(p.title || ""), description: String(p.description || ""), menuLabel: String(menu) };
      });
    }).then(function (pages) {
      T.names = {};
      pages.forEach(function (p) { T.names[p.path] = p.name; });
      /* The sample page is a site of its own, but its buttons go to this site's pages: their names, for "Where it goes". */
      if (T.own) fetch("/_try-it/site.json", { credentials: "same-origin", headers: { accept: "application/json" } }).then(function (r) { return r.ok ? r.json() : null; }).then(function (file) {
        if (file && Array.isArray(file.pages)) PLACES = file.pages.filter(function (p) { return p && typeof p.path === "string" && p.path !== "/" && typeof p.name === "string"; });
      }).catch(function () { /* the address stands in for the name */ });
      return pages;
    }).catch(function () { return []; });
    return T.site;
  }
  function tryBrandFile() {
    if (T.brand) return T.brand;
    T.brand = tryOwnOr("brand", fetch("/_try-it/brand.json", { credentials: "same-origin", headers: { accept: "application/json" } })).then(function (file) {
      return file && typeof file === "object" ? file : null;
    }).catch(function () { return null; });
    return T.brand;
  }
  /* The page's colors with the draft's chosen ones on: each judged color's own palette, in order, over the published palette. A pointer can be left out (the one being changed). */
  function tryDraftPalette(file, skip) {
    var palette = Object.assign({}, file.palette && typeof file.palette === "object" ? file.palette : {});
    ["brand", "accent"].forEach(function (role) {
      var e = T.edits[tryEditKey("/colors/" + role, BRAND_PAGE)];
      if (!e || ("/colors/" + role) === skip || typeof e.value !== "string") return;
      var j = window.HLJudge ? window.HLJudge.judge(palette, role, e.value) : null;
      if (j && j.palette) palette = Object.assign({}, j.palette);
    });
    return palette;
  }
  /* A color judged against a palette, in the contract's shape (value, ok, palette or reason and nearest). */
  function tryJudge(palette, role, hex) {
    return window.HLJudge ? window.HLJudge.judge(palette, role, hex.toLowerCase()) : { value: hex.toLowerCase(), ok: true };
  }
  function tryJudgedList(file, kind, role, palette) {
    var list = file[kind] && Array.isArray(file[kind][role]) ? file[kind][role] : [];
    return list.map(function (s) {
      var hex = typeof s === "string" ? s : String(s.value || s.hex || "");
      return tryJudge(palette, role, hex);
    }).filter(function (s) { return /^#[0-9a-f]{6}$/.test(s.value); });
  }
  /* The brand as the draft leaves it, in the contract's shape (the owner's brandState): colors, palette, fonts and logo after the draft, every swatch judged against the draft's palette. */
  function tryBrandState(file) {
    if (!file) return null;
    var colors = Object.assign({}, file.colors || {});
    var fonts = Object.assign({}, file.fonts || {});
    var logo = file.logo || null;
    Object.keys(T.edits).forEach(function (k) {
      var e = T.edits[k];
      if (e.page !== BRAND_PAGE) return;
      var c = /^\/colors\/(brand|accent)$/.exec(e.pointer);
      if (c) colors[c[1]] = e.value;
      var f = /^\/fonts\/(display|body|accent)$/.exec(e.pointer);
      if (f) fonts[f[1]] = e.value;
      if (e.pointer === "/logo") logo = e.value;
    });
    var palette = tryDraftPalette(file, "");
    var now = null;
    var offers = [];
    if (!file.fixed) {
      var names = {};
      ["display", "body", "accent"].forEach(function (role) {
        names[role] = fonts[role];
        (file.fontOptions && Array.isArray(file.fontOptions[role]) ? file.fontOptions[role] : []).forEach(function (o) { if (o.id === fonts[role]) names[role] = o.name; });
      });
      now = { id: "now", name: "Your look now", colors: { brand: colors.brand, accent: colors.accent }, fonts: { display: fonts.display, body: fonts.body, accent: fonts.accent }, fontNames: names, palette: palette };
      offers = (Array.isArray(file.looks) ? file.looks : []).filter(function (l) {
        return !(l.colors.brand === now.colors.brand && l.colors.accent === now.colors.accent && l.fonts.display === now.fonts.display && l.fonts.body === now.fonts.body && l.fonts.accent === now.fonts.accent);
      }).slice(0, 4);
    }
    return {
      looks: now ? { now: now, offers: offers } : null,
      look: T.look ? { id: T.look.id, name: T.look.name } : null,
      fixed: !!file.fixed,
      colors: colors,
      palette: palette,
      fonts: fonts,
      fontOptions: file.fontOptions || {},
      fontVars: file.fontVars || {},
      logo: logo,
      logoRules: file.logoRules || null,
      approved: { brand: tryJudgedList(file, "approved", "brand", palette), accent: tryJudgedList(file, "approved", "accent", palette) },
      swatches: { brand: tryJudgedList(file, "swatches", "brand", palette), accent: tryJudgedList(file, "swatches", "accent", palette) }
    };
  }
  function tryMetaValue(path, pointer, original) {
    var e = T.edits[tryEditKey(pointer, path)];
    return e ? e.value : original;
  }
  function tryMetaState(site) {
    var entry = null;
    site.forEach(function (p) { if (p.path === pagePath) entry = p; });
    if (!entry || T.pages[pagePath]) return null;
    var fields = [];
    /* The Worker's order: the search title, its description, then the menu name (MENU_LABEL_MAX, 24). */
    fields.push({ pointer: "/title", label: "Title on Google", help: "The blue line people tap.", value: tryMetaValue(pagePath, "/title", entry.title), min: 1, max: 60, why: WHY_TITLE });
    fields.push({ pointer: "/description", label: "The line under the title", help: "One or two sentences that say what the page is about.", value: tryMetaValue(pagePath, "/description", entry.description), min: 50, max: 160, why: WHY_DESCRIPTION });
    if (entry.menuLabel) fields.push({ pointer: "/menu/label", label: "Name in the menu", value: tryMetaValue(pagePath, "/menu/label", entry.menuLabel), min: 1, max: 24 });
    return { fields: fields };
  }
  function tryMenuState(site) {
    return BOOT.fixedMenu ? [] : site.filter(function (p) { return p.menuLabel !== ""; }).map(function (p) { return { path: p.path, label: p.menuLabel }; });
  }
  function tryPagesState(site) {
    return site.map(function (p) {
      var edit = T.edits[tryEditKey("/menu/label", p.path)];
      var edited = edit ? edit.value : p.name;
      T.names[p.path] = edited;
      return { path: p.path, name: edited };
    });
  }
  function tryCredits() {
    var s = T.status;
    if (!s) return null;
    return { left: s.visitorLeft, monthly: s.visitorAsks, dailyLeft: s.siteLeft ? s.visitorLeft : 0, daily: s.visitorAsks, renews: "tomorrow" };
  }
  function tryUsedUp() {
    return !!T.status && (!T.status.siteLeft || T.status.visitorLeft === 0);
  }
  /* ---------- a section added in this tab, held whole ---------- */

  function tryPieceOf(e) {
    var piece = null;
    T.sec.forEach(function (x) { if (x.type === e.type && x.variant === e.variant) piece = x; });
    return piece;
  }
  function tryAddedEntry(key) {
    var found = null;
    (T.lay[pagePath] || []).forEach(function (e) { if (e.isNew && !e.removed && e.key === key) found = e; });
    return found;
  }
  /* The page with the lists and words of the sections added to it, in the page file's own shape; an added section's are named by its key. */
  function tryPageNowOf(page) {
    if (page && page.whole) return page;
    var lists = page && Array.isArray(page.lists) ? page.lists.slice() : [];
    (T.lay[pagePath] || []).forEach(function (e) {
      if (!e.isNew || e.removed) return;
      var piece = tryPieceOf(e);
      ((piece && piece.lists) || []).forEach(function (l) {
        var held = e.own && e.own.lists[l.pointer];
        var list = Object.assign({}, l, { block: e.key }, held ? { live: held.live, hidden: held.hidden } : {});
        /* Its own button is gone from it for good, so its row has that place. */
        if (l.own && e.own && !e.own.fields.some(function (f) { return f.pointer === l.own + "/label"; })) { delete list.own; list.max = l.max + 1; }
        lists.push(list);
      });
    });
    return Object.assign({ path: pagePath }, page, { blocks: tryBlocks(pagePath, page), lists: lists, whole: true });
  }
  /* A section's words so far go into it, before its list or its button changes: from then on its content is its own. Answers how to put it back. */
  function tryFold(e) {
    var was = JSON.stringify([e.own || null, T.edits]);
    var head = "/blocks/" + e.key + "/content";
    var fields = [];
    tryBlocks(pagePath, null).forEach(function (b) { if (b.index === e.key) fields = b.fields.map(function (f) { return Object.assign({}, f); }); });
    var lists = {};
    var piece = tryPieceOf(e);
    ((piece && piece.lists) || []).forEach(function (l) {
      var held = e.own && e.own.lists[l.pointer];
      lists[l.pointer] = held ? { live: held.live, hidden: held.hidden.slice() } : { live: l.live, hidden: [] };
    });
    var said = function (ptr) { var x = T.edits[tryEditKey(head + ptr)]; return x ? x.value : undefined; };
    fields.forEach(function (f) {
      if (said(f.pointer) !== undefined) f.value = said(f.pointer);
      if (!/\/label$/.test(f.pointer)) return;
      ["href", "style"].forEach(function (name) { var v = said(f.pointer.replace(/label$/, name)); if (v !== undefined) f[name] = v; });
    });
    Object.keys(T.edits).forEach(function (k) { if (k.indexOf(tryEditKey(head + "/")) === 0) delete T.edits[k]; });
    e.own = { fields: fields, lists: lists };
    e.heads = tryHeads(fields);
    return function (res) {
      var old = JSON.parse(was);
      if (old[0]) e.own = old[0]; else delete e.own;
      T.edits = old[1];
      return res;
    };
  }
  /* A section as this tab has it, held whole for its copy: its words, photos and links, and its lists' items by their places. */
  function tryWholeOf(page, e) {
    if (e.isNew) {
      var back = tryFold(e);
      var mine = JSON.parse(JSON.stringify(e.own));
      back();
      return mine;
    }
    var index = Number(e.key);
    var head = "/blocks/" + index + "/content";
    var all = [];
    (page.blocks || []).forEach(function (b) { if (b.index === index) all = b.fields; });
    var lists = (page.lists || []).filter(function (l) { return l.block === index; });
    var said = function (ptr) { var x = T.edits[tryEditKey(head + ptr)]; return x ? x.value : undefined; };
    var asNow = function (f) {
      var copy = Object.assign({}, f);
      if (said(f.pointer) !== undefined) copy.value = said(f.pointer);
      if (/\/label$/.test(f.pointer)) ["href", "style"].forEach(function (name) { var v = said(f.pointer.replace(/label$/, name)); if (v !== undefined) copy[name] = v; });
      return copy;
    };
    var fields = all.filter(function (f) {
      var out = said(f.pointer.replace(/\/label$/, "")) === null && /\/label$/.test(f.pointer);
      return !out && !lists.some(function (l) { return f.pointer.indexOf(l.pointer + "/") === 0; });
    }).map(asNow);
    var held = {};
    lists.forEach(function (l) {
      var d = tryItemDraft(l);
      var refs = tryShownRefs(l, d);
      var hidden = [];
      refs.forEach(function (ref, at) {
        if (tryItemHidden(l, ref)) hidden.push(at);
        var from = l.pointer + "/" + ref;
        tryItemFields(page, l, ref).map(asNow).forEach(function (f) {
          f.pointer = l.pointer + "/" + at + f.pointer.slice(from.length);
          if (f.row) f.row = f.row.replace(/ \d+(?=,|$)/, " " + (at + 1));
          fields.push(f);
        });
      });
      held[l.pointer] = { live: refs.length, hidden: hidden };
    });
    return JSON.parse(JSON.stringify({ fields: fields, lists: held }));
  }
  /* A list of an added section, changed by the same rules as any list and then held whole: every item is named by its place. */
  function tryAddedList(page, body) {
    var e = tryAddedEntry(body.block);
    if (!e) return tryRefuse(HLLimits.CANT.list);
    var back = tryFold(e);
    var whole = tryPageNowOf(page);
    var list = whole.lists.filter(function (l) { return l.block === e.key && l.pointer === body.list; })[0];
    if (!list) return back(tryRefuse(HLLimits.CANT.list));
    var key = tryItemKey(list);
    delete T.items[key];
    var res = tryListBent(whole, body);
    var d = tryItemDraft(list);
    var refs = tryShownRefs(list, d);
    if (!res.ok) { delete T.items[key]; return back(res); }
    var inside = function (p, ref) { return p === list.pointer + "/" + ref || p.indexOf(list.pointer + "/" + ref + "/") === 0; };
    var fields = e.own.fields.filter(function (f) { return f.pointer.indexOf(list.pointer + "/") !== 0; });
    refs.forEach(function (ref, at) {
      var mine = e.own.fields;
      var href;
      if (typeof ref === "string") d.added.forEach(function (a) { if ("@" + a.id === ref) { mine = a.fields; href = a.href; } });
      mine.forEach(function (f) {
        if (!inside(f.pointer, ref)) return;
        var copy = Object.assign({}, f, { pointer: list.pointer + "/" + at + f.pointer.slice((list.pointer + "/" + ref).length) });
        if (f.row) copy.row = f.row.replace(/ \d+(?=,|$)/, " " + (at + 1));
        if (href !== undefined && /\/label$/.test(copy.pointer)) copy.href = href;
        fields.push(copy);
      });
    });
    var hidden = [];
    refs.forEach(function (ref, at) { if (typeof ref === "number" && (list.hidden || []).indexOf(ref) >= 0) hidden.push(at); });
    e.own.fields = fields;
    e.own.lists[list.pointer] = { live: refs.length, hidden: hidden };
    delete T.items[key];
    var now = tryPageNowOf(page);
    res.list = tryListView(now, now.lists.filter(function (l) { return l.block === e.key && l.pointer === body.list; })[0]);
    res.count = tryCount();
    if (body.action === "add-item") res.id = String(refs.length - (res.added || 1));
    else if (body.action === "duplicate-item") res.id = String(body.index + 1);
    else if (body.action === "move-item") res.id = String(refs.indexOf(body.index));
    return res;
  }
  /* An added section is hidden or shown again, or one item of its lists; whether it shows is its own, so it is no change apart. */
  function tryHideAdded(page, body, m) {
    var e = tryAddedEntry(m[1]);
    if (!e) return tryRefuse(HLLimits.CANT.part);
    if (m[2] === undefined) {
      if (body.value === true) e.hid = true; else delete e.hid;
      return { ok: true, count: tryCount(), hid: partWords(tryHeading(pagePath, e)) };
    }
    var back = tryFold(e);
    var list = tryPageNowOf(page).lists.filter(function (l) { return l.block === e.key && l.pointer === m[2]; })[0];
    var at = Number(m[3]);
    if (!list || at >= list.live) return back(tryRefuse(HLLimits.CANT.list));
    var held = e.own.lists[list.pointer];
    var fewer = list.live - held.hidden.length - 1;
    var bent = body.value === true && held.hidden.indexOf(at) < 0 ? tryBend(page, list, [{ all: list.live, shown: fewer }]) : null;
    if (body.value === true && !bent && fewer < list.min) return back(tryRefuse(HLLimits.fewLine(list.min, tryWord(list), "hidden"), "few"));
    held.hidden = held.hidden.filter(function (i) { return i !== at; }).concat(body.value === true ? [at] : []).sort(function (a, b) { return a - b; });
    return { ok: true, count: tryCount(), hid: tryLower(list.itemWord) + " " + (at + 1), bent: bent ? bent.line : undefined };
  }
  /* Read back from the tab by the save's rules: words are words, a photo is one of the site's or this tab's, a link goes where a link may. */
  function tryOwnOk(own) {
    if (!own || typeof own !== "object" || !Array.isArray(own.fields) || !own.lists || typeof own.lists !== "object") return false;
    var whole = function (n) { return typeof n === "number" && n >= 0 && Math.floor(n) === n; };
    return own.fields.every(function (f) {
      if (!f || typeof f.pointer !== "string") return false;
      if (f.href !== undefined && !(typeof f.href === "string" && /^(\/(?!\/)[^\s]*|#[a-z0-9-]*|https:\/\/[^\s]+|mailto:[^\s]+|tel:[+0-9]+|upload:t\d+)$/.test(f.href))) return false;
      if (f.kind !== "image") return f.value === null || typeof f.value === "string";
      var src = f.value && typeof f.value === "object" ? f.value.src : null;
      return typeof src === "string" && (/^upload:t\d+$/.test(src) || /^\/[A-Za-z0-9._\/-]+$/.test(src));
    }) && Object.keys(own.lists).every(function (p) { var l = own.lists[p]; return l && whole(l.live) && Array.isArray(l.hidden) && l.hidden.every(whole); });
  }
  /* The page file's blocks, then each added section's (index "@id", its fields from the piece); a new page's top headline holds the page's name. */
  function tryBlocks(path, page) {
    if (page && page.whole) return page.blocks;
    var blocks = page && Array.isArray(page.blocks) ? page.blocks.slice() : [];
    (T.lay[path] || []).forEach(function (e) {
      if (!e.isNew || e.removed) return;
      if (e.own) { blocks.push({ index: e.key, type: e.type, fields: e.own.fields }); return; }
      var piece = tryPieceOf(e);
      if (!piece || !Array.isArray(piece.fields)) return;
      /* A new page's top part holds the page's name and nothing else, as the Worker makes it (heroFor in drafts.ts). */
      var named = T.pages[path] && e.position === "first" ? piece.fields.filter(function (f) { return f.pointer === "/title"; }) : [];
      var fields = named.length > 0 ? [Object.assign({}, named[0], { value: T.pages[path].name })] : piece.fields.map(function (f) { return Object.assign({}, f); });
      blocks.push({ index: e.key, type: e.type, fields: fields });
    });
    return blocks;
  }
  /* An upload as the Files screen lists it: the pages whose draft edits use it (by the page's name) and the description written beside it. */
  function tryUpload(f) {
    var rec = { id: f.id, name: f.name, kind: f.kind, onSite: false, usedOn: [] };
    Object.keys(T.edits).forEach(function (k) {
      var e = T.edits[k];
      var v = e.value;
      if (!(v && typeof v === "object" && v.src === "upload:" + f.id)) return;
      var name = /^settings:/.test(String(e.page)) ? "your logo" : T.pages[e.page] ? T.pages[e.page].name : T.names && T.names[e.page] ? T.names[e.page] : e.page === "/" ? "Home" : String(e.page);
      if (rec.usedOn.indexOf(name) < 0) rec.usedOn.push(name);
      if (!rec.description && typeof v.alt === "string" && v.alt.trim() !== "") rec.description = v.alt.trim();
    });
    return rec;
  }
  function tryState(page, docs, extra) {
    var list = Object.keys(T.edits).map(function (k) { return T.edits[k]; });
    var last = T.lastAsk ? { count: T.lastAsk.items.length } : null;
    var res = { ok: true, draft: { edits: list, count: tryCount(), review: null, published: null, lastAsk: last, changes: tryRows() }, history: tryLabels(), publishedDone: null, change: null, undoable: false, uploadsOn: true, newPages: tryNewPages() };
    if (page !== undefined) {
      res.page = page ? Object.assign({}, page, { blocks: tryBlocks(page.path, page) }) : page;
      res.newPage = null;
      res.layout = page && Array.isArray(page.layout) ? (tryEnsure(page), tryLayoutOf(page.path)) : null;
      res.lists = tryLists(tryPageNowOf(page));
      res.collections = page && Array.isArray(page.collections) ? page.collections.map(function (c) {
        var out = [];
        Object.keys(T.dx).forEach(function (k) { if (T.dx[k].out && k.indexOf(c.kind + "/") === 0) out.push(k); });
        return Object.assign({}, tryCollection(page, c), { out: out });
      }).concat(tryAddedCollections(page ? page.path : "")) : tryAddedCollections(page ? page.path : "");
      res.uploads = T.files.map(tryUpload);
      res.items = tryAddedItems();
      res.can = { reviews: tryReviews(page) };
    }
    if (docs !== undefined) res.docs = docs;
    if (extra) { res.pages = extra.pages; res.menu = extra.menu; res.meta = extra.meta; res.brand = extra.brand; if (extra.business) res.business = extra.business; }
    if (BOOT.ask) res.ask = { credits: tryCredits(), lastAsk: last };
    return res;
  }
  /* A pointer from the page ("/blocks/<n or @id>/content/..."): the field it names in the page's file or an added section, or null. */
  function tryField(page, full) {
    var m = /^\/blocks\/(@[a-z0-9]+|\d+)\/content(.*)$/.exec(String(full));
    if (!m) return null;
    var made = TRY_ITEM.exec(String(full));
    if (made && made[4] !== undefined) {
      var found = null;
      Object.keys(T.items).forEach(function (k) {
        if (k.indexOf(pagePath + "|" + made[1] + "|") !== 0) return;
        T.items[k].added.forEach(function (a) { a.fields.forEach(function (f) { if (f.pointer === m[2] && a.id === Number(made[4])) found = f; }); });
      });
      return found;
    }
    var blocks = tryBlocks(pagePath, page);
    for (var i = 0; i < blocks.length; i++) {
      if (String(blocks[i].index) !== m[1]) continue;
      for (var j = 0; j < blocks[i].fields.length; j++) {
        if (blocks[i].fields[j].pointer === m[2]) return blocks[i].fields[j];
      }
    }
    return null;
  }
  /* The same rules the owner's editor applies to a text or a photo, in plain words. Returns the value to keep, or a list of problems. */
  function tryCheck(field, value) {
    var thing = thisThing(field.word);
    var many = thing.indexOf("These") === 0;
    if (field.kind === "text") {
      if (typeof value !== "string") return { problems: [thing + (many ? " only take" : " only takes") + " words."] };
      if (BREAK.test(value)) return { problems: [thing + (many ? " have" : " has") + " to be on one line."] };
      if (value.length > field.max) return { problems: [thing + (many ? " are " + value.length + " letters. They fit " : " is " + value.length + " letters. It fits ") + field.max + "."] };
      var blank = value.replace(/\s/g, "") === "";
      if (blank && field.required) return { problems: ["This line can't be empty."] };
      if (blank) return { value: "" };
      if (value.length < field.min) return { problems: [thing + (many ? " need" : " needs") + " at least " + plural(field.min, "letter") + "."] };
      return { value: value };
    }
    if (field.kind === "date" || field.kind === "datetime") {
      var H = window.HLItems;
      if (value === null && !field.required) return { value: null };
      if (!H || typeof value !== "string") return { problems: [H ? H.pickDay : "That can't be changed in the demo."] };
      if (H.isDay(value)) return field.kind === "date" || field.dayAlone === true ? { value: value } : { problems: ["Pick a time too."] };
      return field.kind === "datetime" && H.isDayAndTime(value) ? { value: value } : { problems: [H.pickDay] };
    }
    if (!value || typeof value !== "object" || Array.isArray(value)) return { problems: [thing + " takes a picture with a description."] };
    var src = value.src;
    var own = field.value && field.value.src;
    var uploaded = typeof src === "string" && src.indexOf("upload:") === 0 && Object.prototype.hasOwnProperty.call(T.photos, src.slice(7));
    if (typeof src !== "string" || (src !== own && !uploaded)) return { problems: [thing + " can only be one chosen here."] };
    var alt = typeof value.alt === "string" ? value.alt.trim() : "";
    if (BREAK.test(alt)) return { problems: ["The photo's description has to be on one line."] };
    if (alt === "") return { problems: ["Say what the photo shows in a few words, like 'A baker shaping loaves'."] };
    if (alt.length > field.altMax) return { problems: ["The photo's description can hold at most " + plural(field.altMax, "character") + "."] };
    var focus = value.focus;
    if (focus !== undefined && !FOCUS.some(function (pair) { return pair[0] === focus; })) return { problems: ["Pick one of the crop choices."] };
    var kept = { src: src, alt: alt };
    var before = field.value || {};
    if (focus !== undefined && (focus !== "center" || before.focus)) kept.focus = focus;
    return { value: kept };
  }
  /* Keeps a checked value as this tab's change, or drops the change when it puts the original back. */
  /* A change is kept under its page and pointer, so a draft that moves with the visitor to another page never mixes two pages' changes. */
  function tryEditKey(full, at) {
    return (at || pagePath) + "|" + full;
  }
  function tryKeep(full, field, value, target) {
    var at = target || pagePath;
    var key = tryEditKey(full, at);
    if (same(value, field.value)) delete T.edits[key];
    else {
      T.edits[key] = { page: at, pointer: full, value: value, before: field.value, label: changeName(field) };
      var item = /^\/blocks\/\d+\/content\/[^\/]+\/\d+\//.exec(String(full));
      /* The item's own first words, as the page has them, for its row in Your changes. */
      if (item && at === pagePath) slots.forEach(function (s) { if (!T.edits[key].item && s.field.kind === "text" && s.full.indexOf(item[0]) === 0 && typeof s.field.value === "string") T.edits[key].item = s.field.value; });
    }
  }
  /* The business facts and the voice as the published site has them (the entry docs.json carries for the Business screen), then with this tab's changes on. */
  function tryBusinessBase(docs) {
    var d = tryDocFor(docs, FACTS_DOC);
    return d && d.business ? d.business : null;
  }
  function tryBusiness(docs) {
    var base = tryBusinessBase(docs);
    if (!base) return null;
    var out = JSON.parse(JSON.stringify(base));
    Object.keys(T.edits).forEach(function (k) {
      var e = T.edits[k];
      var line = ADDRESS_LINE.exec(String(e.pointer));
      if (e.page === BUSINESS_PAGE) {
        if (line) out.facts.address[Number(line[1])] = e.value;
        else out.facts[String(e.pointer).slice(1)] = e.value;
      } else if (e.page === VOICE_PAGE) {
        out.voice[String(e.pointer).slice(1)] = e.value;
      }
    });
    out.hoursRows = window.HLFacts ? window.HLFacts.formatHours(out.facts.hours) : [];
    return out;
  }
  /* What the demo ask sends with an ask: the voice and the facts as the tab has them now, cut by the same functions the Worker runs. */
  function tryContext(docs) {
    var now = tryBusiness(docs);
    var out = {};
    if (!now || !window.HLFacts) return out;
    out.voice = window.HLFacts.aiVoice(now.voice);
    out.facts = window.HLFacts.aiFacts(now.facts);
    return out;
  }
  /* Opening hours, social links, the service area and the whole address: the same checks the owner's editor runs (window.HLFacts). */
  function trySaveFact(docs, body) {
    var base = tryBusinessBase(docs);
    var H = window.HLFacts;
    if (!base || !H) return tryRefuse("That can't be changed on this page.");
    var pointer = String(body.pointer);
    var value = body.value;
    var line = ADDRESS_LINE.exec(pointer);
    var whole = T.edits[tryEditKey("/address", BUSINESS_PAGE)];
    if (line && whole && Array.isArray(whole.value) && Number(line[1]) < whole.value.length) {
      value = whole.value.map(function (v, i) { return i === Number(line[1]) ? body.value : v; });
      pointer = "/address";
    }
    var label = FACT_LABELS[pointer];
    var problem = null;
    if (pointer === "/hours") problem = H.checkHours(value);
    else if (pointer === "/social") problem = H.checkSocial((value = HLAddress.tidySocial(value)));
    else if (pointer === "/address") {
      problem = H.checkAddress(value);
      if (!problem) value = value.map(function (l) { return l.trim(); }).filter(function (l) { return l !== ""; });
    } else {
      if (typeof value !== "string") problem = '"' + HLWords.AREAS + '" takes text.';
      else if (BREAK.test(value)) problem = '"' + HLWords.AREAS + '" must be one line.';
      else if (value.trim().length > 120) problem = '"' + HLWords.AREAS + '" takes up to 120 characters; this has ' + value.trim().length + ".";
      else value = value.trim();
    }
    if (problem) return tryRefuse(problem);
    if (pointer === "/address") {
      Object.keys(T.edits).forEach(function (k) { if (T.edits[k].page === BUSINESS_PAGE && ADDRESS_LINE.test(String(T.edits[k].pointer))) delete T.edits[k]; });
    }
    tryKeep(pointer, { value: base.facts[pointer.slice(1)], row: label }, value, BUSINESS_PAGE);
    return { ok: true, count: tryCount() };
  }
  /* A voice field: text within its cap on one line, with plain words only. It goes by the name the Business screen gives it. */
  function trySaveVoice(docs, body) {
    var doc = tryDocFor(docs, VOICE_PAGE);
    var voice = null;
    if (doc) doc.fields.forEach(function (f) { if (f.pointer === body.pointer) voice = f; });
    if (!voice) return tryRefuse("That can't be changed on this page.");
    var checked = tryCheck(voice, body.value);
    if (checked.problems) return tryRefuse(checked.problems);
    if (/[<>]/.test(checked.value)) return tryRefuse('"' + voice.label + "\" can't have < or > in it. Use plain words only.");
    if (checked.value.indexOf("[[") >= 0) return tryRefuse('"' + voice.label + "\" can't have a [[placeholder]] in it. Write the real words, or leave it empty.");
    tryKeep(body.pointer, { value: voice.value, row: voice.label }, checked.value, VOICE_PAGE);
    return { ok: true, count: tryCount() };
  }
  /* A document's field (a post's title, the business phone), saved in this tab only, by the same rules. */
  function trySaveDoc(docs, body) {
    if (body.page === VOICE_PAGE) return trySaveVoice(docs, body);
    if (body.page === BUSINESS_PAGE && (FACT_LABELS[body.pointer] || ADDRESS_LINE.test(String(body.pointer)) && T.edits[tryEditKey("/address", BUSINESS_PAGE)])) return trySaveFact(docs, body);
    var doc = tryDocFor(docs, body.page);
    var field = null;
    if (doc && doc.link && body.pointer === doc.link.pointer && window.HLItems) {
      var kindOfDoc = String(body.page).replace(/^item:/, "").split("/")[0];
      var bad = window.HLItems.linkProblem(kindOfDoc, body.value);
      if (bad) return tryRefuse(bad);
      tryKeep(body.pointer, { value: doc.link.value, row: doc.link.label }, String(body.value).trim(), body.page);
      return { ok: true, count: tryCount() };
    }
    if (doc) doc.fields.forEach(function (f) { if (f.pointer === body.pointer) field = f; });
    if (!field) return tryRefuse("That can't be changed on this page.");
    var checked = tryCheck(field, body.value);
    if (checked.problems) return tryRefuse(checked.problems);
    var refused = tryDocRule(doc, field, body, checked.value);
    if (refused) return tryRefuse(refused);
    tryKeep(body.pointer, field, checked.value, body.page);
    return { ok: true, count: tryCount() };
  }
  /* A page's name in the menu, its title and its description for search: the same limits the build applies. */
  function trySaveMeta(site, body) {
    var entry = null;
    site.forEach(function (p) { if (p.path === body.page) entry = p; });
    if (!entry || T.pages[body.page]) return tryRefuse("That can't be changed on this page.");
    var pointer = body.pointer;
    var value = body.value;
    var original = pointer === "/title" ? entry.title : pointer === "/description" ? entry.description : entry.menuLabel;
    var label = pointer === "/title" ? "Title on Google" : pointer === "/description" ? "The line under the title" : "Name in the menu";
    if (pointer === "/menu/label" && !entry.menuLabel) return tryRefuse("This page isn't in the menu.");
    if (typeof value !== "string" || BREAK.test(value)) return tryRefuse(label + " has to be on one line.");
    var v = value.trim();
    var min = pointer === "/title" ? 1 : pointer === "/description" ? 50 : 1;
    var max = pointer === "/title" ? 60 : pointer === "/description" ? 160 : 24;
    if (v.length < min || v.length > max) return tryRefuse(label + " needs " + min + " to " + max + " characters. It has " + v.length + "." + (pointer === "/title" ? " " + WHY_TITLE : pointer === "/description" ? " " + WHY_DESCRIPTION : ""));
    tryKeep(pointer, { value: original, row: label }, v, body.page);
    return { ok: true, count: tryCount() };
  }
  /* A button's link: one of this site's pages or an https address. */
  function trySaveHref(site, body) {
    var labelPtr = String(body.pointer).replace(/\/href$/, "/label");
    var slot = null;
    slots.forEach(function (s2) { if (s2.full === labelPtr) slot = s2; });
    if (!slot || slot.hrefOrig === null) return tryRefuse("That can't be changed on this page.");
    var value = body.value;
    if (typeof value !== "string") return tryRefuse("A link takes a page of this site or a web address.");
    value = HLAddress.tidyAddress(value);
    var ours = site.some(function (p) { return p.path === value; });
    if (!ours && (!/^https:\/\/\S+$/.test(value) || value.length > 300)) return tryRefuse(value.charAt(0) === "/" ? "That page isn't on your site. Pick one of your pages." : "Type a web address that starts with https://");
    tryKeep(body.pointer, { value: slot.hrefOrig, row: changeName(slot.field) + " link" }, value);
    return { ok: true, count: tryCount() };
  }
  /* A button's look: one of the site's looks (the page carries an example of each), kept as this tab's change; "" is the block's own look. */
  function trySaveStyle(body) {
    var labelPtr = String(body.pointer).replace(/\/style$/, "/label");
    var slot = null;
    slots.forEach(function (s2) { if (s2.full === labelPtr) slot = s2; });
    if (!slot || !slot.lookOrig) return tryRefuse("That can't be changed on this page.");
    var known = looks();
    if (typeof body.value !== "string" || (body.value !== "" && !known[body.value])) return tryRefuse("That isn't one of this site's button looks.");
    tryKeep(body.pointer, { value: "", row: changeName(slot.field) + " look" }, body.value);
    return { ok: true, count: tryCount() };
  }
  /* A color is kept only if the judge finds it readable against the draft's own palette (the one being changed left out); a font only if it is one of the list's; a logo only after the Worker's own description checks. */
  function trySaveBrand(file, body) {
    if (!file || file.fixed) return tryRefuse("Your brand is set by Huston Logic.");
    var pointer = String(body.pointer);
    if (pointer === "/look") return trySetLook(file, body.value);
    var value = body.value;
    var c = /^\/colors\/(brand|accent)$/.exec(pointer);
    if (c) {
      if (typeof value !== "string" || !/^#[0-9a-fA-F]{6}$/.test(value.trim())) return tryRefuse("Pick a color.");
      var j = tryJudge(tryDraftPalette(file, pointer), c[1], value.trim());
      if (!j.ok) {
        var r = tryRefuse(j.reason || "That color is hard to read on the page. Pick another.");
        r.nearest = j.nearest || null;
        return r;
      }
      var original = file.colors && file.colors[c[1]] ? file.colors[c[1]] : "";
      tryKeep(pointer, { value: original, row: c[1] === "brand" ? "Brand color" : "Accent color" }, j.value, BRAND_PAGE);
      T.look = null;
      return { ok: true, count: tryCount() };
    }
    if (pointer === "/logo") {
      var W = file.logoRules && file.logoRules.words ? file.logoRules.words : {};
      var live = file.logo || null;
      if (value === null) { tryKeep(pointer, { value: live, row: "Logo" }, null, BRAND_PAGE); return { ok: true, count: tryCount() }; }
      var src = value && typeof value === "object" && typeof value.src === "string" ? value.src : "";
      var data = /^upload:t\d+$/.test(src) ? T.photos[src.slice(7)] : PHOTO_DATA.test(src) ? src : live && src === live.src ? src : "";
      var alt = value && typeof value === "object" && typeof value.alt === "string" ? value.alt.trim() : "";
      if (!data) return tryRefuse(W.missing || "That logo file isn't in this tab any more. Choose it again.");
      if (alt === "") return tryRefuse(W.noAlt);
      if (alt.length > (file.logoRules ? file.logoRules.altMax : 200)) return tryRefuse(W.altTooLong);
      tryKeep(pointer, { value: live, row: "Logo" }, { src: data, alt: alt }, BRAND_PAGE);
      return { ok: true, count: tryCount() };
    }
    var f = /^\/fonts\/(display|body|accent)$/.exec(pointer);
    var opts = f && file.fontOptions && Array.isArray(file.fontOptions[f[1]]) ? file.fontOptions[f[1]] : [];
    if (!f || !opts.some(function (o) { return o.id === value; })) return tryRefuse("Pick one of the fonts shown.");
    var cur = file.fonts && file.fonts[f[1]];
    tryKeep(pointer, { value: cur && typeof cur === "object" ? cur.id : cur, row: (f[1] === "display" ? "Headings" : f[1] === "body" ? "Body" : "Accent") + " font" }, value, BRAND_PAGE);
    T.look = null;
    return { ok: true, count: tryCount() };
  }
  /* A look: its five brand edits are kept in the tab like a hand edit, and the look remembers what they replaced (one earlier look at most). */
  function trySetLook(file, id) {
    var offer = null;
    (Array.isArray(file.looks) ? file.looks : []).forEach(function (l) { if (typeof id === "string" && l.id === id) offer = l; });
    if (!offer) return tryRefuse(LOOK_GONE);
    var values = { "/colors/brand": offer.colors.brand, "/colors/accent": offer.colors.accent, "/fonts/display": offer.fonts.display, "/fonts/body": offer.fonts.body, "/fonts/accent": offer.fonts.accent };
    var published = { "/colors/brand": file.colors && file.colors.brand, "/colors/accent": file.colors && file.colors.accent, "/fonts/display": file.fonts && file.fonts.display, "/fonts/body": file.fonts && file.fonts.body, "/fonts/accent": file.fonts && file.fonts.accent };
    var labels = { "/colors/brand": "Brand color", "/colors/accent": "Accent color", "/fonts/display": "Headings font", "/fonts/body": "Body font", "/fonts/accent": "Accent font" };
    var before = [];
    var changed = false;
    LOOK_POINTERS.forEach(function (ptr) {
      var e = T.edits[tryEditKey(ptr, BRAND_PAGE)];
      if (e) before.push(Object.assign({}, e));
      if ((e ? e.value : published[ptr]) !== values[ptr]) changed = true;
    });
    if (!changed) return tryRefuse("That look is already on your site.");
    var prior = null;
    if (T.look) prior = { id: T.look.id, name: T.look.name, values: T.look.values, before: T.look.before, prior: null };
    LOOK_POINTERS.forEach(function (ptr) { tryKeep(ptr, { value: published[ptr], row: labels[ptr] }, values[ptr], BRAND_PAGE); });
    T.look = { id: offer.id, name: offer.name, values: values, before: before, prior: prior };
    return { ok: true, count: tryCount() };
  }
  /* Take it back: the five brand edits go back to what they were before the look. */
  function tryLookBack() {
    var look = T.look;
    if (look) {
      LOOK_POINTERS.forEach(function (ptr) { delete T.edits[tryEditKey(ptr, BRAND_PAGE)]; });
      look.before.forEach(function (e) { T.edits[tryEditKey(e.pointer, BRAND_PAGE)] = e; });
      T.look = look.prior || null;
    }
    return { ok: true, count: tryCount() };
  }
  /* A request to Huston Logic is never sent from the demo: the screen says what happens on a real site. */
  function tryRequest(body) {
    var text = body && typeof body.words === "string" ? body.words.trim() : "";
    if (text.length < 1 || text.length > 1000) return tryRefuse("Type what you need, in up to 1000 characters.");
    return { ok: true, message: SENT_NOTE, left: 5 };
  }
  var TRY_HIDDEN = /^\/blocks\/(\d+|@[a-z0-9]+)\/(?:hidden|content(\/[A-Za-z][A-Za-z0-9_-]*)\/(\d+)\/hidden)$/;
  /* Hide or show a section or one item of a list in this tab: the same checks as the Worker's (hidden is true, or null to show again; the top section and the last entries a list needs stay). */
  function tryHide(page, body, m) {
    var value = body.value;
    if (value !== true && value !== null && value !== false) return tryRefuse("A section or an item is either hidden or shown.");
    if (m[1].charAt(0) === "@") return tryHideAdded(page, body, m);
    var wanted = value === true ? true : null;
    var path = pagePath;
    var edit = function (ptr) { return T.edits[tryEditKey(ptr, path)]; };
    if (m[2] === undefined) {
      var list = tryEnsure(page);
      var view = list ? tryEntries(path).filter(function (x) { return x.key === m[1]; })[0] : null;
      if (!view) return tryRefuse("That can't be changed on this page.");
      if (view.removed) return tryRefuse("Take this section back first.");
      if (wanted === true && view.keep) return tryRefuse(view.keep);
      var current = view.fileHidden ? true : null;
      if (wanted === current) delete T.edits[tryEditKey(body.pointer)];
      else T.edits[tryEditKey(body.pointer)] = { page: path, pointer: body.pointer, value: wanted, before: current, label: partWords(view.heading) };
      return { ok: true, count: tryCount() };
    }
    var found = null;
    (page.lists || []).forEach(function (l) { if (String(l.block) === m[1] && l.pointer === m[2]) found = l; });
    var at = Number(m[3]);
    if (!found || at >= found.live) return tryRefuse("That can't be changed on this page.");
    var d = tryItemDraft(found);
    if (d.removed.indexOf(at) >= 0) return tryRefuse("Take this item back first.");
    var bent = null;
    if (wanted === true) {
      var visible = tryShownRefs(found, d).filter(function (r) { return !tryItemHidden(found, r, body.pointer); }).length;
      bent = tryItemHidden(found, at) ? null : tryBend(page, found, [{ all: tryShownRefs(found, d).length, shown: visible - 1 }]);
      if (!bent && visible <= tryHeld(found).min) return tryRefuse(HLLimits.fewLine(tryHeld(found).min, tryWord(found), "hidden"), "few");
    }
    var now = (found.hidden || []).indexOf(at) >= 0 ? true : null;
    if (wanted === now) delete T.edits[tryEditKey(body.pointer)];
    else T.edits[tryEditKey(body.pointer)] = { page: path, pointer: body.pointer, value: wanted, before: now, label: found.itemWord + " " + (at + 1) };
    return { ok: true, count: tryCount(), bent: bent ? bent.line : undefined };
  }
  function trySave(page, body) {
    if (!body || body.page !== pagePath) return tryRefuse("That isn't this page.");
    var hid = body.pointer ? TRY_HIDDEN.exec(String(body.pointer)) : null;
    if (hid) return tryHide(page, body, hid);
    var field = tryField(page, body.pointer);
    if (!field) return tryRefuse("That can't be changed on this page.");
    var checked = tryCheck(field, body.value);
    if (checked.problems) return tryRefuse(checked.problems);
    tryKeep(body.pointer, field, checked.value);
    return { ok: true, count: tryCount() };
  }

  /* ---------- everywhere (build 10, E1): the same words on the site's other pages, read from the build's own page files ---------- */

  var TRY_SAME_MAX = 40;
  var TRY_SAME_WORDS_MAX = 200;
  var tryOthers = {};
  function tryPageFile(path) {
    if (path === pagePath) return tryPage();
    if (!tryOthers[path]) {
      tryOthers[path] = fetch("/_try-it/pages/" + tryFileName(path) + ".json", { credentials: "same-origin", headers: { accept: "application/json" } }).then(function (response) {
        return response.ok ? response.json() : null;
      }).then(function (page) {
        return page && typeof page === "object" && Array.isArray(page.blocks) ? page : null;
      }).catch(function () { return null; });
    }
    return tryOthers[path];
  }
  /* Every text place that holds exactly these words as this tab has it (the page files with the tab's changes on, and the business details), each with its field. */
  function trySamePlaces(wanted) {
    return Promise.all([trySite(), tryDocs()]).then(function (got) {
      var site = got[0];
      return Promise.all(site.map(function (p) { return tryPageFile(p.path); })).then(function (files) {
        var places = [];
        files.forEach(function (file, i) {
          if (!file) return;
          var path = site[i].path;
          var removed = {};
          (T.lay[path] || []).forEach(function (x) { if (x.removed) removed[x.key] = true; });
          /* A hidden section or entry is not on the page, so it is not a place the words appear. */
          var hid = function (ptr, fileHidden) { var e = T.edits[tryEditKey(ptr, path)]; return e ? e.value === true : fileHidden; };
          file.blocks.forEach(function (b) {
            if (removed[String(b.index)]) return;
            var blockFile = (file.layout || []).filter(function (l) { return l.index === b.index; })[0];
            if (hid("/blocks/" + b.index + "/hidden", !!(blockFile && blockFile.hidden))) return;
            b.fields.forEach(function (f) {
              if (f.kind !== "text") return;
              var full = "/blocks/" + b.index + "/content" + f.pointer;
              if (tryItemGone({ page: path, pointer: full })) return;
              var inEntry = /^(\/[A-Za-z][A-Za-z0-9_-]*)\/(\d+)\//.exec(f.pointer);
              if (inEntry) {
                var listFile = (file.lists || []).filter(function (l) { return l.block === b.index && l.pointer === inEntry[1]; })[0];
                if (hid("/blocks/" + b.index + "/content" + inEntry[1] + "/" + inEntry[2] + "/hidden", !!(listFile && (listFile.hidden || []).indexOf(Number(inEntry[2])) >= 0))) return;
              }
              var edit = T.edits[tryEditKey(full, path)];
              var value = edit ? edit.value : f.value;
              if (typeof value === "string" && value.trim() === wanted) places.push({ page: path, pointer: full, label: changeName(f), where: site[i].name, field: f });
            });
          });
        });
        var facts = tryDocFor(got[1], BUSINESS_PAGE);
        if (facts) facts.fields.forEach(function (f) {
          if (f.kind !== "text") return;
          var edit = T.edits[tryEditKey(f.pointer, BUSINESS_PAGE)];
          var value = edit ? edit.value : f.value;
          if (typeof value === "string" && value.trim() === wanted) places.push({ page: BUSINESS_PAGE, pointer: f.pointer, label: changeName(f), where: "Your business details", field: f });
        });
        return places;
      });
    });
  }
  function trySameWords(value) {
    return typeof value === "string" && value.trim() !== "" && value.trim().length <= TRY_SAME_WORDS_MAX ? value.trim() : null;
  }
  function trySame(body) {
    var wanted = trySameWords(body && body.value);
    if (wanted === null || typeof body.page !== "string" || typeof body.pointer !== "string") return Promise.resolve(tryRefuse("Say which words and which place."));
    return trySamePlaces(wanted).then(function (places) {
      var rest = places.filter(function (x) { return !(x.page === body.page && x.pointer === body.pointer); });
      return { ok: true, places: rest.slice(0, TRY_SAME_MAX).map(function (x) { return { page: x.page, pointer: x.pointer, label: x.label, where: x.where }; }), total: rest.length };
    });
  }
  /* All or none: every place must hold the old words and take the new ones, or nothing changes. One step of Undo comes from the api wrapper. */
  function trySaveGroup(body) {
    var wanted = trySameWords(body.was);
    var targets = Array.isArray(body.targets) ? body.targets : [];
    var seen = {};
    var ok = wanted !== null && typeof body.value === "string" && targets.length >= 1 && targets.length <= TRY_SAME_MAX && targets.every(function (t) {
      if (!t || typeof t.page !== "string" || typeof t.pointer !== "string" || seen[t.page + "|" + t.pointer]) return false;
      seen[t.page + "|" + t.pointer] = true;
      return true;
    });
    if (!ok) return Promise.resolve(tryRefuse("Say which words, and the places to change."));
    return trySamePlaces(wanted).then(function (places) {
      var chosen = [];
      for (var i = 0; i < targets.length; i++) {
        var hit = null;
        places.forEach(function (x) { if (x.page === targets[i].page && x.pointer === targets[i].pointer) hit = x; });
        if (!hit) return tryRefuse("Those words have changed since you looked. Try again.");
        var checked = tryCheck(hit.field, body.value);
        if (checked.problems) return tryRefuse(checked.problems);
        chosen.push({ place: hit, value: checked.value });
      }
      chosen.forEach(function (c) { tryKeep(c.place.pointer, c.place.field, c.value, c.place.page); });
      return { ok: true, count: tryCount() };
    });
  }

  /* ---------- list items: added, taken out and taken back in this tab, with the Worker's own limits ---------- */

  var TRY_ITEM = /^\/blocks\/(\d+)\/content(\/[A-Za-z][A-Za-z0-9_-]*)\/(?:(\d+)|@(\d+))(\/.*)?$/;
  function tryItemKey(list) {
    return pagePath + "|" + list.block + "|" + list.pointer;
  }
  function tryItemDraft(list) {
    var key = tryItemKey(list);
    if (!T.items[key]) T.items[key] = { removed: [], added: [], nextId: 1 };
    return T.items[key];
  }
  /* An edit inside an item that is taken out, or inside one that is not there any more, counts for nothing. */
  function tryItemGone(e) {
    var m = TRY_ITEM.exec(String(e.pointer));
    if (!m) return false;
    var d = T.items[e.page + "|" + m[1] + "|" + m[2]];
    if (m[4] !== undefined) return !d || !d.added.some(function (a) { return a.id === Number(m[4]); });
    return !!d && d.removed.indexOf(Number(m[3])) >= 0;
  }
  function tryNatural(live, d) {
    var refs = [];
    for (var i = 0; i < live; i++) refs.push(i);
    d.added.forEach(function (a) { refs.push("@" + a.id); });
    return refs;
  }
  function tryShownRefs(list, d) {
    var all = tryNatural(list.live, d);
    var first = (d.order || []).filter(function (r) { return all.indexOf(r) >= 0; });
    var full = first.concat(all.filter(function (r) { return first.indexOf(r) < 0; }));
    return full.filter(function (r) { return typeof r === "string" || d.removed.indexOf(r) < 0; });
  }
  /* Whether an item is hidden once this tab's changes are on: a hide or show on an original item, else the page file's. */
  function tryItemHidden(list, ref, pointer) {
    if (typeof ref !== "number") return false;
    var ptr = pointer || "/blocks/" + list.block + "/content" + list.pointer + "/" + ref + "/hidden";
    var e = T.edits[tryEditKey(ptr)];
    return e ? e.value === true : (list.hidden || []).indexOf(ref) >= 0;
  }
  /* How many of the page's own items the order moves: the Worker's own count (movedCount in lists.ts). Where a new one stands is part of adding it. */
  function tryMoveCount(d) {
    if (!d.order) return 0;
    var live = d.order.filter(function (r) { return typeof r === "number"; }).length;
    var all = tryNatural(live, d);
    var own = function (r) { return typeof r === "number" && d.removed.indexOf(r) < 0; };
    var wanted = d.order.filter(function (r) { return own(r) && all.indexOf(r) >= 0; });
    var now = all.filter(own);
    var n = 0;
    wanted.forEach(function (ref, place) {
      if (now[place] === ref) return;
      var from = now.indexOf(ref);
      now.splice(from, 1);
      now.splice(place, 0, ref);
      n += 1;
    });
    return n;
  }
  /* The fields of one item as the page shows them with this tab's words in: an original's from the page file, an added item's from its own copy. */
  function tryItemFields(page, list, ref) {
    var out = [];
    if (typeof ref === "string") {
      var id = Number(ref.slice(1));
      tryItemDraft(list).added.forEach(function (a) {
        if (a.id !== id) return;
        a.fields.forEach(function (f) {
          var edit = T.edits[tryEditKey("/blocks/" + list.block + "/content" + f.pointer)];
          out.push(Object.assign({}, f, { value: edit ? edit.value : f.value }));
        });
      });
      return out;
    }
    var prefix = list.pointer + "/" + ref;
    page.blocks.forEach(function (b) {
      if (b.index !== list.block) return;
      b.fields.forEach(function (f) {
        if (f.pointer !== prefix && f.pointer.indexOf(prefix + "/") !== 0) return;
        var edit = T.edits[tryEditKey("/blocks/" + list.block + "/content" + f.pointer)];
        out.push(Object.assign({}, f, { value: edit ? edit.value : f.value }));
      });
    });
    return out;
  }
  /* A row of buttons takes one more once the section's own button is out, as rowRoom (src/blocks/schema.ts) has it. */
  function tryOwnOut(list) {
    if (!list.row || !list.own) return false;
    var e = T.edits[tryEditKey("/blocks/" + list.block + "/content" + list.own)];
    return !!e && e.value === null;
  }
  /* How many of a list the section's design takes, and which design that is: its file's, or the one chosen in this tab. */
  function tryHeld(list) {
    if (!list.designs) return { name: "", min: list.min, max: list.max };
    var e = typeof list.block === "number" ? T.edits[tryEditKey("/blocks/" + list.block + "/variant")] : null;
    var name = e ? e.value : list.design;
    return list.designs.filter(function (d) { return d.name === name; })[0] || list.designs[0];
  }
  function tryRoom(list) { return tryHeld(list).max + (tryOwnOut(list) ? 1 : 0); }
  function tryWord(list) { return { one: itemOne(list), many: itemMany(list) }; }
  function tryFull(list) { return tryRefuse(list.row ? HLLimits.twoButtonsLine([]) : HLLimits.fullLine(tryRoom(list), tryWord(list)), list.row ? "buttons" : "full"); }
  function tryBeside(list) {
    var now = tryHeld(list).name;
    return (list.designs || []).filter(function (d) { return d.name !== now; });
  }
  /* The section goes to the design that takes this many, as the Worker does it: null when the one it has does, or none does. */
  function tryBend(page, list, counts) {
    var held = tryHeld(list);
    if (!list.designs || list.row || !counts.length || (counts[0].all <= held.max && counts[0].shown >= held.min)) return null;
    var to = null;
    counts.forEach(function (c) { if (!to) to = HLLimits.designThatHolds(tryBeside(list), c.all, c.shown); });
    if (!to) return null;
    var line = HLLimits.bentLine(held, to, tryWord(list));
    if (typeof list.block === "string") {
      var e = tryAddedEntry(list.block);
      var was = e.variant;
      e.variant = to.name;
      list.design = to.name;
      list.min = to.min;
      list.max = to.max;
      return { line: line, back: function () { e.variant = was; } };
    }
    var ptr = "/blocks/" + list.block + "/variant";
    var key = tryEditKey(ptr);
    var old = T.edits[key];
    var file = "";
    ((page && page.layout) || []).forEach(function (x) { if (x.index === list.block) file = x.variant; });
    tryKeep(ptr, { value: file, row: "Design" }, to.name);
    return { line: line, back: function () { if (old) T.edits[key] = old; else delete T.edits[key]; } };
  }
  /* How many a list action leaves, and how many of them show; the most first for several added at once. */
  function tryAfter(list, body) {
    var d = tryItemDraft(list);
    var refs = tryShownRefs(list, d);
    var seen = refs.filter(function (r) { return !tryItemHidden(list, r); }).length;
    var after = function (n, m) { return { all: refs.length + n, shown: seen + m }; };
    if (body.action === "restore-item" || body.action === "duplicate-item" || (body.action === "add-item" && !Array.isArray(body.items))) return [after(1, 1)];
    if (body.action === "add-item") return body.items.map(function (x, i) { return after(body.items.length - i, body.items.length - i); });
    if (body.action === "remove-item") return [after(-1, tryItemHidden(list, body.index) ? 0 : -1)];
    if (body.batch !== undefined) {
      var gone = d.added.filter(function (a) { return a.batch === body.batch; }).length;
      return [after(-gone, -gone)];
    }
    return [];
  }
  function tryListBent(page, body) {
    var list = null;
    (page.lists || []).forEach(function (l) { if (l.block === body.block && l.pointer === body.list) list = l; });
    var bent = list ? tryBend(page, list, tryAfter(list, body)) : null;
    var res = tryListAction(page, body);
    if (bent && res.ok) res.bent = bent.line;
    else if (bent) bent.back();
    return res;
  }
  /* Why a section can't have a design with what it holds now, or null. */
  function tryDesignWhy(page, block, name) {
    var why = null;
    ((page && page.lists) || []).forEach(function (l) {
      if (why || l.block !== block || !l.designs) return;
      var to = l.designs.filter(function (d) { return d.name === name; })[0];
      var refs = tryShownRefs(l, tryItemDraft(l));
      var seen = refs.filter(function (r) { return !tryItemHidden(l, r); }).length;
      if (to && (refs.length > to.max || seen < to.min)) why = HLLimits.designLine(to, refs.length > to.max ? refs.length : seen, tryWord(l));
    });
    return why;
  }
  /* A section's own button taken out, where its design may do without one. */
  function tryOwnButton(page, body) {
    var ptr = String(body.pointer);
    var field = tryField(page, ptr + "/label");
    if (!field || !field.ownButton) return tryRefuse("That can't be changed on this page.");
    if (field.ownButton === "needed") return tryRefuse(HLWords.neededButton(true));
    var added = tryAddedEntry(ptr.split("/")[2]);
    if (added) {
      tryFold(added);
      var gone = "/" + ptr.split("/").slice(4).join("/") + "/";
      added.own.fields = added.own.fields.filter(function (f) { return f.pointer.indexOf(gone) !== 0; });
      return { ok: true, count: tryCount(), out: true };
    }
    Object.keys(T.edits).forEach(function (k) { if (k.indexOf(tryEditKey(ptr + "/")) === 0) delete T.edits[k]; });
    tryKeep(ptr, { word: "Button", label: "Button", value: { label: field.value } }, null);
    return { ok: true, count: tryCount() };
  }
  /* It comes back only where its row left it room. */
  function tryOwnBack(page, body) {
    var full = null;
    (page.lists || []).forEach(function (l) {
      if (l.row && l.own && body.pointer === "/blocks/" + l.block + "/content" + l.own && tryOwnOut(l) && tryShownRefs(l, tryItemDraft(l)).length > l.max) full = l;
    });
    return full ? tryRefuse(HLWords.OWN_BUTTON_FULL) : null;
  }
  function tryListView(page, list) {
    var d = tryItemDraft(list);
    var shown = tryShownRefs(list, d).length;
    var seen = tryShownRefs(list, d).filter(function (r) { return !tryItemHidden(list, r); }).length;
    return {
      block: list.block,
      pointer: list.pointer,
      itemWord: list.itemWord,
      min: tryHeld(list).min,
      max: tryRoom(list),
      live: list.live,
      removed: d.removed.slice(),
      moved: !!d.order,
      refs: tryShownRefs(list, d),
      hidden: tryShownRefs(list, d).filter(function (r) { return tryItemHidden(list, r); }),
      fileHidden: (list.hidden || []).slice(),
      added: d.added.map(function (a) {
        return { id: a.id, fields: a.fields.map(function (f) {
          var full = "/blocks/" + list.block + "/content" + f.pointer;
          var edit = T.edits[tryEditKey(full)];
          return Object.assign({}, f, { pointer: full, value: edit ? edit.value : f.value });
        }) };
      }),
      canAdd: shown < tryRoom(list) || !!HLLimits.designThatHolds(tryBeside(list), shown + 1, seen + 1),
      needsPhoto: list.needsPhoto === true,
      fields: list.fields || [],
      canRemove: seen > tryHeld(list).min || !!HLLimits.designThatHolds(tryBeside(list), shown - 1, seen - 1),
      design: list.designs ? tryHeld(list).name : undefined,
      designs: list.designs ? tryBeside(list) : undefined
    };
  }
  function tryLists(page) {
    var out = [];
    (page && Array.isArray(page.lists) ? page.lists : []).forEach(function (l) {
      var gone = false;
      (T.lay[pagePath] || []).forEach(function (x) { if (x.key === String(l.block) && x.removed) gone = true; });
      if (!gone) out.push(tryListView(page, l));
    });
    return out;
  }
  function tryListAction(page, body) {
    var list = null;
    (page.lists || []).forEach(function (l) { if (l.block === body.block && l.pointer === body.list) list = l; });
    if (!list) return tryRefuse(HLLimits.CANT.list);
    var blockGone = false;
    (T.lay[pagePath] || []).forEach(function (x) { if (x.key === String(list.block) && x.removed) blockGone = true; });
    if (blockGone) return tryRefuse("Take that section back first.");
    var d = tryItemDraft(list);
    var refs = tryShownRefs(list, d);
    var one = itemOne(list);
    /* Kept with the list's changes, so its rows are named on every page of the tab. */
    d.word = list.itemWord;
    var answer = function (id) {
      var view = tryListView(page, list);
      var out = { ok: true, count: tryCount(), layout: tryLayoutOf(pagePath), list: view };
      if (id) out.id = id;
      return out;
    };
    var tooFew = HLLimits.fewLine(tryHeld(list).min, tryWord(list), "taken out");
    var visible = refs.filter(function (r) { return !tryItemHidden(list, r); }).length;
    /* An order that is the page file's own is no order at all. */
    var settle = function () {
      if (!d.order) return;
      var natural = tryNatural(list.live, d);
      if (d.order.length === natural.length && d.order.every(function (r, i) { return r === natural[i]; })) delete d.order;
    };
    if (body.action === "reset-order") {
      delete d.order;
      return answer();
    }
    if (body.action === "move-item") {
      var at = refs.indexOf(body.index);
      if (at < 0 || (body.direction !== "up" && body.direction !== "down")) return tryRefuse("That item isn't on this page any more. Reload the page and try again.");
      var step = body.direction === "up" ? -1 : 1;
      var next = at + step;
      while (next >= 0 && next < refs.length && tryItemHidden(list, refs[next])) next += step;
      if (next < 0 || next >= refs.length) return tryRefuse("This " + one + " is already " + (body.direction === "up" ? "first" : "last") + ".");
      var order = d.order ? d.order.slice() : tryNatural(list.live, d);
      var a = order.indexOf(body.index);
      var b = order.indexOf(refs[next]);
      var swap = order[a];
      order[a] = order[b];
      order[b] = swap;
      d.order = order;
      settle();
      return answer();
    }
    if (body.action === "add-item") {
      if (refs.length >= tryRoom(list)) return tryFull(list);
      if (refs.length === 0) return tryRefuse("There is no " + one + " here to start from, so one can't be added.");
      var id = d.nextId;
      d.nextId += 1;
      var place = refs.length + 1;
      if (d.order) d.order.push("@" + id);
      if (body.content !== undefined) {
        var whole = tryNewItem(page, list, id, place, body.content);
        if (whole.problem) { d.nextId -= 1; if (d.order) d.order.pop(); return tryRefuse(whole.problem); }
        d.added.push({ id: id, fields: whole.fields });
        return answer("@" + id);
      }
      var from = tryItemFields(page, list, refs[refs.length - 1]);
      d.added.push({ id: id, fields: from.map(function (f) {
        var copy = Object.assign({}, f);
        copy.pointer = list.pointer + "/@" + id + f.pointer.replace(/^\/[A-Za-z][A-Za-z0-9_-]*\/(?:\d+|@\d+)/, "");
        if (f.row) copy.row = f.row.replace(/ \d+(?=,|$)/, " " + place);
        return copy;
      }) });
      return answer("@" + id);
    }
    if (body.action === "duplicate-item") {
      if (refs.indexOf(body.index) < 0) return tryRefuse("That item isn't on this page any more. Reload the page and try again.");
      if (list.row) return tryRefuse("A button isn't duplicated. Add another with its own words and where it goes.");
      if (refs.length >= tryRoom(list)) return tryFull(list);
      var twin = d.nextId;
      d.nextId += 1;
      var order2 = d.order ? d.order.slice() : tryNatural(list.live, d);
      var ofIt = list.pointer + "/" + body.index;
      d.added.push({ id: twin, fields: tryItemFields(page, list, body.index).map(function (f) { return Object.assign({}, f, { pointer: list.pointer + "/@" + twin + f.pointer.slice(ofIt.length) }); }) });
      order2.splice(order2.indexOf(body.index) + 1, 0, "@" + twin);
      d.order = order2;
      settle();
      return answer("@" + twin);
    }
    if (body.action === "restore-item") {
      if (typeof body.index !== "number" || d.removed.indexOf(body.index) < 0) return tryRefuse("That " + one + " isn't taken out.");
      if (refs.length >= tryRoom(list)) return tryFull(list);
      d.removed = d.removed.filter(function (i) { return i !== body.index; });
      return answer();
    }
    if (body.action === "remove-item") {
      var added = typeof body.index === "string" ? /^@([1-9][0-9]*)$/.exec(body.index) : null;
      if (typeof body.index === "string") {
        if (!added || !d.added.some(function (a) { return a.id === Number(added[1]); })) return tryRefuse("That item isn't on this page any more. Reload the page and try again.");
        if (visible <= tryHeld(list).min) return tryRefuse(tooFew, "few");
        d.added = d.added.filter(function (a) { return a.id !== Number(added[1]); });
        if (d.order) d.order = d.order.filter(function (r) { return r !== body.index; });
        settle();
        return answer();
      }
      if (typeof body.index !== "number" || body.index >= list.live) return tryRefuse("That item isn't on this page any more. Reload the page and try again.");
      if (d.removed.indexOf(body.index) >= 0) return tryRefuse("That " + one + " is already taken out.");
      if (visible <= tryHeld(list).min && !tryItemHidden(list, body.index)) return tryRefuse(tooFew, "few");
      /* What was on it, for Your changes: its own page may not be open then. */
      var out = itemOnIt(itemNode(list, body.index));
      out.part = sectionName(wrapOf(String(list.block)), String(list.block));
      d.says = d.says || {};
      d.says[body.index] = out;
      d.removed.push(body.index);
      d.removed.sort(function (a, b) { return a - b; });
      return answer();
    }
    return tryRefuse("That can't be done here.");
  }


  /* ---------- Undo and Redo, and the change list (build 9, F1 and F2): the same words and rules as the Worker's, in this tab ---------- */

  function tryLower(text) { return text.charAt(0).toLowerCase() + text.slice(1); }
  function tryUpper(text) { return text.charAt(0).toUpperCase() + text.slice(1); }
  function tryQuote(v) {
    var one = HLMarks.plainText(String(v)).replace(/\s+/g, " ").trim();
    return one.length > 50 ? one.slice(0, 49).replace(/\s+$/, "") + "…" : one;
  }
  /* The headline is the one at the top of a page; the heading of any other part is a section heading, as the Worker says it. */
  function tryNameOn(label, page, ptr) {
    var m = /^\/blocks\/([^\/]+)\//.exec(String(ptr));
    if (!m || String(label).toLowerCase() !== "headline" || String(page).charAt(0) !== "/") return label;
    var top = (T.lay[page] || []).filter(function (e) { return !e.removed; })[0];
    return m[1] === (top ? top.key : "0") ? label : "Section heading";
  }
  /* What an ask changed on this page, in one line: one thing as it is now, several by name. */
  function trySaidOf(changed) {
    if (changed.length !== 1) return HLSteps.changedLine(changed.map(function (c) { return tryNameOn(c.label, pagePath, c.pointer); }), tryWhere(pagePath));
    var one = changed[0];
    var name = tryUpper(tryNameOn(one.label, pagePath, one.pointer)) + (one.photo !== undefined || typeof one.value === "string" ? "" : " description");
    var are = /\b(?:words|lines|hours)$/i.test(name);
    var words1 = typeof one.value === "string" ? one.value : (one.value && one.value.alt) || "";
    return HLSteps.changedTo(name + " on " + tryWhere(pagePath) + (are ? " are" : " is") + (one.photo !== undefined ? " now your photo" + (one.photo ? " \u201c" + one.photo + "\u201d" : "") : words1 === "" ? " empty now" : " now \u201c" + tryQuote(words1) + "\u201d"));
  }
  /* "on Home", "of your post \u201cFresh bread\u201d". */
  function tryOnOrOf(target) { return target.indexOf("item:") === 0 ? "of " + tryLower(tryWhere(target)) : "on " + tryWhere(target); }
  /* An item by the words on it, as the Worker says it (HLNames.itemNamed); its file name is never shown. */
  function tryItemWord(kind) {
    if (kind === "catalog") return T.catFile ? T.catFile.settings.itemWord.singular : "piece";
    return (window.HLItems && window.HLItems.words[kind]) || "item";
  }
  function tryItemPhrase(key) { return HLNames.itemNamed(key.split("/")[0], tryItemWord(key.split("/")[0]), tryDocName(key)); }
  function tryPieceName(slug) { var p = T.catFile ? tryPiece({ pieces: T.catFile.pieces }, slug) : (T.cat[slug] || {}).added; return String((p && p.name) || (T.cat[slug] || {}).name || ""); }
  function tryHasPieces() { return [T.cat, T.pr.amounts, T.pr.exact].some(function (o) { return Object.keys(o || {}).length > 0; }); }
  function tryWhere(target) {
    if (target === BRAND_PAGE) return "Your brand";
    if (target === VOICE_PAGE) return "Your voice";
    if (target.indexOf("settings:") === 0) return "Your business details";
    if (target.charAt(0) !== "/") return tryUpper(tryItemPhrase(target.replace(/^item:/, "")));
    if (T.pages[target]) return T.pages[target].name;
    if (T.names[target]) return T.names[target];
    return target === "/" ? "Home" : tryUpper(target.split("/").pop().replace(/-/g, " "));
  }
  function tryIsDay(e, v) {
    var H = window.HLItems;
    return !!H && typeof v === "string" && /(?:\bdate|^ends)$/i.test(String(e.label)) && (H.isDay(v) || H.isDayAndTime(v));
  }
  function tryEditWords(kept) {
    var e = Object.assign({}, kept, { label: kept.item ? HLWords.byItsWords(String(kept.label), String(kept.item)) : tryNameOn(kept.label, kept.page, kept.pointer) });
    var v = e.value;
    if (/^\/blocks\/\d+\/hidden$/.test(String(e.pointer))) return (v === true ? "Hid " : "Showed again ") + e.label;
    if (TRY_HIDDEN.test(String(e.pointer))) return v === true ? "Hidden: " + e.label : "Shown again: " + e.label;
    if (HLWords.isEnding(String(e.label)) && (v === null || typeof v === "string")) return HLWords.endsRow(e.label, v, tryToday());
    if (tryIsDay(e, v)) return e.label + ": " + HLWhen.whenWords(v, tryToday());
    if (typeof v === "string") return v.trim() === "" ? e.label + ": removed" : e.label + ": " + tryQuote(v);
    if (v === null) return e.label + ": removed";
    if (v && typeof v === "object" && typeof v.src === "string") {
      var was = e.before || {};
      if (v.src !== was.src) return e.label + ": new photo" + (String(v.alt || "").trim() ? " (" + tryQuote(v.alt) + ")" : "");
      return v.alt !== was.alt ? e.label + " description: " + tryQuote(v.alt) : e.label + ": shows another part";
    }
    return e.label + ": changed";
  }
  /* Where a moved section goes back to: after the last original section that started before it, among the sections still there (1-based). */
  function tryBackPlace(list, e) {
    var place = 1;
    var kept = list.filter(function (x) { return !x.removed && x !== e; });
    kept.forEach(function (x, i) { if (!x.isNew && !e.isNew && x.from < e.from) place = i + 2; });
    return place;
  }
  /* The first words an added item shows, to tell two apart; "" for one with none, such as a photo. */
  function tryItemWords(parts, a) {
    var shows = "";
    for (var i = 0; i < a.fields.length; i++) {
      var f = a.fields[i];
      var e = T.edits[tryEditKey("/blocks/" + parts[1] + "/content" + f.pointer, parts[0])];
      var v = e ? e.value : f.value;
      if (f.kind === "text" && typeof v === "string" && v.trim() !== "") return ": " + tryQuote(v);
      if (f.kind === "image" && v && String(v.alt || "").trim()) shows = shows || ": " + tryQuote(v.alt);
    }
    return shows;
  }
  /* The words that were there, cut at 120 letters: a text's, or a photo's description when only that changed; undefined when no words changed. */
  function tryWas(e) {
    var photo = e.before && e.value && typeof e.before === "object" && typeof e.value === "object" && e.before.src === e.value.src;
    var old = photo ? e.before.alt : e.before;
    if (typeof old !== "string" || old === (photo ? e.value.alt : e.value)) return undefined;
    if (tryIsDay(e, old) || HLWords.isEnding(String(e.label))) return HLWhen.whenWords(old, tryToday());
    var one = HLMarks.plainText(old).replace(/\s+/g, " ").trim();
    return one === "" ? undefined : one.length > 120 ? one.slice(0, 119).trimEnd() + "…" : one;
  }
  /* A list item in a row of Your changes: its place and its words; with none, its place, its part and what its photo shows. */
  function tryTookOut(d, one, i) {
    var on = d.says && d.says[i];
    return !on ? one + " " + (i + 1) : on.words ? one + " " + (i + 1) + ": " + tryQuote(on.words) : HLNames.byItsPlace(one, i + 1, on.part, on.shows);
  }
  function tryFileNames(views) {
    return HLNames.partNames(views.filter(function (v) { return !v.isNew; }).sort(function (a, b) { return Number(a.key) - Number(b.key); }).map(function (v) { return Object.assign({}, v, { removed: false }); }));
  }
  /* The same for a step of Undo: as the page stood before it. */
  function tryNamesWas(was, path) {
    var now = T.lay;
    if (!was.lay || !was.lay[path]) return tryFileNames(tryEntries(path));
    T.lay = was.lay;
    try { return HLNames.partNames(tryEntries(path)); } finally { T.lay = now; }
  }
  /* A list item for Undo, by what is on it; the page still shows it as it stood before the step. */
  function tryItemNamed(page, block, pointer, ref) {
    var list = page === pagePath ? ((st && st.lists) || []).filter(function (l) { return String(l.block) === String(block) && l.pointer === pointer; })[0] : null;
    return list && itemNode(list, ref) ? itemCalled(list, ref) : null;
  }
  function tryRows() {
    var rows = [];
    var add = function (row) {
      row.at = T.stamps[row.id] || 0;
      rows.push(row);
    };
    /* Where each change shows: the live site's sections as the build knew them, then what this tab added to this page. */
    var at = Object.assign({}, T.shows);
    (T.lay[pagePath] || []).forEach(function (e) { if (!e.removed && !e.fileHidden && !at[e.type]) at[e.type] = { page: pagePath, key: e.key }; });
    var place = function (target, ptr) { return HLShows.showsWhere(target, ptr, at, T.hours === true); };
    var lookCovered = {};
    if (T.look) LOOK_POINTERS.forEach(function (ptr) {
      var e = T.edits[tryEditKey(ptr, BRAND_PAGE)];
      if (e && e.value === T.look.values[ptr]) lookCovered[e.page + "|" + e.pointer] = true;
    });
    Object.keys(T.edits).forEach(function (k) {
      var e = T.edits[k];
      if (lookCovered[k]) return;
      var list = T.lay[e.page];
      var m = /^\/blocks\/(@[a-z0-9]+|\d+)\//.exec(String(e.pointer));
      var gone = false;
      if (list && m) list.forEach(function (x) { if (x.key === m[1] && x.removed) gone = true; });
      if (gone || tryItemGone(e)) return;
      var onPage = e.page.charAt(0) === "/";
      var shows = place(e.page, e.pointer);
      var ends = HLWords.isEnding(String(e.label)) && typeof e.value === "string" ? HLWords.endsNote(e.value, tryToday(), comesDownAlone()) : undefined;
      add({ id: "e:" + e.page + "|" + e.pointer, was: tryWas(e), text: tryEditWords(e), where: tryWhere(e.page), href: shows.href, near: shows.near, note: ends || shows.note, target: onPage ? e.pointer : e.page + e.pointer, back: { route: "revert", body: { page: e.page, pointer: e.pointer } } });
    });
    if (T.look && Object.keys(lookCovered).length > 0) add({ id: "look", text: "Look: " + T.look.name, where: "Your brand", href: null, target: null, note: "Shows on every page.", back: { route: "revert", body: { page: BRAND_PAGE, pointer: "/look" } } });
    T.order.forEach(function (path) { add({ id: "p:" + path, text: "New page: " + T.pages[path].name, where: T.pages[path].name, href: path, near: "page", target: null, back: { route: "page/drop", body: { path: path } } }); });
    Object.keys(T.lay).forEach(function (path) {
      if (T.pages[path]) return;
      var list = T.lay[path];
      var views = tryEntries(path);
      /* The page's own parts as its file has them: which one a row means, where two have one heading. */
      var names = tryFileNames(views);
      views.forEach(function (v, i) {
        var e = list[i];
        var base = { id: "s:" + path + "|" + e.key, where: tryWhere(path), href: path };
        if (v.isNew) {
          if (!v.removed) add(Object.assign(base, { text: "Added " + (e.copyOf ? "a copy of " : "") + partWords(v.heading), target: "section:" + e.key, back: { route: "layout", body: { page: path, action: "remove", block: e.key } } }));
        } else if (v.removed) add(Object.assign(base, { text: "Removed " + partWords(v.heading, names.get(v.key)), target: "section:" + e.key, back: { route: "layout", body: { page: path, action: "restore", block: e.key } } }));
        else if (v.moved) add(Object.assign(base, { text: "Moved " + partWords(v.heading, names.get(v.key)), target: "section:" + e.key, back: { route: "layout", body: { page: path, action: "move", block: e.key, to: tryBackPlace(list, e) } } }));
      });
    });
    Object.keys(T.items).forEach(function (k) {
      var parts = k.split("|");
      var d = T.items[k];
      var base = { where: tryWhere(parts[0]), href: parts[0], target: "section:" + parts[1] };
      var blockGone = false;
      (T.lay[parts[0]] || []).forEach(function (x) { if (x.key === parts[1] && x.removed) blockGone = true; });
      if (blockGone) return;
      var one = tryLower(d.word || "Item");
      d.removed.forEach(function (i) { add(Object.assign({}, base, { id: "l:" + k + "|r" + i, text: "Took out " + tryTookOut(d, one, i), back: { route: "layout", body: { page: parts[0], action: "restore-item", block: Number(parts[1]), list: parts[2], index: i } } })); });
      d.added.forEach(function (a) { add(Object.assign({}, base, { id: "l:" + k + "|a" + a.id, text: "Added " + one + tryItemWords(parts, a), back: { route: "layout", body: { page: parts[0], action: "remove-item", block: Number(parts[1]), list: parts[2], index: "@" + a.id } } })); });
      if (tryMoveCount(d) > 0) add(Object.assign({}, base, { id: "l:" + k + "|o", text: "Reordered the " + one + "s", back: { route: "layout", body: { page: parts[0], action: "reset-order", block: Number(parts[1]), list: parts[2] } } }));
    });
    Object.keys(T.dx).forEach(function (k) {
      var kind = k.split("/")[0];
      var word = (window.HLItems && window.HLItems.words[kind]) || "item";
      var d = T.dx[k];
      var name = tryDocName(k);
      var base = Object.assign({ id: "i:" + k, where: tryUpper(kind), target: "item:" + k }, place("item:" + k, ""));
      if (d.added) add(Object.assign(base, { text: "Added " + word + (name ? ": " + name : ""), back: { route: "layout", body: { page: "/", action: "remove-doc", item: k } } }));
      else add(Object.assign(base, { text: "Took out " + word + (name ? ": " + name : ""), back: { route: "layout", body: { page: "/", action: "restore-doc", item: k } } }));
    });
    Object.keys(T.pr.table).forEach(function (k) { add({ id: "pr:" + k, text: "Prices: " + (TRY_PRICES[k] || "changed"), where: "Catalog", href: CAT_PAGE, near: "catalog", target: null, back: null }); });
    ["amounts", "exact"].forEach(function (kind) { Object.keys(T.pr[kind]).forEach(function (slug) { add({ id: "pr:" + kind + ":" + slug, text: "Prices: " + (tryPieceName(slug) || "one " + tryItemWord("catalog")), where: "Catalog", href: CAT_PAGE, near: "catalog", target: "item:catalog/" + slug, back: null }); }); });
    Object.keys(T.cat).forEach(function (slug) { add({ id: "c:" + slug, text: tryCatRowText(slug), where: "Catalog", href: CAT_PAGE, near: "catalog", target: "item:catalog/" + slug, back: null }); });
    return rows.reverse().sort(function (a, b) { return b.at - a.at; });
  }
  var TRY_PRICES = { groups: "options", rounding: "rounding", spread: "spread", perPerson: "per-person fee", note: "estimate note" };
  /* What an item is called: the words it has on the site, else those of its mark on the page; "" when nothing is known. Never its file name. */
  function tryDocName(key) {
    if (key.indexOf("catalog/") === 0) return tryPieceName(key.slice("catalog/".length));
    var held = T.dx[key] && T.dx[key].added;
    if (held) return String(held.name || held.title || "");
    var doc = tryDocFor(T.docList || [], "item:" + key);
    var own = ((doc && doc.fields) || []).filter(function (f) { return (f.pointer === "/name" || f.pointer === "/title") && f.value; })[0];
    if (own) return String(own.value);
    var node = document.querySelector('[data-hl-doc="item:' + key + '"]');
    var field = node ? node.querySelector("[data-hl-f]") : null;
    var text = field ? String(field.textContent || "").trim() : "";
    return text.slice(0, 60);
  }
  function tryLabels() {
    var u = T.hist.undo.length ? T.hist.undo[T.hist.undo.length - 1].label : null;
    var r = T.hist.redo.length ? T.hist.redo[T.hist.redo.length - 1].label : null;
    var at = T.hist.undo.length ? T.hist.undo[T.hist.undo.length - 1].at : null;
    return { undo: u, redo: r, undoAt: at || null };
  }
  function trySnap() {
    return JSON.stringify({ edits: T.edits, lay: T.lay, pages: T.pages, order: T.order, nextId: T.nextId, items: T.items, dx: T.dx, cat: T.cat, pr: T.pr, look: T.look, lastAsk: T.lastAsk, stamps: T.stamps });
  }
  /* What Undo puts back: everything but the stamps (only for ordering the list). */
  function tryContent(snap) {
    var d = JSON.parse(snap);
    delete d.stamps;
    return JSON.stringify(d);
  }
  /* A step's draft comes back through the same checks the saved draft has (tryAdopt), so a step changed in storage cannot bring in what a save would refuse. */
  function tryRestore(snap) {
    var d = JSON.parse(snap);
    T.edits = {};
    T.lay = {};
    T.pages = {};
    T.order = [];
    T.items = {};
    T.dx = {};
    T.cat = {};
    T.pr = { table: {}, amounts: {}, exact: {} };
    T.stamps = {};
    T.look = null;
    tryAdopt(d);
    T.lastAsk = d.lastAsk && typeof d.lastAsk === "object" && Array.isArray(d.lastAsk.items) ? d.lastAsk : null;
  }
  function tryRowTexts() {
    var out = {};
    tryRows().forEach(function (row) { out[row.id] = row.text; });
    return out;
  }
  function tryLabelFor(name, body, res, before, changes) {
    var b = body || {};
    var page = typeof b.page === "string" ? b.page : pagePath;
    var where = tryWhere(page);
    var was = JSON.parse(before);
    var edit = function (ptr) { var k = tryEditKey(ptr, page); return T.edits[k] || (was.edits && was.edits[k]) || null; };
    if (name === "draft" && Array.isArray(b.targets)) {
      var cutEvery = function (t) { var one = HLMarks.plainText(String(t)).replace(/\s+/g, " ").trim(); return one.length > 24 ? one.slice(0, 23).trimEnd() + "\u2026" : one; };
      return "everywhere: " + cutEvery(b.was) + " \u2192 " + cutEvery(b.value);
    }
    if (name === "catalog/save" && typeof b.ask === "string" && b.ask) return HLSteps.askStepLabel(changes, res && res.label ? res.label : "prices");
    if (name === "catalog/save") return "changed " + (res && res.label ? res.label : "prices");
    if (name === "catalog/new" || name === "catalog/status") return ((name === "catalog/new" ? "added " : b.status === "archived" ? "hid " : "showed ") + (res && res.word ? res.word : "piece") + " " + ((res && res.name) || "")).trim();
    if ((name === "draft" || name === "revert") && /^item:catalog\//.test(page)) {
      var ptrWords = { "/name": "name", "/description": "description", "/photos": "photos", "/filters": "filters", "/available": b.value === false ? "marked not available" : "marked available" };
      return (name === "revert" ? "took back " : "changed ") + (ptrWords[String(b.pointer)] || "words") + " of " + tryItemPhrase(page.replace(/^item:/, ""));
    }
    if (name === "draft" || name === "revert") {
      if (page === BRAND_PAGE && b.pointer === "/look") return name === "revert" ? "took back look " + (was.look ? was.look.name : "") : "look " + (T.look ? T.look.name : "");
      var e = edit(String(b.pointer)) || (b.pointer === "/start" ? edit("/end") : null);
      var label = tryLower(e ? tryNameOn(e.label, page, String(b.pointer)) : "text");
      var lead = name === "revert" ? "took back " : "";
      var hidden = TRY_HIDDEN.exec(String(b.pointer));
      var item = hidden && hidden[3] !== undefined ? tryItemNamed(page, hidden[1], hidden[2], Number(hidden[3])) : null;
      if (res && res.hid && item) res.hid = item;
      if (res && res.hid) return b.value === true ? "hid " + res.hid + " on " + where : "showed " + res.hid + " again on " + where;
      if (res && res.design) return "design of " + res.design + " on " + where;
      if (res && res.out) return "took out a button on " + where;
      if (TRY_HIDDEN.test(String(b.pointer))) {
        var shownLabel = item || (e ? e.label : "section");
        if (name === "revert") return "took back " + (e && e.value === true ? "hiding " + shownLabel : "showing " + shownLabel + " again") + " on " + where;
        return b.value === true ? "hid " + shownLabel + " on " + where : "showed " + shownLabel + " again on " + where;
      }
      if (page === BRAND_PAGE) return lead + "your " + label;
      if (page.indexOf("settings:") === 0) return name === "revert" ? "took back " + (page === VOICE_PAGE ? "your voice" : "your " + label) : (page === VOICE_PAGE ? "your voice" : "your business details");
      return lead + label + " " + tryOnOrOf(page);
    }
    if (name === "layout") {
      if (b.action === "add-doc" || b.action === "duplicate-doc" || b.action === "change-doc" || b.action === "remove-doc" || b.action === "restore-doc") {
        var dword = (window.HLItems && window.HLItems.words[String(b.kind || String(b.item || b.key || "").split("/")[0])]) || "item";
        var dkey = String((res && res.item) || b.item || b.key || "");
        var left = was.dx && was.dx[dkey] && was.dx[dkey].added;
        var dname = tryDocName(dkey);
        if (!T.dx[dkey] && left) dname = String(left.name || left.title || "");
        return ({ "add-doc": "added ", "change-doc": "changed ", "duplicate-doc": "duplicated ", "remove-doc": "took out ", "restore-doc": "put back " }[b.action] + dword + (b.action === "change-doc" ? ": " : " ") + dname).trim();
      }
      var one = tryLower((res && res.list && res.list.itemWord) || "Item");
      var which = tryItemNamed(page, b.block, b.list, b.index) || (typeof b.index === "number" ? one + " " + (b.index + 1) : "the new " + one);
      if (b.action === "add-item") return "added " + withA(one) + " on " + where;
      if (b.action === "duplicate-item") return "duplicated " + which + " on " + where;
      if (b.action === "remove-item") return "took out " + which + " on " + where;
      if (b.action === "restore-item") return "put back " + which + " on " + where;
      if (b.action === "move-item") return "moved " + which + " " + (b.direction === "up" ? "up" : "down") + " on " + where;
      if (b.action === "reset-order") return "put the " + one + "s back in order on " + where;
      var entries = res && res.layout ? res.layout.entries : [];
      var key = b.action === "add" || b.action === "duplicate" ? res.id : b.block;
      var title = partWords(b.action === "remove" && res && res.was || "");
      var names = b.action === "add" || b.action === "duplicate" ? new Map() : tryNamesWas(was, page);
      if (b.action === "remove" && res && res.was) title = partWords(res.was, names.get(key));
      entries.forEach(function (x) { if (x.key === key) title = partWords(x.heading, names.get(key)); });
      if (b.action === "add") return "added " + title + " on " + where;
      if (b.action === "duplicate") return "duplicated " + title + " on " + where;
      if (b.action === "remove") return "removed " + title + " from " + where;
      if (b.action === "restore") return "put back " + title + " on " + where;
      return "moved " + title + (b.direction === "up" ? " up" : b.direction === "down" ? " down" : " on " + where);
    }
    if (name === "page") return "new page " + String(b.name || "").trim();
    if (name === "page/drop") return "took back new page" + (was.pages && was.pages[b.path] ? " " + was.pages[b.path].name : "");
    if (name === "ask") {
      /* The same words as the Worker's: the one change by name, or how many. */
      var one = res && Array.isArray(res.changed) ? res.changed[0] : b.sample && b.sample[0];
      var changedOne = changes === 1 && one ? edit(String(one.pointer)) : null;
      return HLSteps.askStepLabel(changes, changedOne ? tryLower(tryNameOn(changedOne.label, page, String(one.pointer))) + " on " + where : "");
    }
    return "took back the AI's last change";
  }
  var TRY_TRACKED = { draft: 1, layout: 1, page: 1, "page/drop": 1, revert: 1, ask: 1, "ask/drop": 1, "catalog/new": 1, "catalog/status": 1, "catalog/save": 1 };
  /* One step for a change that really changed the draft; an ask, whatever it changes, is one. */
  function tryPush(before, beforeRows, name, body, res) {
    if (tryContent(before) === tryContent(trySnap())) return;
    var now = tryRowTexts();
    var stamps = {};
    var top = 0;
    Object.keys(T.stamps).forEach(function (k) { if (T.stamps[k] > top) top = T.stamps[k]; });
    var at = Math.max(Date.now(), top) + 1;
    Object.keys(now).forEach(function (id) { stamps[id] = beforeRows[id] === now[id] ? (T.stamps[id] || 0) : at; });
    T.stamps = stamps;
    var ids = Object.keys(now).filter(function (id) { return beforeRows[id] !== now[id]; }).length + Object.keys(beforeRows).filter(function (id) { return !(id in now); }).length;
    T.hist.undo.push({ label: tryLabelFor(name, body, res, before, ids).slice(0, 120), page: typeof (body && body.page) === "string" ? body.page : pagePath, at: String(at), snap: before });
    T.hist.undo = T.hist.undo.slice(-40);
    T.hist.redo = [];
  }
  function tryHistory(action) {
    if (action !== "undo" && action !== "redo") return tryRefuse("Say whether to undo or redo.");
    var from = action === "undo" ? T.hist.undo : T.hist.redo;
    var to = action === "undo" ? T.hist.redo : T.hist.undo;
    var step = from[from.length - 1];
    if (!step) return tryRefuse(action === "undo" ? "There is nothing to undo." : "There is nothing to redo.");
    from.pop();
    to.push({ label: step.label, page: step.page, at: step.at, snap: trySnap() });
    while (to.length > 40) to.shift();
    tryRestore(step.snap);
    return { ok: true, count: tryCount(), label: step.label, history: tryLabels() };
  }

  /* ---------- the example catalog (/_try-it/catalog.json): pieces are edited in this tab only, with the same plain rules as the owner's editor ---------- */

  /* The example catalog stands on a page of its own. */
  var CAT_PAGE = "/blocks/catalog";
  var CAT_PRICE_MAX = 9999999;
  var CAT_PHOTOS_MAX = 6;
  function tryCatalog() {
    if (T.catLoading) return T.catLoading;
    T.catLoading = fetch("/_try-it/catalog.json", { credentials: "same-origin", headers: { accept: "application/json" } }).then(function (response) {
      return response.ok ? response.json() : null;
    }).then(function (file) {
      T.catFile = file && file.settings && file.pricing && file.pieces && typeof file.pieces === "object" ? file : null;
      return T.catFile;
    }).catch(function () { return null; });
    return T.catLoading;
  }
  function tryCatSlugs(file) {
    var out = Object.keys(file.pieces);
    Object.keys(T.cat).forEach(function (slug) { if (T.cat[slug].added && out.indexOf(slug) < 0) out.push(slug); });
    return out;
  }
  /* A piece as the draft leaves it: its file, with this tab's changes on top. */
  function tryPiece(file, slug) {
    var change = T.cat[slug] || {};
    var base = change.added || file.pieces[slug];
    if (!base) return null;
    var out = Object.assign({}, base);
    ["name", "description", "photos", "filters", "price", "options"].forEach(function (k) { if (change[k] !== undefined) out[k] = change[k]; });
    if (change.available === false) out.available = false;
    else if (change.available === null) delete out.available;
    if (change.status) out.status = change.status;
    return out;
  }
  function tryCatShown(piece, table, slug) {
    if (!window.HLCatalog) return "";
    try {
      var options = Array.isArray(piece.options) ? piece.options : [];
      return window.HLCatalog.shownPrice({ price: piece.price, options: options, perPerson: piece.perPerson === true }, table, slug);
    } catch (e) { return ""; }
  }
  function tryCatList(file) {
    var live = [];
    var rest = [];
    tryCatSlugs(file).forEach(function (slug, at) {
      var piece = tryPiece(file, slug);
      if (!piece) return;
      var first = Array.isArray(piece.photos) && piece.photos[0] ? piece.photos[0] : null;
      var row = { slug: slug, name: piece.name, status: piece.status === "archived" ? "archived" : piece.status === "draft" ? "draft" : "live", available: piece.available !== false, cover: first ? { src: first.src, alt: first.alt } : null, price: tryCatShown(piece, tryPricing(file), slug), options: Array.isArray(piece.options) ? piece.options : [] };
      if (row.status === "live") live.push({ row: row, order: typeof piece.order === "number" ? piece.order : 0 });
      else rest.push({ row: row, at: at });
    });
    live.sort(function (a, b) { return a.order - b.order; });
    rest.sort(function (a, b) { return b.at - a.at; });
    return { ok: true, pricing: tryPricing(file), step: 1, words: { unavailable: window.HLCatalog ? window.HLCatalog.words.unavailableTag : "" }, itemWord: file.settings.itemWord, filters: file.settings.filters, pieces: live.map(function (x) { return x.row; }).concat(rest.map(function (x) { return x.row; })) };
  }
  /* The option groups a piece has amounts or exact prices for. */
  function tryPriced(table, slug) {
    var out = [];
    table.groups.forEach(function (g) {
      if ((table.amounts && table.amounts[slug] && table.amounts[slug][g.id]) || (table.exact && table.exact[slug] && table.exact[slug][g.id])) out.push(g.id);
    });
    return out;
  }
  /* The option groups ids a piece's change names: a list of 0 to 4 groups the table has, or null when it is not one. */
  function tryOptionList(table, v) {
    if (!Array.isArray(v) || v.length > 4) return null;
    var seen = [];
    var good = v.every(function (id) { var ok = typeof id === "string" && seen.indexOf(id) < 0 && table.groups.some(function (g) { return g.id === id; }); seen.push(id); return ok; });
    return good ? v : null;
  }
  /* The document the sheet's Piece screen reads (the same shape the Worker gives a catalog piece). */
  function tryCatDoc(file, slug) {
    var piece = tryPiece(file, slug);
    if (!piece) return null;
    return {
      key: "item:catalog/" + slug,
      fields: [
        { pointer: "/name", kind: "text", label: "Name", word: "Name", max: 80, min: 1, required: true, value: piece.name },
        { pointer: "/description", kind: "text", label: "Description", word: "Description", max: 600, min: 1, required: true, value: piece.description }
      ],
      piece: { status: piece.status === "archived" ? "archived" : piece.status === "draft" ? "draft" : "live", available: piece.available !== false, photos: Array.isArray(piece.photos) ? piece.photos : [], filters: piece.filters && typeof piece.filters === "object" ? piece.filters : {}, price: piece.price === undefined ? null : piece.price, options: Array.isArray(piece.options) ? piece.options : [], priced: tryPriced(tryPricing(file), slug), shown: tryCatShown(piece, tryPricing(file), slug) }
    };
  }
  /* Keeps one change to a piece, or drops it when it puts the original back. */
  function tryCatKeep(file, slug, key, value) {
    var change = T.cat[slug] || {};
    change[key] = value;
    T.cat[slug] = change;
    var base = change.added || file.pieces[slug] || {};
    var same;
    if (key === "available") same = value === false ? base.available === false : base.available !== false;
    else if (key === "status") same = value === (base.status || "live");
    else if (key === "options") same = JSON.stringify(Array.isArray(base.options) ? base.options : []) === JSON.stringify(value);
    else same = JSON.stringify(base[key] === undefined ? (key === "filters" ? {} : null) : base[key]) === JSON.stringify(value);
    if (same) delete change[key];
    if (!change.added && Object.keys(change).length === 0) delete T.cat[slug];
  }
  function tryCatPhotoKnown(file, slug, src) {
    if (src.indexOf("upload:") === 0) return Object.prototype.hasOwnProperty.call(T.photos, src.slice(7));
    var found = false;
    var piece = tryPiece(file, slug);
    (piece && Array.isArray(piece.photos) ? piece.photos : []).forEach(function (p) { if (p.src === src) found = true; });
    Object.keys(file.pieces).forEach(function (k) { (file.pieces[k].photos || []).forEach(function (p) { if (p.src === src) found = true; }); });
    return found;
  }
  function tryCatPhotos(file, slug, value) {
    if (!Array.isArray(value) || value.length < 1 || value.length > CAT_PHOTOS_MAX) return { problems: ["A piece needs 1 to " + CAT_PHOTOS_MAX + " photos."] };
    var out = [];
    var seen = {};
    for (var i = 0; i < value.length; i++) {
      var ph = value[i];
      if (!ph || typeof ph !== "object" || typeof ph.src !== "string" || !tryCatPhotoKnown(file, slug, ph.src)) return { problems: ["A photo has to be one already on your site or one you uploaded."] };
      if (seen[ph.src]) return { problems: ["The same photo is in the list twice."] };
      seen[ph.src] = true;
      var alt = typeof ph.alt === "string" ? ph.alt.trim() : "";
      if (alt === "" || BREAK.test(alt)) return { problems: ["Each photo needs a few words saying what it shows."] };
      if (alt.length > BOOT.altMax) return { problems: ["A photo's description can be at most " + BOOT.altMax + " characters."] };
      var kept = { src: ph.src, alt: alt };
      if (typeof ph.focus === "string" && FOCUS.some(function (pair) { return pair[0] === ph.focus; })) kept.focus = ph.focus;
      out.push(kept);
    }
    return { value: out };
  }
  function tryCatFilters(file, value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return { problems: ["Filters take a list of values for each filter."] };
    var out = {};
    var ids = Object.keys(value);
    for (var i = 0; i < ids.length; i++) {
      var filter = null;
      file.settings.filters.forEach(function (f) { if (f.id === ids[i]) filter = f; });
      if (!filter) return { problems: ['This site has no filter called "' + ids[i] + '".'] };
      var chosen = value[ids[i]];
      if (!Array.isArray(chosen) || chosen.some(function (c) { return typeof c !== "string"; })) return { problems: [filter.name + " takes a list of its values."] };
      var uniq = chosen.filter(function (c, at) { return chosen.indexOf(c) === at; });
      for (var j = 0; j < uniq.length; j++) {
        if (!filter.values.some(function (v) { return v.id === uniq[j]; })) return { problems: ['"' + uniq[j] + "\" isn't one of the " + filter.name + " values."] };
      }
      if (uniq.length > 6) return { problems: ["A piece can have at most 6 " + filter.name + " values."] };
      if (uniq.length > 0) out[ids[i]] = uniq;
    }
    return { value: out };
  }
  function tryCatText(pointer, value) {
    var label = pointer === "/name" ? "Name" : "Description";
    var max = pointer === "/name" ? 80 : 600;
    if (typeof value !== "string" || BREAK.test(value)) return { problems: [label + " has to be on one line."] };
    var v = value.trim();
    if (v.length < 1 || v.length > max) return { problems: [label + " needs 1 to " + max + " characters. It has " + v.length + "."] };
    return { value: v };
  }
  function tryCatSave(file, body) {
    var slug = String(body.page).replace(/^item:catalog\//, "");
    if (!file || !tryPiece(file, slug)) return tryRefuse("There is no piece at that address.");
    var pointer = body.pointer;
    var checked;
    if (pointer === "/name" || pointer === "/description") checked = tryCatText(pointer, body.value);
    else if (pointer === "/photos") checked = tryCatPhotos(file, slug, body.value);
    else if (pointer === "/filters") checked = tryCatFilters(file, body.value);
    else if (pointer === "/available") checked = body.value === false || body.value === null ? { value: body.value } : { problems: ["A piece is either available or marked not available right now."] };
    else return tryRefuse("That can't be changed on this page.");
    if (checked.problems) return tryRefuse(checked.problems);
    tryCatKeep(file, slug, pointer.slice(1), checked.value);
    return { ok: true, count: tryCount() };
  }
  function tryCatSlug(name, taken) {
    var base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "") || "piece";
    var slug = base;
    for (var n = 2; taken.indexOf(slug) >= 0; n++) slug = base + "-" + n;
    return slug;
  }
  function tryCatNew(file, body) {
    if (!file) return tryRefuse(HLLimits.CANT.old);
    var b = body || {};
    var problems = [];
    var name = typeof b.name === "string" ? b.name.replace(/[\r\n\u2028\u2029]+/g, " ").trim() : "";
    if (name.length < 1 || name.length > 80) problems.push("Give the piece a name of 1 to 80 characters.");
    var description = typeof b.description === "string" ? b.description.trim() : "";
    if (description.length < 1 || description.length > 600) problems.push("Describe the piece in 1 to 600 characters.");
    var photos = tryCatPhotos(file, "", [b.photo]);
    if (photos.problems) problems.push(photos.problems[0]);
    var price = null;
    if (b.price === "ask") price = "ask";
    else if (b.price && typeof b.price === "object" && Number.isInteger(b.price.low) && Number.isInteger(b.price.high) && b.price.low >= 0 && b.price.high <= CAT_PRICE_MAX && b.price.low <= b.price.high) price = { low: b.price.low, high: b.price.high };
    else problems.push('A price takes a low and a high amount in whole numbers (the low not above the high), or "Price on request".');
    var filters = b.filters === undefined ? { value: {} } : tryCatFilters(file, b.filters);
    if (filters.problems) problems.push(filters.problems[0]);
    var options = [];
    if (b.options !== undefined) {
      options = tryOptionList(tryPricing(file), b.options);
      if (!options) { problems.push("Choose up to 4 of the option groups in the price table."); options = []; }
    }
    if (problems.length > 0) return tryRefuse(problems);
    var slugs = tryCatSlugs(file);
    var top = 0;
    slugs.forEach(function (s) { var p = tryPiece(file, s); if (p && typeof p.order === "number" && p.order > top) top = p.order; });
    var slug = tryCatSlug(name, slugs);
    var item = { status: "draft", name: name, photos: photos.value, description: description, price: price, order: Math.min(top + 1, 9999) };
    if (Object.keys(filters.value).length > 0) item.filters = filters.value;
    if (options.length > 0) item.options = options;
    T.cat[slug] = { added: item };
    return { ok: true, count: tryCount(), slug: slug, word: file.settings.itemWord.singular, name: name };
  }
  function tryCatStatus(file, body) {
    var b = body || {};
    var slug = String(b.slug || "");
    if (!file || !tryPiece(file, slug)) return tryRefuse("There is no piece at that address.");
    if (b.status !== "live" && b.status !== "archived") return tryRefuse("A piece is either on the site or hidden.");
    tryCatKeep(file, slug, "status", b.status);
    return { ok: true, count: tryCount(), slug: slug, status: b.status, word: file.settings.itemWord.singular, name: tryPiece(file, slug).name };
  }
  /* A piece's change in the list of changes. */
  function tryCatRowText(slug) {
    var c = T.cat[slug];
    if (c.added) return "Added " + (c.added.name || "a " + tryItemWord("catalog")) + " as a draft";
    var parts = [];
    if (c.name !== undefined) parts.push("name");
    if (c.description !== undefined) parts.push("description");
    if (c.photos !== undefined) parts.push("photos");
    if (c.price !== undefined) parts.push("price");
    if (c.options !== undefined) parts.push("option groups");
    if (c.filters !== undefined) parts.push("filters");
    if (c.available !== undefined) parts.push(c.available === false ? "marked not available" : "marked available");
    if (c.status !== undefined) parts.push(c.status === "archived" ? "hidden" : "shown");
    var name = tryPieceName(slug);
    return (name || tryUpper(tryItemWord("catalog"))) + ": " + parts.join(", ");
  }

  /* ---------- prices in the demo: the same plain checks and the one price function, nothing saved ---------- */

  var PR_KEYS = ["groups", "rounding", "spread", "perPerson", "note"];
  var PR_ROUNDING = [1, 5, 10, 25, 50, 100, 500, 1000];
  function tryEqual(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function tryTable(file, pr) {
    var t = JSON.parse(JSON.stringify(file.pricing));
    Object.keys(pr.table).forEach(function (k) { t[k] = pr.table[k]; });
    ["amounts", "exact"].forEach(function (kind) {
      Object.keys(pr[kind]).forEach(function (slug) {
        t[kind] = t[kind] || {};
        if (pr[kind][slug] === null) delete t[kind][slug];
        else t[kind][slug] = pr[kind][slug];
      });
    });
    return t;
  }
  function tryPricing(file) { return tryTable(file, T.pr); }
  /* The piece as the draft leaves it, with a price a check is trying on top. */
  function tryPieceWith(file, slug, over, opts) {
    var piece = tryPiece(file, slug);
    if (piece && over && Object.prototype.hasOwnProperty.call(over, slug)) piece = Object.assign({}, piece, { price: over[slug] });
    if (piece && opts && Object.prototype.hasOwnProperty.call(opts, slug)) piece = Object.assign({}, piece, { options: opts[slug] });
    return piece;
  }
  function tryRangeText(piece, table, slug, selection) {
    var H = window.HLCatalog;
    var priced = H.priceRange({ price: piece.price, options: Array.isArray(piece.options) ? piece.options : [], perPerson: piece.perPerson === true }, table, selection, slug);
    return priced.ok ? H.formatRange(priced.result, table.currency, H.words) : "not offered";
  }
  /* The pieces whose estimate changes between two tables, as the Worker's check lists them (one line each). */
  function tryImpact(file, over, tableA, tableB, opts) {
    var lines = [];
    var total = 0;
    tryCatSlugs(file).forEach(function (slug) {
      var pieceA = tryPiece(file, slug);
      var pieceB = tryPieceWith(file, slug, over, opts);
      if (!pieceA || !pieceB) return;
      var first = Array.isArray(pieceB.options) && pieceB.options.length ? pieceB.options[0] : null;
      var group = null;
      tableB.groups.forEach(function (g) { if (g.id === first) group = g; });
      var choices = group ? group.choices : [null];
      var done = false;
      choices.forEach(function (c) {
        if (done) return;
        var sel = c ? { options: (function () { var o = {}; o[group.id] = c.id; return o; })() } : {};
        var was = tryRangeText(pieceA, tableA, slug, sel);
        var now = tryRangeText(pieceB, tableB, slug, sel);
        if (was !== now) {
          done = true;
          total += 1;
          lines.push({ name: pieceB.name, choice: c ? c.label : "no options", was: was, now: now });
        }
      });
    });
    return { total: total, lines: lines.slice(0, 12), more: Math.max(0, lines.length - 12) };
  }
  function tryWhole(n, max) { return typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= max; }
  /* Applies a check's edits to copies of the tab's changes; answers the problems in plain words, or the new state. */
  function tryPriceApply(file, edits) {
    var problems = [];
    var pr = JSON.parse(JSON.stringify(T.pr));
    var over = {};
    var opts = {};
    var table = tryTable(file, pr);
    (Array.isArray(edits) ? edits : []).forEach(function (e) {
      var om = e && typeof e.page === "string" && e.pointer === "/options" ? /^item:catalog\/([a-z0-9-]+)$/.exec(e.page) : null;
      if (!om) return;
      var list = tryOptionList(table, e.value);
      if (!list || !tryPiece(file, om[1])) problems.push("Choose up to 4 of the option groups in the price table.");
      else opts[om[1]] = list;
    });
    (Array.isArray(edits) ? edits : []).forEach(function (e) {
      if (e && e.pointer === "/options" && typeof e.page === "string" && /^item:catalog\/[a-z0-9-]+$/.test(e.page)) return;
      if (!e || typeof e.page !== "string" || typeof e.pointer !== "string") { problems.push("Only prices can be changed here."); return; }
      var m = /^item:catalog\/([a-z0-9-]+)$/.exec(e.page);
      if (m && e.pointer === "/price") {
        var v = e.value;
        var ok = v === "ask" || (v && typeof v === "object" && tryWhole(v.low, 9999999) && tryWhole(v.high, 9999999) && v.low <= v.high);
        if (!ok || !tryPiece(file, m[1])) problems.push('A price takes a low and a high amount in whole numbers (the low not above the high), or "Price on request".');
        else over[m[1]] = v === "ask" ? "ask" : { low: v.low, high: v.high };
        return;
      }
      if (e.page !== "settings:pricing") { problems.push("Only prices can be changed here."); return; }
      var v2 = e.value;
      if (PR_KEYS.indexOf(e.pointer.slice(1)) >= 0) {
        var key = e.pointer.slice(1);
        if (key === "rounding" && PR_ROUNDING.indexOf(v2) < 0) problems.push("Estimates round to 1, 5, 10, 25, 50, 100, 500 or 1,000.");
        else if (key === "spread" && !(typeof v2 === "number" && v2 >= 0 && v2 <= 50)) problems.push("Spread needs a number from 0 to 50.");
        else if (key === "note" && !(typeof v2 === "string" && v2.trim().length >= 1 && v2.length <= 160)) problems.push("The note needs 1 to 160 characters.");
        else if (key === "perPerson" && v2 !== null && !(v2 && tryWhole(v2.min, 99) && tryWhole(v2.max, 99) && v2.min <= v2.max && typeof v2.amount === "number" && v2.amount >= 0)) problems.push("The per-person fee needs an amount, and a fewest that is not above the most.");
        else if (key === "groups") {
          var good = Array.isArray(v2) && v2.length === table.groups.length;
          if (good) v2.forEach(function (g, gi) {
            var was = table.groups[gi];
            if (!g || g.id !== was.id || !Array.isArray(g.choices) || g.choices.length !== was.choices.length) { good = false; return; }
            g.choices.forEach(function (c, ci) {
              var amount = c && "add" in c ? c.add : c ? c.multiply : null;
              if (!c || c.id !== was.choices[ci].id || typeof amount !== "number" || amount < 0 || ("multiply" in c && amount <= 0) || ("add" in c && !tryWhole(amount, 9999999))) { problems.push((was.choices[ci].label || "A choice") + " needs " + ("multiply" in (c || {}) ? "a multiplier above 0, such as 1.5." : "a whole number.")); good = false; }
            });
          });
          if (!good && !problems.length) problems.push("Those options can't be changed here.");
          if (good) { pr.table.groups = v2; table.groups = v2; }
        } else { pr.table[key] = v2; table[key] = v2; }
        if (key !== "groups" && !problems.length) { pr.table[key] = v2; table[key] = v2; }
        return;
      }
      var mm = /^\/(amounts|exact)\/([a-z0-9-]+)$/.exec(e.pointer);
      if (!mm) { problems.push("Only prices can be changed here."); return; }
      var piece = tryPiece(file, mm[2]);
      if (!piece) { problems.push("There is no piece like that."); return; }
      if (v2 !== null) {
        var obj = v2 && typeof v2 === "object" && !Array.isArray(v2);
        var bad = !obj;
        if (obj) Object.keys(v2).forEach(function (gid) {
          var g = null;
          table.groups.forEach(function (x) { if (x.id === gid) g = x; });
          var row = v2[gid];
          if (!g || (Object.prototype.hasOwnProperty.call(opts, mm[2]) ? opts[mm[2]] : piece.options || []).indexOf(gid) < 0 || !row || typeof row !== "object") { bad = true; return; }
          Object.keys(row).forEach(function (cid) {
            if (!g.choices.some(function (c) { return c.id === cid; }) || !tryWhole(row[cid], 9999999)) bad = true;
          });
          if (mm[1] === "amounts" && !bad && Object.keys(row).length > 0 && !Object.prototype.hasOwnProperty.call(row, g.choices[0].id)) problems.push(piece.name + " has no amount for " + g.choices[0].label + ", the first choice of " + g.name + ", which its card shows. Add one.");
        });
        if (bad) { problems.push("The amounts for " + piece.name + " need whole numbers for choices that exist."); return; }
      }
      pr[mm[1]][mm[2]] = v2;
      table = tryTable(file, pr);
    });
    return { problems: problems.filter(function (p, i, a) { return a.indexOf(p) === i; }), pr: pr, over: over, opts: opts };
  }
  function tryPriceCheck(file, body, commit) {
    var b = body || {};
    if (!file || !window.HLCatalog) return tryRefuse(HLLimits.CANT.old);
    if (!Array.isArray(b.edits) || b.edits.length < 1 || b.edits.length > 20) return { ok: false, message: "Say what to change.", problems: ["Say what to change."] };
    var word = file.settings.itemWord;
    var before = tryPricing(file);
    var made = tryPriceApply(file, b.edits);
    var after = tryTable(file, made.pr);
    var problems = made.problems.slice();
    if (!problems.length) tryCatSlugs(file).forEach(function (slug) {
      var piece = tryPieceWith(file, slug, made.over, made.opts);
      if (!piece || problems.length > 3) return;
      var priced = window.HLCatalog.priceRange({ price: piece.price, options: Array.isArray(piece.options) ? piece.options : [], perPerson: piece.perPerson === true }, after, {}, slug);
      if (!priced.ok) problems.push(piece.name + " would have no price to show. Check its options and amounts.");
    });
    var data = { problems: problems, impact: { total: 0, lines: [], more: 0 }, warn: false, step: 1, itemWord: word };
    if (!problems.length) {
      data.impact = tryImpact(file, made.over, before, after, made.opts);
      data.warn = data.impact.total >= 10;
      var slug = typeof b.slug === "string" ? b.slug : null;
      var inView = slug ? tryPieceWith(file, slug, made.over, made.opts) : null;
      if (inView) data.shown = tryCatShown(inView, after, slug);
    }
    if (!commit) return Object.assign({ ok: true }, data);
    if (problems.length) return Object.assign({ ok: false, message: problems.join("\n"), refused: true }, data);
    T.pr = { table: {}, amounts: {}, exact: {} };
    PR_KEYS.forEach(function (k) { if (Object.prototype.hasOwnProperty.call(made.pr.table, k) && !tryEqual(made.pr.table[k], file.pricing[k])) T.pr.table[k] = made.pr.table[k]; });
    ["amounts", "exact"].forEach(function (kind) {
      Object.keys(made.pr[kind]).forEach(function (s) {
        var was = file.pricing[kind] && file.pricing[kind][s] ? file.pricing[kind][s] : null;
        if (!tryEqual(made.pr[kind][s], was)) T.pr[kind][s] = made.pr[kind][s];
      });
    });
    var named = [];
    Object.keys(made.over).forEach(function (s) { tryCatKeep(file, s, "price", made.over[s]); named.push(s); });
    Object.keys(made.opts).forEach(function (s) { tryCatKeep(file, s, "options", made.opts[s]); if (named.indexOf(s) < 0) named.push(s); });
    var pieceSlugs = named.filter(function (s, i, a) { return a.indexOf(s) === i; });
    b.edits.forEach(function (e) { var mm = /^\/(amounts|exact)\/([a-z0-9-]+)$/.exec(e.pointer || ""); if (mm && pieceSlugs.indexOf(mm[2]) < 0) pieceSlugs.push(mm[2]); });
    var only = pieceSlugs.length === 1 && b.edits.every(function (e) { return /^item:catalog\//.test(e.page) || /^\/(amounts|exact)\//.test(e.pointer); });
    var label = only ? (tryPiece(file, pieceSlugs[0]) || { name: "one" }).name + "'s price" : "prices";
    return Object.assign({ ok: true, count: tryCount(), label: label }, data);
  }
  function tryApi(method, url, body) {
    var name = String(url).split("?")[0].split("/edit/")[1] || "";
    if (method === "GET" && name === "sections") return trySections();
    if (method === "GET" && name === "catalog") return tryCatalog().then(function (file) { return file ? tryCatList(file) : { ok: false, message: HLLimits.CANT.old }; });
    if (method === "POST" && (name === "catalog/check" || name === "catalog/save")) return tryCatalog().then(function (file) { return tryPriceCheck(file, body, name === "catalog/save"); });
    if (method === "POST" && name === "catalog/new") return tryCatalog().then(function (file) { return tryCatNew(file, body); });
    if (method === "POST" && name === "catalog/status") return tryCatalog().then(function (file) { return tryCatStatus(file, body); });
    if (method === "POST" && name === "layout") return tryLayout(body);
    if (method === "POST" && name === "page") return tryNewPage(body);
    if (method === "POST" && name === "page/drop") return Promise.resolve(tryDropPage(body));
    if (method === "GET" && name === "state") {
      var want = decodeURIComponent((/[?&]path=([^&]*)/.exec(String(url)) || ["", ""])[1]);
      if (T.pages[want]) {
        return Promise.all([trySections(), trySite(), tryBrandFile(), tryDocs()]).then(function (more) {
          var made = tryState({ path: want, blocks: [] }, [], { pages: tryPagesState(more[1]), meta: null, brand: tryBrandState(more[2]), business: tryBusiness(more[3]) });
          made.layout = tryLayoutOf(want);
          made.newPage = T.pages[want];
          return made;
        });
      }
      var asked = (/[?&]docs=([^&]*)/.exec(String(url)) || ["", ""])[1];
      var keys = asked === "" ? [] : decodeURIComponent(asked).split(",").slice(0, 20);
      return Promise.all([tryPage(), tryDocs(), trySections(), trySite(), tryBrandFile(), keys.some(function (k) { return /^item:catalog\//.test(k); }) || tryHasPieces() ? tryCatalog() : Promise.resolve(null)]).then(function (got) {
        var docs = [];
        keys.forEach(function (key) {
          var d = /^item:catalog\//.test(key) && got[5] ? tryCatDoc(got[5], key.replace(/^item:catalog\//, "")) : tryDocFor(got[1], key);
          if (d && docs.indexOf(d) < 0) docs.push(d);
        });
        return tryState(got[0], docs, { pages: tryPagesState(got[3]), menu: tryMenuState(got[3]), meta: tryMetaState(got[3]), brand: tryBrandState(got[4]), business: tryBusiness(got[1]) });
      });
    }
    if (method === "GET" && name === "status") return Promise.resolve(tryState());
    if (method === "POST" && name === "same") return trySame(body);
    if (method === "POST" && name === "draft") {
      if (body && Array.isArray(body.targets)) return trySaveGroup(body);
      if (body && body.page === BRAND_PAGE) return tryBrandFile().then(function (file) { return trySaveBrand(file, body); });
      /* A menu link is renamed from any page; the two lines for Google only on their own. */
      if (body && ((body.page === pagePath && /^\/(title|description)$/.test(String(body.pointer))) || body.pointer === "/menu/label")) return trySite().then(function (site) { return trySaveMeta(site, body); });
      if (body && body.page === pagePath && /^\/blocks\/(\d+|@[a-z0-9]+)\/variant$/.test(String(body.pointer))) return tryPage().then(function (page) { return trySaveVariant(page, body); });
      if (body && body.page === pagePath && body.value === null && /^\/blocks\/(\d+|@[a-z0-9]+)\/content\/[A-Za-z][A-Za-z0-9_-]*$/.test(String(body.pointer))) return tryPage().then(function (page) { return tryField(page, body.pointer + "/label") ? tryOwnButton(page, body) : trySave(page, body); });
      if (body && body.page === pagePath && /\/href$/.test(String(body.pointer))) return trySite().then(function (site) { return trySaveHref(site, body); });
      if (body && body.page === pagePath && /\/style$/.test(String(body.pointer))) return Promise.resolve(trySaveStyle(body));
      if (body && typeof body.page === "string" && /^item:catalog\//.test(body.page)) return tryCatalog().then(function (file) { return tryCatSave(file, body); });
      if (body && typeof body.page === "string" && body.page !== pagePath && /^(item|settings):/.test(body.page)) return tryDocs().then(function (docs) { return trySaveDoc(docs, body); });
      return tryPage().then(function (page) { return trySave(page, body); });
    }
    if (method === "POST" && name === "request") return Promise.resolve(tryRequest(body));
    if (method === "POST" && name === "history") return Promise.resolve(tryHistory(body && body.action));
    if (method === "POST" && name === "discard") { T.edits = {}; T.items = {}; T.dx = {}; T.cat = {}; T.pr = { table: {}, amounts: {}, exact: {} }; T.look = null; T.lastAsk = null; T.hist = { undo: [], redo: [] }; T.stamps = {}; tryClearDraft(); return Promise.resolve({ ok: true }); }
    if (method === "POST" && name === "revert" && body && body.page === BRAND_PAGE && body.pointer === "/look") return Promise.resolve(tryLookBack());
    if (method === "POST" && name === "revert" && body && typeof body.page === "string" && typeof body.pointer === "string") return tryPage().then(function (page) {
      var no = page && body.page === pagePath ? tryOwnBack(page, body) : null;
      if (no) return no;
      /* Taking back a design on its own is refused while the part holds more than the old one takes: what to do instead is in the line. */
      var design = /^\/blocks\/(\d+)\/variant$/.exec(body.pointer);
      if (design && page && body.page === pagePath) {
        var old = null;
        (page.layout || []).forEach(function (x) { if (x.index === Number(design[1])) old = x.variant; });
        var full = old ? tryDesignWhy(tryPageNowOf(page), Number(design[1]), old) : null;
        if (full) return tryRefuse(full, "design");
      }
      delete T.edits[tryEditKey(body.pointer, body.page)];
      if (body.pointer === "/start" && /^item:events\//.test(body.page)) delete T.edits[tryEditKey("/end", body.page)];
      return { ok: true, count: tryCount() };
    });
    if (method === "POST" && (name === "review" || name === "publish" || name === "undo" || name === "revert" || name === "ask/send")) return Promise.resolve(tryDemo());
    if (method === "POST" && name === "ask") return BOOT.ask ? tryAskSend(body) : body && body.sampleEvents === true ? trySampleEvents() : body && Array.isArray(body.sample) ? trySampleApply(body) : Promise.resolve(tryDemo());
    if (method === "POST" && name === "ask/suggest") return BOOT.ask ? tryAskSuggest(body) : Promise.resolve(tryDemo());
    if (method === "POST" && name === "ask/drop") return Promise.resolve(tryDrop());
    return Promise.reject(new Error("demo"));
  }
  api = function (method, url, body) {
    var name = String(url).split("?")[0].split("/edit/")[1] || "";
    var track = method === "POST" && TRY_TRACKED[name] === 1;
    var before = track ? trySnap() : "";
    var beforeRows = track ? tryRowTexts() : null;
    return tryApi(method, url, body).then(function (res) {
      if (track && res && res.ok !== false) tryPush(before, beforeRows, name, body, res);
      if (method === "POST") trySaveDraft();
      if (res && ((res.ok !== false && track) || name === "history")) res.history = tryLabels();
      if (typeof noteHistory === "function") noteHistory(res);
      if (method === "POST" && typeof noteSaved === "function") noteSaved(name, body, res);
      return res;
    });
  };

  /* ---------- photos: read in this browser, never sent ---------- */

  previewUrl = function (src) {
    if (src.indexOf("upload:") === 0) return T.photos[src.slice(7)] || "";
    return src;
  };
  /* A file the visitor picks stays in this tab: a photo as a data: URL (decoded first to prove it is one), a PDF by name only. */
  function tryAddFile(file, id, kind, url) {
    T.files.unshift({ id: id, name: String(file.name || (kind === "pdf" ? "File.pdf" : "Photo")).slice(0, 120), kind: kind });
    return T.files[0];
  }
  upload = function (input, ctl, prev, note, chosen) {
    var file = input.files && input.files[0];
    if (!file) return;
    ctl.error("");
    if (file.size > BOOT.photoBytes) { ctl.error((isPdf(file) ? "That file" : "That photo") + " is too big. The most is " + megabytes(BOOT.photoBytes) + "."); return; }
    if (isPdf(file)) {
      var pid = "t" + T.nextPhoto;
      T.nextPhoto += 1;
      chosen.id = pid;
      chosen.record = tryAddFile(file, pid, "pdf");
      note.textContent = "File added. It stays in this browser.";
      noteUpload(chosen.record);
      trySaveDraft();
      if (ctl.done) ctl.done(chosen.record);
      return;
    }
    var CANT = "This browser can't show that photo. Try a JPEG or PNG.";
    var reader = new FileReader();
    var mine = {};
    chosen.reading = mine;
    note.textContent = "Reading the photo";
    function bad() {
      if (chosen.reading !== mine) return;
      note.textContent = "";
      ctl.error(CANT);
    }
    reader.onerror = bad;
    reader.onload = function () {
      var url = typeof reader.result === "string" ? reader.result : "";
      if (!PHOTO_DATA.test(url)) { bad(); return; }
      var probe = new Image();
      probe.onerror = bad;
      probe.onload = function () {
        if (chosen.reading !== mine) return;
        var id = "t" + T.nextPhoto;
        T.nextPhoto += 1;
        T.photos[id] = url;
        chosen.id = id;
        chosen.record = tryAddFile(file, id, "photo");
        prev.setAttribute("src", url);
        note.textContent = "Photo added. It stays in this browser.";
        noteUpload(chosen.record);
        trySaveDraft();
        if (ctl.done) ctl.done(chosen.record);
      };
      probe.src = url;
    };
    reader.readAsDataURL(file);
  };

  /* ---------- new pages are drawn in place ---------- */

  /* The page is shown in this tab with a Back button; its top section carries the page's name. */
  gotoNewPage = function (path) {
    /* The page is drawn here, not loaded: the sheet's history entry is dropped (its popstate is consumed) and the page stays. */
    closeSheet({ noFocus: true });
    return api("GET", stateUrl(path)).then(function (res) {
      if (!res.ok || !res.newPage) { say("That page can't be shown here."); return; }
      ingest(res);
      if (!showNewPage(res.newPage)) return;
      /* Changes are matched to the page on the screen, which is this one only now: read before it, the words changed here would not show. */
      ingest(res);
      noAskHere = true;
      ui.slot.hidden = true;
      return loadPieces().then(function () {
        applyLayout();
        applyLists();
        collect();
        paintAll();
        update();
        /* A page that is loaded starts at its top; this one is drawn where the last page stood. The sheet's step back in the browser's history puts that place back: then it is done once more. */
        var toTop = function () { window.scrollTo({ top: 0, left: 0, behavior: "instant" }); };
        toTop();
        if (sh.ignorePop > 0) window.addEventListener("popstate", function () { window.requestAnimationFrame(toTop); }, { once: true });
      });
    });
  };

  /* ---------- leaving ---------- */

  exitEdit = function () {
    chatForget();
    try {
      sessionStorage.removeItem(TRY_FLAG);
      sessionStorage.removeItem(TRY_HINT);
      /* Leaving the demo clears every draft it kept, a sample page's own one too. */
      Object.keys(sessionStorage).forEach(function (k) { if (k.indexOf("hl-try-draft") === 0) sessionStorage.removeItem(k); });
    } catch (e) { /* no storage */ }
    var url = new URL(location.href);
    url.searchParams.delete(TRY_PARAM);
    url.hash = "";
    /* The same address (or one that differs only by its #part) would not load the page again, so reload it. */
    if (url.href === location.href.split("#")[0]) location.reload();
    else location.replace(url.href);
  };
  /* Reset: nothing of value is lost, so no question; a fresh load is the page as it was. */
  askDiscard = function () {
    tryClearDraft();
    chatForget();
    try { sessionStorage.removeItem(TRY_HINT); } catch (e) { /* no storage */ }
    loadAgain();
  };

  /* ---------- the demo bar ---------- */

  var tryBaseBuildUi = buildUi;
  buildUi = function () {
    tryBaseBuildUi();
    ui.heading.textContent = "Demo";
    ui.bar.setAttribute("aria-label", "Edit mode demo");
    ui.heading.classList.remove("sr");
    /* On a phone Reset and Exit stand beside the word Demo; the count is there to see from the first change on, and as a button while there is something to redo. */
    ui.countText.classList.add("quiet");
    ui.row.insertBefore(ui.heading, ui.row.firstChild);
    ui.discard.textContent = "Reset";
    ui.reset = button("Reset", "", function () { askDiscard(); });
    ui.exit.classList.remove("last");
    /* The two stay side by side where the row wraps. */
    var ends = el("span", "ends last");
    ui.row.insertBefore(ends, ui.exit);
    ends.appendChild(ui.reset);
    ends.appendChild(ui.exit);
    if (!BOOT.ask) ui.slot.hidden = true;
    var hint = document.getElementById("hl-edit-draft");
    if (hint) hint.textContent = "Changed in this demo";
    if (BOOT.ask) {
      ui.slot.hidden = true;
      tryAskStatus();
    }
    fitBody();
    /* Only while nothing was said or typed yet: on a slow machine this comes after the visitor's first press, and would speak over its answer. */
    window.setTimeout(function () { if (!session && ui.sr.textContent === "") announce("Demo. Tap anything on the page to change it. Nothing is saved."); }, 400);
  };
  var tryBaseNoEdit = noEdit;
  noEdit = function () {
    T.noEdit = true;
    tryBaseNoEdit();
  };
  /* The ask box's "Done" words promise publishing; in the demo nothing is ever published. */
  var tryBaseAnnounce = announce;
  announce = function (text) {
    tryBaseAnnounce(String(text).replace(", not yet published.", ", in this demo only."));
  };
  var tryBaseUpdate = update;
  update = function () {
    tryBaseUpdate();
    var n = st ? st.draft.count : 0;
    if (ui.reset) ui.reset.hidden = n > 0 || dead;
    ui.undo.hidden = true;
    ui.status.textContent = "";
    fitBody();
  };

  /* ---------- the demo ask box ---------- */

  function tryLocal() {
    return location.hostname === "localhost" || location.hostname === "127.0.0.1" || location.hostname === "[::1]";
  }
  function tryKey() {
    return tryLocal() ? "1x00000000000000000000AA" : TRY.turnstileSiteKey;
  }
  /* The ask box shows only once the Worker answers that the demo ask is on; a 404 or anything else keeps it hidden. */
  function tryAskStatus() {
    if (!TRY.ai || !tryKey()) return;
    fetch(TRY_ASK_URL, { credentials: "same-origin", headers: { accept: "application/json" } }).then(function (response) {
      return response.ok ? response.json() : null;
    }).then(function (answer) {
      if (!answer || answer.ok !== true || typeof answer.visitorLeft !== "number" || T.noEdit || noAskHere) return;
      tryTake(answer);
      ask.credits = tryCredits();
      ui.slot.hidden = false;
      askRender();
    }).catch(function () { /* stays hidden */ });
  }
  function tryTake(status) {
    var old = T.status || {};
    T.status = {
      visitorLeft: typeof status.visitorLeft === "number" ? status.visitorLeft : old.visitorLeft || 0,
      visitorAsks: typeof status.visitorAsks === "number" ? status.visitorAsks : old.visitorAsks || 0,
      siteLeft: typeof status.siteLeft === "boolean" ? status.siteLeft : old.siteLeft !== false
    };
  }
  function tryScript() {
    if (window.turnstile) return Promise.resolve();
    if (!T.ts) {
      T.ts = new Promise(function (resolve, reject) {
        var s = document.createElement("script");
        s.src = TRY_TS_SRC;
        s.async = true;
        s.onload = function () {
          if (window.turnstile) { resolve(); return; }
          T.ts = null;
          s.remove();
          reject(new Error("turnstile"));
        };
        s.onerror = function () { T.ts = null; s.remove(); reject(new Error("turnstile")); };
        document.head.appendChild(s);
      });
    }
    return T.ts;
  }
  /* The widget sits in the page (slotted into the ask box, wherever that is); it is shown only if Cloudflare needs the visitor to do something. */
  function tryToken() {
    return tryScript().then(function () {
      return new Promise(function (resolve, reject) {
        var box = document.createElement("div");
        box.setAttribute("slot", "hl-try-ts");
        ui.host.appendChild(box);
        var id = null;
        var done = false;
        var timer = window.setTimeout(function () { finish(reject, new Error("turnstile")); }, 60000);
        function finish(next, value) {
          if (done) return;
          done = true;
          if (T.tsHint) T.tsHint.hidden = true;
          window.clearTimeout(timer);
          if (id !== null) { try { window.turnstile.remove(id); } catch (e) { /* gone already */ } }
          box.remove();
          next(value);
        }
        id = window.turnstile.render(box, {
          sitekey: tryKey(),
          action: TRY_ACTION,
          appearance: "interaction-only",
          callback: function (token) { finish(resolve, token); },
          "error-callback": function () { finish(reject, new Error("turnstile")); },
          /* Cloudflare wants the visitor to do something: say so where the widget shows. */
          "before-interactive-callback": function () {
            if (!T.tsHint) return;
            T.tsHint.hidden = false;
            announce(T.tsHint.textContent);
          }
        });
        if (done) { try { window.turnstile.remove(id); } catch (e) { /* gone already */ } }
      });
    });
  }
  function tryAskFail(message) {
    return { ok: false, outcome: "unavailable", message: message, credits: tryCredits() };
  }
  /* The visitor's words that differ from the page's file: a text's words, a photo's description only (never its picture). */
  function tryEditsToSend() {
    return Object.keys(T.edits).filter(function (k) { return T.edits[k].page === pagePath && /^\/blocks\/\d+\//.test(T.edits[k].pointer) && !/\/@\d+(\/|$)/.test(T.edits[k].pointer); }).slice(0, 200).map(function (k) {
      var v = T.edits[k].value;
      return { pointer: T.edits[k].pointer, value: typeof v === "string" || v === null ? v : { alt: v.alt } };
    });
  }
  /* The visitor has gone on to another page: nothing said about the old one is written on this. */
  function tryElsewhere(body) {
    if (body.page === pagePath) return null;
    var page = pageList().filter(function (p) { return p.path === body.page; })[0];
    return tryAskFail("That was about " + (page ? "your " + page.name + " page" : "another page") + ", so nothing was changed here. Open that page and ask there.");
  }
  function tryAskSend(body) {
    if (body.page !== pagePath) return tryPromise(tryElsewhere(body));
    return Promise.all([tryPage(), tryDocs()]).then(function (got) {
      var page = got[0];
      return tryToken().then(function (token) {
        if (body.page !== pagePath) return tryElsewhere(body);
        return fetch(TRY_ASK_URL, {
          method: "POST",
          credentials: "same-origin",
          headers: { accept: "application/json", "content-type": "application/json" },
          body: JSON.stringify(Object.assign({ page: body.page, block: body.block, ask: body.ask, earlier: body.earlier || null, turns: body.turns || [], edits: tryEditsToSend(), token: token }, tryContext(got[1])))
        }).then(function (response) {
          return response.json().catch(function () { return null; });
        }).then(function (answer) {
          if (answer && answer.status) tryTake(answer.status);
          return tryElsewhere(body) || tryAnswer(page, answer);
        });
      }, function () {
        return tryAskFail("The check that you are a person did not finish. Try again.");
      });
    });
  }
  /* One suggestion for one field of the page file: the same route, check and meter as an ask; the options are only shown, never kept. */
  function tryAskSuggest(body) {
    return Promise.all([tryPage(), tryDocs()]).then(function (got) {
      var page = got[0];
      var field = tryField(page, body && body.pointer);
      if (!field || field.kind !== "text" || !/^\/blocks\/\d+\//.test(String(body.pointer))) return { ok: false, outcome: "unusable", message: "That can't be changed here.", credits: tryCredits() };
      return tryToken().then(function (token) {
        return fetch(TRY_ASK_URL, {
          method: "POST",
          credentials: "same-origin",
          headers: { accept: "application/json", "content-type": "application/json" },
          body: JSON.stringify(Object.assign({ page: body.page, suggest: typeof body.typed === "string" ? { pointer: body.pointer, style: body.style, typed: body.typed } : { pointer: body.pointer, style: body.style }, edits: tryEditsToSend(), token: token }, tryContext(got[1])))
        }).then(function (response) {
          return response.json().catch(function () { return null; });
        }).then(function (answer) {
          return trySuggestAnswer(answer);
        });
      }, function () {
        return tryAskFail("The check that you are a person did not finish. Try again.");
      });
    });
  }
  function trySuggestAnswer(a) {
    if (!a || typeof a.outcome !== "string") return tryAskFail("Asking is not available right now. Try again later.");
    if (a.status) tryTake(a.status);
    var out = { ok: !!a.ok, outcome: a.outcome, message: typeof a.message === "string" ? a.message : "", credits: tryCredits() };
    if (a.outcome === "options") {
      out.options = Array.isArray(a.options) ? a.options.filter(function (o) { return typeof o === "string"; }) : [];
      if (!out.message) out.message = "Pick one";
    } else if (a.outcome === "cannot") {
      out.message = "That can't be improved here. " + (typeof a.reason === "string" ? a.reason : "");
    } else if (a.outcome === "used-up" || a.outcome === "visitor-used-up") {
      out.outcome = "no-credits";
    } else if (Array.isArray(a.problems)) {
      out.problems = a.problems.filter(function (p) { return typeof p === "string"; });
    }
    if (!out.message) out.message = whyNot(null, "That wasn't done");
    return out;
  }
  /* Applies an answer's changes in this tab and turns the Worker's answer into the ask box's own. */
  function tryAnswer(page, a) {
    if (!a || typeof a.outcome !== "string") return tryAskFail("Asking is not available right now. Try again later.");
    if (a.status) tryTake(a.status);
    var out = { ok: !!a.ok, outcome: a.outcome, message: typeof a.message === "string" ? a.message : "", credits: tryCredits() };
    if (a.outcome === "question") {
      out.question = typeof a.question === "string" ? a.question : "";
    } else if (a.outcome === "cannot") {
      /* The same screen as the owner's: what could not be done, and the one way to a person. */
      out.outcome = "nothing";
      out.ok = true;
      out.note = "On your own site, the AI does this too.";
      out.left = [{ what: typeof a.reason === "string" && a.reason ? a.reason : "That is more than the demo's AI does", kind: "person" }];
    } else if (a.outcome === "used-up" || a.outcome === "visitor-used-up") {
      out.outcome = "no-credits";
    } else if (a.outcome === "done") {
      var items = [];
      var changed = [];
      (Array.isArray(a.changes) ? a.changes : []).forEach(function (c) {
        var field = tryField(page, c && c.pointer);
        if (!field || typeof c.text !== "string") return;
        var current = T.edits[tryEditKey(c.pointer)] ? T.edits[tryEditKey(c.pointer)].value : field.value;
        var next = field.kind === "text" ? c.text : { src: current.src, alt: c.text };
        if (field.kind === "image" && current.focus) next.focus = current.focus;
        var checked = tryCheck(field, next);
        if (checked.problems) return;
        items.push({ pointer: c.pointer, prior: T.edits[tryEditKey(c.pointer)] || null, set: checked.value });
        tryKeep(c.pointer, field, checked.value);
        changed.push({ pointer: c.pointer, label: changeName(field), value: checked.value });
      });
      T.lastAsk = items.length ? { items: items } : null;
      out.count = tryCount();
      out.changed = changed;
      out.message = changed.length === 0 ? "Those words are already on the page, so nothing changed." : trySaidOf(changed);
    } else if (Array.isArray(a.problems)) {
      out.problems = a.problems.filter(function (p) { return typeof p === "string"; });
    }
    return out;
  }
  /* Takes back the last ask's changes, except where the visitor has changed the same words since. */
  function tryDrop() {
    var last = T.lastAsk;
    T.lastAsk = null;
    var back = 0;
    if (last) {
      last.items.forEach(function (item) {
        var now = T.edits[tryEditKey(item.pointer)];
        if (!now || !same(now.value, item.set)) return;
        back += 1;
        if (item.prior) T.edits[tryEditKey(item.pointer)] = item.prior;
        else delete T.edits[tryEditKey(item.pointer)];
      });
    }
    var message = back > 0 ? "The last ask's changes are taken back." : "Nothing to take back: you have changed those words since.";
    return { ok: true, count: tryCount(), message: message };
  }


  /* ---------- sample asks (build 9, A9): with the demo AI off, prepared answers play in this tab; nothing is sent or saved ---------- */

  /* A prepared answer's edits go through the same save as a typed change, so the limits are the page's own; the api wrapper makes them one Undo step. */
  function trySampleApply(body) {
    return tryPage().then(function (page) {
      var n = 0;
      body.sample.slice(0, 5).forEach(function (s) {
        if (s && typeof s.pointer === "string" && trySave(page, { page: pagePath, pointer: s.pointer, value: s.value }).ok) n += 1;
      });
      return n > 0 ? { ok: true, outcome: "done", count: tryCount() } : tryRefuse("That can't be changed on this page.");
    });
  }
  /* The events sample (build 10, V2): a new Events page with an events list and three sample events, in this tab only, as one step. */
  var SAMPLE_EVENTS = [
    { name: "Open evening", at: 7, time: "18:30", place: "At the shop", description: "Come in, look around and ask me anything." },
    { name: "Saturday workshop", at: 14, time: "10:00", place: "At the shop", description: "A hands-on morning for beginners. Everything is provided." },
    { name: "Spring showcase", at: 28, time: "17:00", place: "Main Street", description: "A look at what I have been working on this season." }
  ];
  /* The words of the sample's list. A design's example words never reach a page, here as in the real editor. */
  var SAMPLE_EVENTS_WORDS = { "/heading": "What is coming up", "/intro": "Open evenings and workshops at the shop.", "/emptyText": "Nothing planned right now." };
  function trySampleEvents() {
    var H = window.HLItems;
    if (!H || !H.forms.events) return Promise.resolve(tryRefuse("That can't be played in the demo."));
    return tryNewPage({ name: "Events", title: "Events and open evenings", description: "Upcoming events at the shop: open evenings, workshops and the spring showcase, with the day, time and place of each.", menu: true }).then(function (made) {
      if (!made.ok) return made;
      var path = made.path;
      var list = T.lay[path];
      var file = null;
      return trySections().then(function (got) {
        file = got;
        return tryAdd(path, list, list.filter(function (e) { return !e.removed; }), { after: list[0].key, type: "event-list", variant: "list" });
      }).then(function (added) {
        if (!added.ok) return added;
        file.sections.forEach(function (x) {
          if (x.type !== "event-list" || x.variant !== "list") return;
          (x.fields || []).forEach(function (f) { if (SAMPLE_EVENTS_WORDS[f.pointer]) tryKeep("/blocks/" + added.id + "/content" + f.pointer, f, SAMPLE_EVENTS_WORDS[f.pointer], path); });
        });
        var taken = new Set();
        var day = tryToday();
        SAMPLE_EVENTS.forEach(function (s) {
          var d = new Date(day + "T00:00:00Z");
          d.setUTCDate(d.getUTCDate() + s.at);
          var made2 = H.newItemFor("events", { name: s.name, start: d.toISOString().slice(0, 10) + "T" + s.time, place: s.place, description: s.description }, day, 1, taken);
          if (!made2.ok) return;
          taken.add(made2.slug);
          T.dx["events/" + made2.slug] = { added: made2.item };
        });
        return { ok: true, outcome: "done", count: tryCount(), path: path, section: added.id };
      });
    });
  }
  /* What a sample brings besides its changes: after the events build, three choices. */
  tourChoicesFor = function (extra) {
    if (!extra || extra.choices !== "events") return [];
    return [
      { label: "Add my events myself", run: function () { tourAddEvents(); } },
      { label: PERSON, run: function () { tourSend("Connecting your calendar.", function () { return Promise.resolve({ ok: true, message: SENT_NOTE }); }); } },
      { label: "Drop it", run: function () { tourUndo(); } }
    ];
  };
  /* What a prepared answer brings goes with its tour. */
  var tryBaseExtra = askExtra;
  askExtra = function (res) { return res.extra ? Object.assign({ chat: true }, res.extra) : tryBaseExtra(res); };

  /* ---------- photos in the demo's conversation: they stay in this tab, and no AI looks at them ---------- */

  var TRY_PLACES = 6;
  function tryPhotoPlaces() {
    var seen = {};
    return slots.filter(function (s) {
      return s.field.kind === "image" && s.target === pagePath && !isDoc(s) && isShowable(s.node);
    }).slice(0, TRY_PLACES).map(function (s) {
      var wrap = s.node.closest("[data-hl-b]");
      var name = wrap ? sectionName(wrap, wrap.getAttribute("data-hl-b")) : "";
      var label = "The photo" + (name ? " in " + name : " on this page");
      seen[label] = (seen[label] || 0) + 1;
      return { label: label + (seen[label] > 1 ? " (" + seen[label] + ")" : ""), ask: "Put this in " + label.charAt(0).toLowerCase() + label.slice(1), place: s.full };
    });
  }
  function tryPhotoAsk(body, turn) {
    if (turn.place) return { ok: true, outcome: "question", question: "What does the photo show? A few words, for people who can't see it.", photoWords: true, held: "photo" };
    var places = tryPhotoPlaces();
    var many = turn.photos.length > 1;
    if (places.length === 0) return { ok: true, outcome: "nothing", message: (many ? "They're" : "It's") + " in your files. This page has no photo to swap, so tap a page that has one.", count: 0 };
    return { ok: true, outcome: "question", question: (many ? "They're in your files. Where should the first one go?" : "It's in your files. Where should it go?"), chips: places };
  }
  function tryPhotoPlace(turn, words1) {
    var slot = slots.filter(function (s) { return s.full === turn.place; })[0];
    var label = slot ? changeName(slot.field) : "Photo";
    return api("POST", "/edit/draft", { page: pagePath, pointer: turn.place, value: { src: "upload:" + turn.photos[0].id, alt: words1 } }).then(function (res) {
      if (!res || res.ok === false) return { ok: false, outcome: "refused", held: "photo", message: whyNot(res, "That wasn't placed") };
      return { ok: true, outcome: "done", count: tryCount(), changed: [{ pointer: turn.place, label: label }], message: trySaidOf([{ pointer: turn.place, label: label, photo: tryQuote(String(turn.photos[0].name || "").replace(/\.[a-z0-9]{2,5}$/i, "")) }]) };
    });
  }

  /* ---------- who answers in the demo's conversation: this tab, or the demo's AI (layers/chat.ts, CHATHOOK) ---------- */

  function tryPromise(res) { return Promise.resolve(res); }
  /* Nothing in the demo is ever published. */
  function tryOnly(res) {
    if (res && typeof res.message === "string") res.message = res.message.replace(", not yet published.", ", in this demo only.");
    return res;
  }
  /* The visitor's own last messages, cut to what the demo's Worker takes. A photo stays in this tab, its file's name too. */
  function tryTurns(turn) {
    return chat.turns.filter(function (t) { return t !== turn && t.said && t.state !== "sending" && t.state !== "failed"; }).slice(-6).map(function (t) { return { ask: (t.ask || "(photos)").slice(0, 500), reply: t.place && t.state === "done" && !t.undone ? "The photo was put in." : t.said.slice(0, 400) }; });
  }
  var tryAsked = CHATHOOK;
  CHATHOOK = {
    ask: function (body, turn) {
      if (turn.photos.length > 0) return tryPromise(tryPhotoAsk(body, turn));
      if (!tryAsked) return tryPromise(tryPrepared(turn)).then(tryOnly);
      var asked = turn.answers ? chat.turns.filter(function (t) { return t.id === turn.answers; })[0] : null;
      return tryAsked.ask(Object.assign({}, body, { turns: tryTurns(turn), earlier: asked ? { ask: asked.ask, question: asked.said.split("\n")[0] } : null })).then(tryOnly, function () { return tryAskFail(NETWORK); });
    },
    /* Each time a message is sent counts as one of the visitor's asks, so none is sent again by itself. */
    once: true,
    act: function (turn, answer) { return (turn.place ? tryPhotoPlace(turn, answer) : trySampleAct(turn, answer)).then(tryOnly); },
    build: function (turn) { return trySampleBuild(turn).then(tryOnly); },
    cancel: function () { return tryPromise({ ok: true, count: 0, message: "Cancelled. Nothing was changed." }); },
    clear: function () { return tryPromise({ ok: true }); },
    note: function () {},
    offer: function () { return tryPromise({ ok: false, message: "That can't be built in the demo." }); },
    person: function (words1, what) { return sendRequest(words1, what, ""); },
    heard: function (res) { if (tryAsked) tryAsked.heard(res); }
  };
  function tryPrepared() { return tryAskFail("Asking is not available right now."); }
  function trySampleAct() { return tryPromise({ ok: false, message: "That can't be played now." }); }
  function trySampleBuild(turn) { return trySampleAct(turn); }
  EXTRA.hello = "Say what you want to change, in your own words. Your changes and photos stay in this browser.";

  /* Set below (without the demo ask) to the function that plays the first sample; ?try-it=sample runs it. */
  var trySample = null;
  if (!BOOT.ask) {
    var SAMPLE_CONNECT = /\s+(?:a|an|the|and|or|of|to|for|with|in|on|at|by|your|our|my|that|is|are)$/i;
    var SAMPLE_SHORT = "Short and clear";
    var SAMPLE_CREDITS = 5;
    var SAMPLE_WORDS = {
      heading: ["Welcome. Glad you're here.", "Glad you're here"],
      text: ["I'm glad you're here. Tell me what you need and I'll help you find the next step.", "I'm glad you're here. Tell me what you need.", "Tell me what you need."],
      button: ["Say hello"]
    };
    /* Only a field of this page's own sections that one tap can change: one level under a block's content, never inside a list item. */
    function sampleSlots() {
      return slots.filter(function (s) {
        return s.field.kind === "text" && s.target === pagePath && !isDoc(s) && /^\/blocks\/\d+\/content\/[A-Za-z]+(?:\/label)?$/.test(String(s.full));
      });
    }
    function sampleFits(s, text) {
      return text.length >= (s.field.min || 0) && text.length <= s.field.max;
    }
    function sampleWords(s, list) {
      for (var i = 0; i < list.length; i++) if (sampleFits(s, list[i])) return list[i];
      return null;
    }
    function sampleHeading() {
      var found = null;
      sampleSlots().forEach(function (s) {
        if (!found && (/^H[1-3]$/.test(s.node.tagName) || /\/(title|heading|headline)$/.test(String(s.full)))) found = s;
      });
      return found;
    }
    /* The headline, shorter: its first clause, or its first words, cut at a word and never on a joining word. A placeholder or a short headline gets the prepared words or no sample. */
    function sampleShorter(text) {
      var plain = HLMarks.plainText(String(text)).replace(/\s+/g, " ").trim();
      if (plain.indexOf("[[") >= 0) return SAMPLE_SHORT.length < plain.length ? SAMPLE_SHORT : null;
      var count = plain.split(" ").length;
      if (count < 4) return null;
      var clause = /^(.{8,}?)\s*[:;,–—.]\s/.exec(plain);
      var out = clause && clause[1].length <= plain.length * 0.7 ? clause[1] : "";
      if (!out) {
        var cut = plain.slice(0, Math.max(8, Math.floor(plain.length * 0.55)));
        if (plain.charAt(cut.length) !== " ") cut = cut.replace(/\s+\S*$/, "");
        out = cut;
      }
      out = out.replace(/[\s,;:–—-]+$/, "");
      while (SAMPLE_CONNECT.test(out)) out = out.replace(SAMPLE_CONNECT, "");
      return out.split(" ").length >= 2 && out.length < plain.length ? out : null;
    }
    /* The page's headline, or the headline that was tapped. */
    function sampleSmall(slot) {
      var h = slot ? (sampleSlots().indexOf(slot) >= 0 ? slot : null) : sampleHeading();
      if (!h) return null;
      var value = sampleShorter(shown(h));
      if (!value || !sampleFits(h, value)) return null;
      return { ask: "Make this headline shorter", edits: [{ pointer: h.full, value: value }] };
    }
    function sampleMedium() {
      var edits = [];
      var lines = [];
      var used = {};
      var take = function (s, list, line) {
        var w = s ? sampleWords(s, list) : null;
        if (!w || used[s.full]) return;
        used[s.full] = 1;
        edits.push({ pointer: s.full, value: w });
        lines.push(line);
      };
      take(sampleHeading(), SAMPLE_WORDS.heading, "You want the main heading to sound warmer.");
      var para = null;
      var button = null;
      sampleSlots().forEach(function (s) {
        if (!para && s.node.tagName === "P" && !/\/label$/.test(String(s.full)) && /^\/blocks\/\d+\/content\/(intro|body|text|description|subheading|summary|note)$/.test(String(s.full))) para = s;
        if (!button && /\/label$/.test(String(s.full))) button = s;
      });
      take(para, SAMPLE_WORDS.text, "You want the opening words to sound like a person talking to a person.");
      take(button, SAMPLE_WORDS.button, "You want the button to read more like an invitation.");
      return edits.length >= 2 ? { ask: "Make the whole page friendlier", edits: edits, lines: lines } : null;
    }
    /* The catalog sample (catalog editing spec, B4 and Q8): one choice of the example catalog, raised by a percent, with the Worker's own lines worked out in this tab. */
    var SAMPLE_PRICE = { ask: "Raise every small size price by 5%", group: "size", choice: "small", percent: 5 };
    var SAMPLE_PRICE_WARN_AT = 10;
    var SAMPLE_PRICE_WARN = "That's a lot of prices. Look at the preview before you publish.";
    function samplePrices() {
      return BOOT.catalog && window.HLCatalog && typeof window.HLCatalog.scaleChoice === "function" ? { ask: SAMPLE_PRICE.ask, prices: true } : null;
    }
    /* The edits a price save takes and the say-back's lines, or null when the example's table can't take the change. */
    function samplePricePlan(file) {
      var table = tryPricing(file);
      var scaled = window.HLCatalog.scaleChoice(table, SAMPLE_PRICE.group, SAMPLE_PRICE.choice, SAMPLE_PRICE.percent, 1);
      if (!scaled.ok) return null;
      var edits = [];
      if (!tryEqual(table.groups, scaled.table.groups)) edits.push({ page: "settings:pricing", pointer: "/groups", value: scaled.table.groups });
      ["exact", "amounts"].forEach(function (kind) {
        var was = table[kind] || {};
        var now = scaled.table[kind] || {};
        Object.keys(now).forEach(function (slug) { if (!tryEqual(was[slug], now[slug])) edits.push({ page: "settings:pricing", pointer: "/" + kind + "/" + slug, value: now[slug] }); });
      });
      var checked = tryPriceCheck(file, { edits: edits }, false);
      if (!checked || checked.ok === false || checked.problems.length) return null;
      var group = null;
      table.groups.forEach(function (g) { if (g.id === SAMPLE_PRICE.group) group = g; });
      var picked = null;
      if (group) group.choices.forEach(function (c) { if (c.id === SAMPLE_PRICE.choice) picked = c; });
      if (!picked) return null;
      var word = file.settings.itemWord;
      var total = checked.impact.total;
      var lines = [
        picked.label + ": up " + SAMPLE_PRICE.percent + "%, on its " + ("add" in picked ? "added amounts and exact prices" : "multiplier, added amounts and exact prices"),
        total === 0 ? "No " + word.singular + "'s price changes." : "This changes the price of " + total + " " + (total === 1 ? word.singular : word.plural) + "."
      ];
      if (total >= SAMPLE_PRICE_WARN_AT) lines.push(SAMPLE_PRICE_WARN);
      return { edits: edits, lines: lines, total: total, word: total === 1 ? word.singular : word.plural };
    }
    function sampleOver() { return { ok: false, outcome: "unusable", message: "That sample doesn't fit this page any more. Try another." }; }
    function samplePricePlay(sample) {
      return tryCatalog().then(function (file) {
        var plan = file ? samplePricePlan(file) : null;
        if (!plan) return sampleOver();
        return api("POST", "/edit/catalog/save", { edits: plan.edits, ask: sample.ask }).then(function (res) {
          if (!res || res.ok === false) return sampleOver();
          return { ok: true, outcome: "done", count: tryCount(), did: ["The price of " + plan.total + " " + plan.word], message: HLSteps.changedTo("The price of " + plan.total + " " + plan.word + " is up " + SAMPLE_PRICE.percent + "%") };
        });
      });
    }
    function sampleEvents() {
      return {
        ask: "Make me an events page tied to my calendar",
        events: true,
        lines: ["I can build the events page now.", "Connecting your calendar needs a one-time setup with Huston Logic."]
      };
    }
    function samplePlay(sample) {
      return api("POST", "/edit/ask", { page: pagePath, ask: sample.ask, sample: sample.edits }).then(function (res) {
        if (!res || res.ok === false) return sampleOver();
        var changed = sample.edits.map(function (e) {
          var slot = slots.filter(function (s) { return s.full === e.pointer; })[0];
          return { pointer: e.pointer, label: slot ? changeName(slot.field) : "Words", value: e.value };
        });
        return { ok: true, outcome: "done", count: res.count, changed: changed, message: trySaidOf(changed) };
      });
    }
    function samplePlayEvents(sample) {
      return api("POST", "/edit/ask", { page: pagePath, ask: sample.ask, sampleEvents: true }).then(function (res) {
        if (!res || res.ok === false) return sampleOver();
        return { ok: true, outcome: "done", count: res.count, tour: [{ page: res.path, section: res.section, label: "A new Events page with three sample events" }], extra: { choices: "events" }, message: "Changed: a new Events page with three sample events, in this demo only." };
      });
    }
    /* A medium sample, said back as the owner's is. Its reach can be switched; the demo plays on this page either way, and says so. */
    function sampleSay(lines) {
      return { ok: true, outcome: "say-back", understood: lines, cost: SAMPLE_CREDITS, reach: "page", siteNote: "On your own site the plan would look at every page. Here it plays on this page only." };
    }
    /* Every prepared answer: when it fits, what is asked, what comes back and what a yes does. */
    function sampleAll(ctx) {
      var slot = ctx && ctx.slot && ctx.kind === "text" && fieldName(ctx.slot).kind === "headline" ? ctx.slot : null;
      var small = sampleSmall(slot);
      var medium = sampleMedium();
      var named = tryNamedSample();
      var hide = tryHideSample();
      var clock = tryLeftSample();
      var events = sampleEvents();
      var prices = samplePrices();
      var held = function (sample) { return function () { return Object.assign({ ok: true, outcome: "say-back", held: "sample" }, sample.held); }; };
      var steps = function (sample) { return function (answer) { return api("POST", "/edit/ask/do", { steps: sample.steps(answer) }).then(function (res) { return res && res.ok !== false ? res : sampleOver(); }); }; };
      return [
        { sample: small, key: "sample-small", fits: ["headline"], say: function () { return samplePlay(small); } },
        { sample: prices, key: "sample-prices", fits: ["piece"], say: function () {
          return tryCatalog().then(function (file) {
            var plan = file ? samplePricePlan(file) : null;
            return plan ? sampleSay(plan.lines) : sampleOver();
          });
        }, yes: function () { return samplePricePlay(prices); } },
        { sample: medium, key: "sample-medium", fits: ["whole"], say: function () { return sampleSay(medium.lines); }, yes: function () { return samplePlay(medium); } },
        { sample: named, key: "sample-named", fits: ["whole"], say: named && held(named), yes: named && steps(named) },
        { sample: hide, key: "sample-hide", fits: ["whole"], say: hide && held(hide), yes: hide && steps(hide) },
        { sample: clock, key: "sample-left", fits: ["whole"], say: function () { return { ok: true, outcome: "nothing", left: clock.left }; } },
        { sample: events, key: "sample-events", fits: ["whole"], say: function () { return sampleSay(events.lines); }, yes: function () { return samplePlayEvents(events); } }
      ].filter(function (x) { return !!x.sample; });
    }
    function sampleKeyed(key) { return sampleAll(line.ctx).filter(function (x) { return x.key === key; })[0] || null; }
    /* With the demo's AI off: a sample's own words get its prepared answer; a sentence that names a job gets that job; anything else gets the samples. */
    tryPrepared = function (turn) {
      var said = turn.ask.trim().toLowerCase();
      var found = turn.sample ? sampleKeyed(turn.sample) : sampleAll(line.ctx).filter(function (x) { return x.sample.ask.toLowerCase() === said; })[0];
      if (found) {
        turn.sample = found.key;
        return found.say();
      }
      if (turn.sample) return sampleOver();
      var job = HLJobWords.jobIn(turn.ask, quickList().map(function (j) { return j.id; }));
      if (job && quickJob(job)) return { ok: true, outcome: "nothing", message: "On your own site, this asks the AI. You can also do it yourself:", job: job };
      return { ok: true, outcome: "nothing", message: "On your own site, this asks the AI. Here, try a sample:", samples: true };
    };
    trySampleAct = function (turn, answer) {
      var found = sampleKeyed(turn.sample);
      return Promise.resolve(found && found.yes ? found.yes(answer) : sampleOver());
    };
    /* The sample asks under the messages: first the ones about the thing that was tapped, then the ones about the whole page. Once there are messages they wait behind one quiet button, unless the last answer points at them. */
    function samplesNode(ctx, talked) {
      var slot = ctx && ctx.slot;
      var isA = ctx && ctx.piece ? "piece" : slot && ctx.kind === "text" ? fieldName(slot).kind : ctx ? ctx.kind : "";
      var last = chatNewest();
      var wrap = el("div", "samples");
      if (talked && !(last && last.answer && last.answer.samples)) {
        var more = button("Try a sample ask", "linkbtn", function () {
          var full = samplesNode(ctx, false);
          wrap.parentNode.replaceChild(full, wrap);
          full.querySelector("button").focus({ preventScroll: true });
          sh.body.scrollTop += full.getBoundingClientRect().top - sh.body.getBoundingClientRect().top;
        });
        more.setAttribute("data-act", "samples");
        wrap.appendChild(more);
        return wrap;
      }
      var all = sampleAll(ctx);
      var group = function (words, id, list) {
        if (list.length === 0) return;
        var label = el("p", "cl", words);
        var row = el("div", "samplerow");
        row.setAttribute("role", "group");
        label.id = id;
        row.setAttribute("aria-labelledby", id);
        wrap.appendChild(label);
        list.forEach(function (x) {
          var b = button(x.sample.ask, "samplechip", function () { chatSay(x.sample.ask, [], { sample: x.key }); });
          b.setAttribute("data-act", x.key);
          b.setAttribute("data-sample", "1");
          b.appendChild(document.createTextNode(" "));
          b.appendChild(el("span", "sampletag", "Sample"));
          row.appendChild(b);
        });
        wrap.appendChild(row);
      };
      group("Try a sample:", "hl-samples-label", all.filter(function (x) { return x.fits.indexOf(isA) >= 0; }));
      group("For the whole page:", "hl-samples-whole", all.filter(function (x) { return x.fits.indexOf("whole") >= 0; }));
      wrap.appendChild(el("p", "help", "These are prepared answers, not a live AI. Nothing is sent or saved."));
      return wrap;
    }
    SAMPLES = samplesNode;
    /* "Shorten it for me" with no AI: one prepared answer, the words cut at a word so they fit. */
    SHORTEN = function (slot, typed) {
      var plain = HLMarks.plainText(String(typed)).replace(/\s+/g, " ").trim();
      var max = room(slot);
      var cut = plain.slice(0, max + 1);
      var at = cut.lastIndexOf(" ");
      var fit = plain.length <= max ? plain : (at > 0 ? cut.slice(0, at) : plain.slice(0, max)).replace(/[\s,;:.\u2013\u2014-]+$/, "");
      return Promise.resolve({ ok: true, outcome: "options", options: [fit], sample: true });
    };
    /* The box is live: a free command runs in this tab, and anything else gets a prepared answer. */
    EXTRA.noAsk = "On your own site, this asks the AI.";
    trySample = function () {
      var small = sampleSmall();
      if (small) chatSay(small.ask, [], { sample: "sample-small", silent: true });
    };
  }

  EXTRA.ownerHome = false;
  EXTRA.filesLine = "Files you add stay in this browser.";

  /* ?try-it=<step> (TRY_IT_STEPS in contract.ts): a link into the demo at one screen. It runs once the page is ready and the page has no tour waiting, then
     the value leaves the address, so a reload is the plain demo. A step the page cannot show does nothing. */
  var TRY_STEPS = ["headline", "style", "sample"];
  function tryStepName() {
    var value = null;
    try { value = new URLSearchParams(window.location.search).get(TRY_PARAM); } catch (e) { value = null; }
    return value && TRY_STEPS.indexOf(value) >= 0 ? value : null;
  }
  /* The page's headline: the first words inside its h1, else the first heading-like field of its own sections. */
  function tryHeadline() {
    var found = null;
    slots.forEach(function (s) {
      if (!found && s.field.kind === "text" && s.target === pagePath && !isDoc(s) && /^\/blocks\/\d+\//.test(String(s.full)) && s.node.closest("h1")) found = s;
    });
    slots.forEach(function (s) {
      if (!found && s.field.kind === "text" && s.target === pagePath && !isDoc(s) && /^\/blocks\/\d+\//.test(String(s.full)) && (/^H[1-3]$/.test(s.node.tagName) || /\/(title|heading|headline)$/.test(String(s.full)))) found = s;
    });
    return found;
  }
  function tryStepRun(step) {
    if (step === "headline") {
      var slot = tryHeadline();
      var ctx = slot ? ctxFor(slot.node) : null;
      if (!ctx) return;
      slot.node.scrollIntoView({ block: "center", behavior: "auto" });
      openThing(ctx);
    } else if (step === "style") {
      openSheet({ node: ui.changesBtn, mark: null, kind: "page", slot: null, heading: "Style", note: "", sectionKey: null, sectionName: "", href: "", bare: true });
      styleView(sh.ctx);
    } else if (step === "sample" && trySample) trySample();
  }
  var tryBaseBegin = begin;
  begin = function (res) {
    tryBaseBegin(res);
    var step = tryStepName();
    if (!step) return;
    // The step runs once: its value leaves the address (other query words and the hash stay), so a reload is the plain demo.
    try {
      var params = new URLSearchParams(window.location.search);
      params.delete(TRY_PARAM);
      var rest = params.toString();
      window.history.replaceState(window.history.state, "", window.location.pathname + "?" + TRY_PARAM + (rest ? "&" + rest : "") + window.location.hash);
    } catch (e) { /* no history */ }
    // A short wait lets the page settle and the sheet's opening motion play from rest before the step opens its screen.
    window.setTimeout(function () { if (!tour && !dead) tryStepRun(step); }, 450);
  };


  /* The ask box is in the sheet. Its credits are the demo's own, read fresh each time; the Turnstile widget is slotted into the ask box, which is on every screen. */
  if (BOOT.ask) {
    ASKHOOK.credits = function () { return T.status ? tryCredits() : null; };
    EXTRA.fileOnly = true;
    var tryAiBuildUi = buildUi;
    buildUi = function () {
      tryAiBuildUi();
      var hint = el("p", "help", "Cloudflare needs you to confirm you are a person. Complete the check below, then wait.");
      hint.hidden = true;
      T.tsHint = hint;
      var slot = document.createElement("slot");
      slot.setAttribute("name", "hl-try-ts");
      line.wrap.insertBefore(hint, line.strip);
      line.wrap.insertBefore(slot, line.strip);
    };
    var tryBaseAskRender = askRender;
    askRender = function () {
      if (T.status) ask.credits = tryCredits();
      tryBaseAskRender();
    };
  }

`;

// The looks layer of the owner's editor (build 12, "Pristine by construction"), put in at /*HL_LOOKS*/: Publish first checks how the
// changes look (the measure pass, the words and the outside links), says what is worth a look, then shows the review.
// Runs inside the editor's own function (script.ts), after the ask box; the demo has a twin in ../try-it/layers/.
// Same rules as script.ts: plain ES2020, no backticks or dollar-brace, nodes only through createElement and textContent.
export const LOOKS_SCRIPT = String.raw`  /* ---------- Publish: does it look right, then the review ---------- */

  /* run: the pass in hand (another number means it was skipped or closed); links: what each outside address answered; frames: the measuring frames that stand now. */
  var LG = { run: 0, links: {}, frames: [], shorten: null, leaving: false, at: 0 };
  var LG_SHOWN = 8;
  var LG_PAGES = 5;
  var LG_THINGS = 60;
  var LG_MS = 8000;
  var LG_ALL_MS = 12000;
  /* Worst first. */
  var LG_RANK = { fit: 0, link: 1, placeholder: 2, "zero-price": 3, caps: 4, alt: 5 };
  var LG_NARROW = "Measured at this screen's width only.";
  var LG_TIME = "It takes about five minutes. You can close this.";
  var LG_GOTO = "hl-edit-looks";
  var LG_FIELD = /^\/blocks\/(\d+)\/content(\/.+)$/;

  var lgBaseCss = css;
  css = function () {
    return lgBaseCss() + [
      ".lwarns{list-style:none;margin:0;padding:0}",
      ".lwarn{padding:10px 0;border-bottom:1px solid " + C.line + "}",
      ".lwarn p{margin:0;overflow-wrap:anywhere}",
      ".lwarn .lname{font-weight:600}",
      ".lwarn .acts{margin-top:6px;align-items:center}",
      ".lwarn .acts button{white-space:nowrap}",
      ".lwarn .opt2{margin-top:6px}",
      ".lgood{display:flex;align-items:center;gap:6px;margin:0 0 6px;font-weight:600;color:" + C.good + "}",
      ".lgood svg{flex:none}",
      ".lfold{margin:4px 0 8px}",
      ".lfold summary{min-height:44px;display:flex;align-items:center;cursor:pointer;color:" + C.acc2 + ";font-weight:600}",
      ".lfold summary::before{content:'+';width:1.25em;flex:none}",
      ".lfold[open] summary::before{content:'\\2212'}",
      ".lfold summary:focus-visible{outline:3px solid " + C.acc + ";outline-offset:2px}",
      ".lfold dl{margin:0 0 10px;overflow-wrap:anywhere}",
      ".lfold dt{font-size:.9375rem;color:" + C.muted + "}",
      ".lfold dd{margin:0 0 4px}",
      /* The one thing to do next stays in sight under a long list. */
      ".lfoot{position:sticky;bottom:-12px;margin:0 -16px -12px;padding:10px 16px 12px;background:" + C.white + ";border-top:1px solid " + C.line + "}",
      ".lfoot .acts{margin-top:0}",
      ".lfoot .acts button{flex:1 1 auto;white-space:nowrap}",
      ".lfoot .help{margin:0 0 8px}",
      ".lfoot .err:not(:empty){margin:0 0 8px}"
    ].join("");
  };

  /* ---------- the measure pass: the page's own HTML in frames of the editor's making, never a page of the site in a frame ---------- */

  function lgWait(ms, value) {
    return new Promise(function (resolve) { window.setTimeout(function () { resolve(value); }, ms); });
  }
  /* The word of a change on another page, from the name it goes by ("Question 2, answer"). */
  function lgWord(label) {
    return cap(String(label || "Words").split(", ").pop());
  }
  function lgSlot(key) {
    for (var i = 0; i < slots.length; i++) if (slots[i].full === key && slots[i].node.isConnected) return slots[i];
    return null;
  }
  /* Every change the draft holds, apart from those in a part of this page that is taken out. */
  function lgEdits() {
    return ((st && st.draft && st.draft.edits) || []).filter(function (e) {
      var m = e.page === pagePath ? /^\/blocks\/([^\/]+)\//.exec(String(e.pointer)) : null;
      var entry = m ? entryByKey(m[1]) : null;
      return !(entry && entry.removed);
    });
  }
  /* The changed words, page by page: this page's from what it shows (a document's words too), another page's from the draft. */
  function lgThings() {
    var pages = {};
    var n = 0;
    var add = function (path, thing) {
      if (!pages[path]) {
        if (Object.keys(pages).length >= LG_PAGES) return;
        pages[path] = [];
      }
      if (n >= LG_THINGS) return;
      n += 1;
      pages[path].push(thing);
    };
    slots.forEach(function (s) {
      if (s.field.kind === "text" && edits[s.full] && s.node.isConnected && shown(s) !== "") add(pagePath, { key: s.full, page: s.target, pointer: s.ptr, word: s.field.word, node: s.node });
    });
    lgEdits().forEach(function (e) {
      var m = LG_FIELD.exec(String(e.pointer));
      if (!m || e.page === pagePath || String(e.page).charAt(0) !== "/" || typeof e.value !== "string" || e.value.trim() === "" || /\/(href|style|hidden|variant)$/.test(e.pointer)) return;
      add(e.page, { key: e.page + e.pointer, page: e.page, pointer: e.pointer, word: lgWord(e.label), block: m[1], field: m[2], text: e.value });
    });
    return pages;
  }
  /* A copy that runs nothing and asks for nothing but the site's own style sheets, fonts and photos. */
  function lgCopy(root) {
    root.querySelectorAll("script,noscript,template,iframe,object,embed,video,audio,base,meta[http-equiv],link:not([rel=stylesheet]),#hl-edit-host").forEach(function (n) { n.remove(); });
    root.querySelectorAll("img,source").forEach(function (n) {
      ["src", "srcset"].forEach(function (name) {
        var at = n.getAttribute(name);
        if (at !== null && !/^\/(?!\/|owner\/)/.test(at)) n.removeAttribute(name);
      });
    });
    root.querySelectorAll("details").forEach(function (d) { d.setAttribute("open", ""); });
    root.style.overflow = "hidden";
    root.style.paddingRight = "";
    return root;
  }
  function lgHere(things) {
    things.forEach(function (t, i) { t.node.setAttribute("data-hl-m", String(i)); });
    var root = document.documentElement.cloneNode(true);
    things.forEach(function (t) { t.node.removeAttribute("data-hl-m"); });
    return lgCopy(root);
  }
  function lgThere(path, things) {
    return fetch(path, { credentials: "same-origin", headers: { accept: "text/html" } }).then(function (response) {
      return response.ok ? response.text() : "";
    }).then(function (text) {
      if (text === "") return null;
      var doc = new DOMParser().parseFromString(text, "text/html");
      var any = false;
      things.forEach(function (t, i) {
        var wrap = doc.querySelector('[data-hl-page] [data-hl-b="' + t.block + '"]');
        var node = null;
        if (wrap) wrap.querySelectorAll("[data-hl-f]").forEach(function (n) { if (!node && n.getAttribute("data-hl-f") === t.field && !n.closest("[data-hl-doc]")) node = n; });
        if (!node) return;
        any = true;
        renderText(node, node.getAttribute("data-hl-arrow") ? t.text.slice(0, -1).trimEnd() : t.text);
        node.setAttribute("data-hl-m", String(i));
      });
      if (!any) return null;
      doc.documentElement.className = document.documentElement.className;
      return lgCopy(doc.documentElement);
    });
  }
  function lgSweep() {
    LG.frames.forEach(function (f) { f.remove(); });
    LG.frames = [];
  }
  /* One hidden frame: an empty page of the editor's own, then a copy of the page's nodes in it (never a string of HTML). Ready when its styles and fonts are in, or after three seconds of each. */
  function lgFrame(root, width, mine) {
    var f = el("iframe", "");
    f.setAttribute("sandbox", "allow-same-origin");
    f.setAttribute("aria-hidden", "true");
    f.setAttribute("tabindex", "-1");
    f.style.cssText = "position:fixed;top:0;left:-30000px;width:" + width + "px;height:900px;border:0;visibility:hidden;pointer-events:none";
    var once = function (node) {
      return new Promise(function (resolve) { ["load", "error"].forEach(function (name) { node.addEventListener(name, resolve, { once: true }); }); });
    };
    var up = once(f);
    f.srcdoc = "<!DOCTYPE html><title>Check</title>";
    LG.frames.push(f);
    mine.push(f);
    ui.root.appendChild(f);
    return Promise.race([up, lgWait(3000)]).then(function () {
      var doc = f.contentDocument;
      /* A browser that did not take the page above leaves an old-style blank one, which lays words out differently. */
      if (!doc || doc.compatMode !== "CSS1Compat") return null;
      var copy = doc.importNode(root, true);
      var styles = Array.prototype.map.call(copy.querySelectorAll("link[rel=stylesheet]"), once);
      doc.replaceChild(copy, doc.documentElement);
      return Promise.race([Promise.all(styles), lgWait(3000)]).then(function () {
        /* Asking for a size lays the page out, which is what starts its fonts. */
        return copy.offsetWidth > 0 && doc.fonts ? Promise.race([doc.fonts.ready, lgWait(3000)]) : null;
      }).then(function () { return doc.documentElement.clientWidth > 0 ? doc : null; });
    });
  }
  /* How many lines the words take, and whether they run past the box that holds them; null when they are not on the page to see. */
  function lgMeasure(node) {
    var doc = node.ownerDocument;
    var win = doc.defaultView;
    var range = doc.createRange();
    range.selectNodeContents(node);
    var rects = Array.prototype.slice.call(range.getClientRects()).filter(function (q) { return q.width > 1 && q.height > 1; });
    if (rects.length === 0) return null;
    rects.sort(function (a, b) { return a.top - b.top; });
    var lines = 0;
    var bottom = -Infinity;
    var left = Infinity;
    var right = -Infinity;
    rects.forEach(function (q) {
      if ((q.top + q.bottom) / 2 > bottom) { lines += 1; bottom = q.bottom; }
      left = Math.min(left, q.left);
      right = Math.max(right, q.right);
    });
    var past = function (a, b) { return right > b + 1.5 || left < a - 1.5; };
    var pastBox = function (n) { var q = n.getBoundingClientRect(); return past(q.left, q.right); };
    var box = node;
    while (box.parentElement && /^(inline|contents)$/.test(win.getComputedStyle(box).display)) box = box.parentElement;
    var control = node.closest("a,button");
    var overflow = pastBox(box) || (!!control && win.getComputedStyle(control).display !== "inline" && pastBox(control));
    for (var a = box; a && a !== doc.body && a !== doc.documentElement; a = a.parentElement) {
      var ox = win.getComputedStyle(a).overflowX;
      /* A row that scrolls sideways holds words that are past the screen on purpose. */
      if (ox === "auto" || ox === "scroll") return { lines: lines, overflow: overflow };
      if ((ox === "hidden" || ox === "clip") && pastBox(a)) overflow = true;
    }
    return { lines: lines, overflow: overflow || past(0, doc.documentElement.clientWidth) };
  }
  /* The warnings by the changed thing's key, a phone's before a wide screen's. Never fails: what could not be measured is only said. */
  function lgFit(run, out) {
    var pages = lgThings();
    var judge = function (t, node, at) {
      var m = node ? lgMeasure(node) : null;
      var line = m ? HLPristine.fitWarning(t.word, at, m) : null;
      if (line && (!out.fit[t.key] || at === "phone")) out.fit[t.key] = { thing: t, line: line };
    };
    var one = function (path) {
      var things = pages[path];
      var here = path === pagePath;
      var mine = [];
      return Promise.resolve().then(function () { return here ? lgHere(things) : lgThere(path, things); }).then(function (root) {
        if (!root || run !== LG.run) return null;
        return Promise.all([lgFrame(root, 390, mine), lgFrame(root, 1440, mine)]).then(function (docs) {
          if (run !== LG.run) return;
          docs.forEach(function (doc, i) {
            if (!doc) return;
            things.forEach(function (t, k) { judge(t, doc.querySelector('[data-hl-m="' + k + '"]'), i === 0 ? "phone" : "wide"); });
          });
          if (docs[0] && docs[1]) return;
          throw new Error("no frame");
        });
      }).catch(function () {
        if (run !== LG.run) return;
        out.narrow = true;
        if (here) things.forEach(function (t) { judge(t, t.node, window.innerWidth <= 640 ? "phone" : "wide"); });
      }).then(function () { mine.forEach(function (f) { f.remove(); }); });
    };
    return Promise.race([
      Object.keys(pages).reduce(function (before, path) {
        return before.then(function () { return run === LG.run && !out.late ? one(path) : null; });
      }, Promise.resolve()).then(function () { out.measured = !out.late; }),
      lgWait(LG_MS).then(function () { if (!out.measured && run === LG.run) { out.late = true; lgSweep(); } })
    ]);
  }

  /* ---------- what is worth a line ---------- */

  /* The outside addresses among the changes. */
  function lgLinks() {
    var list = [];
    lgEdits().forEach(function (e) {
      if (typeof e.value === "string" && /\/(href|url)$/.test(String(e.pointer))) list.push({ page: e.page, pointer: e.pointer, href: e.value, label: e.label });
      else if (e.pointer === "/social" && Array.isArray(e.value)) e.value.forEach(function (s) { if (s && typeof s.url === "string") list.push({ page: e.page, pointer: e.pointer, href: s.url, label: "Link" }); });
    });
    return list;
  }
  /* The Worker's answer: which of these addresses are dead, and what is worth a line about the draft's words. */
  function lgAsk(links) {
    return api("POST", "/owner/edit/looks", { links: links.map(function (l) { return l.href; }).filter(HLPristine.checkable).slice(0, 40) });
  }
  function lgKey(page, pointer) {
    return page === pagePath ? pointer : page + pointer;
  }
  function lgName(word, text) {
    var w = cutWords(text, 40);
    return w === "" ? word : word + " \u201c" + w + "\u201d";
  }
  /* A new photo that kept the old one's description. */
  function lgPhotos() {
    return lgEdits().filter(function (e) {
      return e.value && e.before && typeof e.value.src === "string" && typeof e.before.src === "string" && e.value.src !== e.before.src && typeof e.value.alt === "string" && e.value.alt.trim() !== "" && e.value.alt === e.before.alt;
    });
  }
  function lgCollect(out, links) {
    var list = [];
    var add = function (kind, page, pointer, name, line, fix) {
      list.push({ kind: kind, page: page, pointer: pointer, key: lgKey(page, pointer), name: name, line: line, fix: fix || null });
    };
    Object.keys(out.fit).forEach(function (key) {
      var t = out.fit[key].thing;
      var slot = t.page === pagePath ? lgSlot(key) : null;
      add("fit", t.page, t.pointer, lgName(t.word, slot ? visible(slot, shown(slot)) : t.node ? t.node.textContent : t.text), out.fit[key].line, slot && (LG.shorten || suggestOk(slot)) ? { act: "shorten", label: "Shorten it for me", cost: LG.shorten ? "Sample" : "uses 1 ask" } : null);
    });
    links.forEach(function (l) {
      if (!LG.links[l.href]) return;
      var button1 = /\/href$/.test(l.pointer);
      var label = button1 ? lgSlot(lgKey(l.page, l.pointer.replace(/\/href$/, "/label"))) : null;
      var can = button1 && (l.page !== pagePath ? l.page.charAt(0) === "/" : !!label && linkable(label));
      add("link", l.page, l.pointer, label ? lgName("Button", visible(label, shown(label))) : button1 ? "Button" : cap(String(l.label || "Link")), (button1 ? "This button's" : "This link's") + " address doesn't answer: " + cut(HLWords.placeName(l.href, []), 60), can ? { act: "link", label: "Fix the link" } : null);
    });
    (Array.isArray(out.words) ? out.words : []).forEach(function (w) {
      add(w.id, w.page, w.pointer, lgName(w.word, w.text), w.line, w.fix ? { act: "words", label: w.fix.label, value: w.fix.value } : null);
    });
    lgPhotos().forEach(function (e) {
      add("alt", e.page, e.pointer, lgName("Photo", e.value.alt), "New photo, old description. Still right?", String(e.page).charAt(0) === "/" || lgSlot(lgKey(e.page, e.pointer)) ? { act: "alt", label: "Change the description" } : null);
    });
    return list.map(function (w, i) { return { w: w, i: i }; }).sort(function (a, b) { return LG_RANK[a.w.kind] - LG_RANK[b.w.kind] || a.i - b.i; }).map(function (x) { return x.w; });
  }
  /* The whole pass. good is true only when everything was looked at and nothing is worth a line. */
  function lgPass(run) {
    var out = { fit: {}, narrow: false, measured: false, late: false, words: null, whole: false };
    var links = lgLinks();
    var ask = lgAsk(links.filter(function (l) { return LG.links[l.href] === undefined; })).then(function (res) {
      if (!res || !res.ok) return;
      links.forEach(function (l) { if (LG.links[l.href] === undefined) LG.links[l.href] = ""; });
      (res.dead || []).forEach(function (d) { LG.links[d.href] = d.why; });
      out.words = res.words || [];
      out.whole = !res.skipped;
      out.note = res.note || "";
    }).catch(function (err) { if (isSignin(err)) throw err; });
    return Promise.race([Promise.all([lgFit(run, out), ask]), lgWait(LG_ALL_MS)]).then(function () {
      var found = lgCollect(out, links);
      return { found: found, note: [out.narrow ? LG_NARROW : "", out.note || ""].filter(Boolean).join(" "), good: found.length === 0 && out.whole && out.measured };
    });
  }

  /* ---------- the screens: checking, before you publish, ready to publish ---------- */

  function lgOpen() {
    if (sh.open && sh.ctx && sh.ctx.looks) return;
    var ctx = lineCtx();
    ctx.node = ui.review;
    ctx.list = true;
    ctx.looks = true;
    openSheet(ctx);
  }
  /* One screen of the way to Publish: no Back (each comes from the one before it on its own), as tall as it needs. Leaving it for anything but the next one stops the pass. */
  function lgScreen(spec) {
    lgOpen();
    LG.leaving = true;
    var run = LG.run;
    spec.onLeave = function () { if (!LG.leaving && LG.run === run) { LG.run += 1; lgSweep(); } };
    showView(spec);
    LG.leaving = false;
    sh.err = spec.err || null;
    sh.back.hidden = true;
    sh.dlg.classList.add("own");
    if (spec.focus) spec.focus.focus({ preventScroll: true });
  }
  function lgErr() {
    var err = el("p", "err");
    err.setAttribute("role", "alert");
    return err;
  }
  function lgStop(message, err) {
    LG.run += 1;
    lgSweep();
    closeSheet({});
    if (err) failed(err); else say(message);
  }
  /* "It goes on your site when you tap Publish." has had its say once Publish is tapped. */
  function lgHush() {
    if (ui.savedTimer) window.clearTimeout(ui.savedTimer);
    ui.savedTimer = 0;
    ui.savedWaits = false;
    ui.saved.textContent = "";
  }
  function reviewDraft() {
    if (!st || dead || session) return;
    say("");
    lgHush();
    dropAlso(true);
    if (showBefore) toggleBefore();
    LG.run += 1;
    /* Each press of Publish asks the outside addresses again. */
    LG.links = {};
    var run = LG.run;
    var skip = button("Skip the check", "", function () {
      if (run !== LG.run) return;
      LG.run += 1;
      lgSweep();
      skip.setAttribute("aria-disabled", "true");
      lgReview(LG.run, false, "");
    });
    skip.setAttribute("data-act", "skip");
    var err = lgErr();
    lgScreen({ id: "checking", title: "Checking how it looks\u2026", nodes: [skip, err], err: err, focus: skip });
    refresh().then(function () { return run === LG.run ? lgPass(run) : null; }).then(function (res) {
      if (!res || run !== LG.run) return;
      if (res.found.length === 0) lgReview(run, res.good, res.note);
      else lgBefore(run, res, 0);
    }).catch(function (e) {
      if (run !== LG.run) return;
      if (isSignin(e)) lgStop("", e); else lgReview(run, false, "");
    });
  }
  /* Asks for the change list and shows it. The hard stops are the review's own, in its own words. */
  function lgReview(run, good, note) {
    return api("POST", "/owner/edit/review").then(function (res) {
      if (run !== LG.run) return;
      if (!res.ok) { lgStop(words(res.problems, res.message)); return; }
      openReview(res, "", true, good, note);
    }).catch(function (e) { if (run === LG.run) lgStop("", e); });
  }
  function lgShow(w) {
    var key = w.key.replace(/\/href$/, "/label");
    var target = foundNode(key) ? key : "";
    /* The address is saved as a whole, and shows line by line. */
    if (!target) slots.forEach(function (s) { if (!target && s.full.indexOf(key + "/") === 0 && s.node.isConnected) target = s.full; });
    if (target || w.page === pagePath) { showRow({ href: pagePath, target: target || key }); return; }
    if (w.page.charAt(0) === "/") { showRow({ href: w.page, target: w.pointer.replace(/\/href$/, "/label") }); return; }
    if (w.page === "settings:business") { businessView(sh.ctx); return; }
    /* Something new that no page shows yet stands in the list of changes. */
    changesView();
  }
  /* The screen that changes a link or a description, on this page. */
  function lgFixHere(act, key) {
    var slot = lgSlot(act === "link" ? key.replace(/\/href$/, "/label") : key);
    var ctx = slot ? ctxFor(slot.node) : null;
    if (!ctx) return false;
    ctx.slot = slot;
    if (act === "link") openSheet(ctx, "goes");
    else { openSheet(ctx); altView(slot); }
    return true;
  }
  function lgFixGo(w) {
    if (lgFixHere(w.fix.act, w.key)) return;
    if (w.page === pagePath || w.page.charAt(0) !== "/") { lgShow(w); return; }
    try { sessionStorage.setItem(LG_GOTO, JSON.stringify({ path: w.page, act: w.fix.act, key: w.pointer })); } catch (e) { /* no storage */ }
    leaveTo(pageHref(w.page));
  }
  /* A fix is kept like any change (one step of Undo), then everything is looked at again. */
  function lgFixed(run, w, value, btn, err) {
    if (btn.getAttribute("aria-disabled") === "true") return;
    btn.setAttribute("aria-disabled", "true");
    err.textContent = "";
    api("POST", "/owner/edit/draft", { page: w.page, pointer: w.pointer, value: value }).then(function (res) {
      if (run !== LG.run) return refresh();
      if (!res.ok) { btn.removeAttribute("aria-disabled"); err.textContent = words(res.problems, res.message || "That could not be saved."); return null; }
      return refresh().then(function () { return lgPass(run); }).then(function (next) {
        if (run !== LG.run) return null;
        announce(CHANGED);
        if (next.found.length === 0) return lgReview(run, next.good, next.note);
        lgBefore(run, next, LG.at || 0);
        return null;
      });
    }).catch(function (e) {
      if (run !== LG.run) return;
      btn.removeAttribute("aria-disabled");
      if (isSignin(e)) lgStop("", e); else err.textContent = NETWORK;
    });
  }
  /* Up to three shorter versions under the warning; the one picked is the change. */
  function lgShorten(run, w, btn, host, err) {
    if (btn.getAttribute("aria-disabled") === "true") return;
    var slot = lgSlot(w.key);
    if (!slot) return;
    var now = String(visible(slot, shown(slot)));
    err.textContent = "";
    btn.setAttribute("aria-disabled", "true");
    clear(host);
    host.appendChild(el("p", "help", "Working on it"));
    if (!LG.shorten) EXTRA.nodes().forEach(function (n) { host.appendChild(n); });
    (LG.shorten ? LG.shorten(slot, now) : ASKHOOK.suggest(slot, "shorter", now)).then(function (res) {
      if (run !== LG.run || !host.isConnected) return;
      clear(host);
      btn.removeAttribute("aria-disabled");
      var fits = [];
      (res && res.outcome === "options" && Array.isArray(res.options) ? res.options : []).forEach(function (o) {
        var one = typeof o === "string" ? stripArrow(slot, o) : "";
        if (one !== "" && one.length < now.length && one.length <= room(slot) && fits.indexOf(one) < 0 && fits.length < 3) fits.push(one);
      });
      if (fits.length === 0) { err.textContent = res && res.outcome !== "options" && res.message ? res.message : "No shorter version fit. Shorten it yourself, or try again."; return; }
      fits.forEach(function (one) {
        var b = button(one.replace(/\*\*/g, ""), "opt2", function () { lgFixed(run, w, postedFor(slot, one), b, err); });
        b.setAttribute("data-act", "shorter");
        host.appendChild(b);
      });
      announce(fits.length === 1 ? "One shorter version." : fits.length + " shorter versions.");
      host.querySelector("button").focus({ preventScroll: true });
      host.scrollIntoView({ block: "nearest" });
    }).catch(function (e) {
      if (run !== LG.run) return;
      clear(host);
      btn.removeAttribute("aria-disabled");
      if (isSignin(e)) lgStop("", e); else err.textContent = NETWORK;
    });
  }
  function lgBefore(run, res, at) {
    var list = el("ul", "lwarns");
    var err = lgErr();
    var firsts = [];
    res.found.slice(0, LG_SHOWN).forEach(function (w, i) {
      var li = el("li", "lwarn");
      li.setAttribute("data-warn", w.kind);
      li.appendChild(el("p", "lname", w.name));
      li.appendChild(el("p", "", w.line));
      var acts = el("div", "acts");
      var more = el("div", "");
      var named = function (b, key) {
        b.setAttribute("data-act", key);
        b.setAttribute("aria-label", b.textContent + ": " + w.name);
        acts.appendChild(b);
        return b;
      };
      firsts.push(named(button("Show me", "", function () { lgShow(w); }), "show"));
      if (w.fix) {
        var fix = named(button(w.fix.label, "", function () {
          LG.at = i;
          if (w.fix.act === "words") lgFixed(run, w, w.fix.value, fix, err);
          else if (w.fix.act === "shorten") lgShorten(run, w, fix, more, err);
          else lgFixGo(w);
        }), "fix");
        if (w.fix.cost) {
          var cost = el("span", "note", w.fix.cost);
          cost.id = "hl-lcost-" + i;
          fix.setAttribute("aria-describedby", cost.id);
          acts.appendChild(cost);
        }
      }
      li.appendChild(acts);
      li.appendChild(more);
      list.appendChild(li);
    });
    var anyway = button("Publish anyway", "primary", function () {
      if (anyway.getAttribute("aria-disabled") === "true") return;
      anyway.setAttribute("aria-disabled", "true");
      lgReview(run, false, "");
    });
    anyway.setAttribute("data-act", "anyway");
    var foot = el("div", "lfoot");
    var two = el("div", "acts");
    two.appendChild(anyway);
    two.appendChild(button("Keep editing", "", function () { closeSheet({}); }));
    foot.appendChild(err);
    foot.appendChild(two);
    var nodes = [list];
    if (res.note) nodes.push(el("p", "help", res.note));
    lgScreen({ id: "before", title: "Before you publish", nodes: nodes.concat([foot]), err: err, focus: firsts[Math.min(at, firsts.length - 1)] });
  }
  /* The old and new words of each change, folded away: the rows already say what will change. */
  function lgFold(rows) {
    var kept = {};
    lgEdits().forEach(function (e) { kept["e:" + e.page + "|" + e.pointer] = e; });
    var dl = el("dl", "");
    var add = function (name, text) {
      dl.appendChild(el("dt", "", name));
      dl.appendChild(el("dd", "", text));
    };
    rows.forEach(function (row) {
      if (typeof row.was !== "string" || row.was === "") return;
      var e = kept[row.id];
      var now = !e ? "" : typeof e.value === "string" ? e.value : e.value && typeof e.value.alt === "string" ? e.value.alt : "";
      var name = e ? e.label : row.text.split(": ")[0];
      add(name + ", old", row.was.replace(/\*\*/g, ""));
      add(name + ", new", now.trim() === "" ? (e ? "Removed" : row.text) : now.replace(/\*\*/g, ""));
    });
    if (!dl.firstChild) return null;
    var fold = el("details", "lfold");
    fold.appendChild(el("summary", "", "See the old and new words"));
    fold.appendChild(dl);
    return fold;
  }
  /* The review: what will change, and one button. An undo's list is about the change it takes back, so what shows on every page is left out of it. */
  function openReview(res, intro, draftReview, good, note) {
    if (!sh.open || !sh.ctx.looks) LG.run += 1;
    var nodes = [];
    if (good) {
      var line = el("p", "lgood");
      line.appendChild(icon("check"));
      line.appendChild(el("span", "", "Looks good."));
      nodes.push(line);
    }
    if (note) nodes.push(el("p", "help", note));
    if (intro) nodes.push(el("p", "snote", intro));
    var every = draftReview ? everyPageLine() : "";
    if (every) nodes.push(el("p", "snote", every));
    /* A brand change is published only after a preview exists: the review made it, and says where it is. */
    if (res.preview) {
      nodes.push(el("p", "snote", "Brand changes show on a preview first."));
      if (typeof res.preview.link === "string") {
        var link = el("a", "", "Open the preview (opens in a new tab)");
        link.setAttribute("href", res.preview.link);
        link.setAttribute("target", "_blank");
        link.setAttribute("rel", "noopener noreferrer");
        var holder = el("p", "");
        holder.appendChild(link);
        nodes.push(holder);
      } else if (res.preview.text) nodes.push(el("p", "snote", String(res.preview.text)));
    }
    /* The same rows the bar's count opens, without Take back; the chat's own list stands only where there are none. */
    var rows = Array.isArray(res.changes) ? res.changes : [];
    if (rows.length > 0) {
      nodes.push(renderChangeList(rows, { label: "What will change" }));
      var fold = lgFold(rows);
      if (fold) nodes.push(fold);
    } else {
      var list = el("pre", "", res.changeList);
      list.setAttribute("tabindex", "0");
      list.setAttribute("aria-label", "The change list");
      nodes.push(list);
    }
    var err = lgErr();
    var foot = el("div", "lfoot");
    var acts = el("div", "acts");
    var go = button("Publish", "primary", function () {
      if (!go.disabled) publish(res.proposal, ctl);
    });
    var ctl = {
      busy: function (on) { go.disabled = on; },
      error: function (text, calm) { err.className = calm ? "err note" : "err"; err.textContent = text || ""; if (text && !go.disabled) go.focus({ preventScroll: true }); },
      close: function () { lgHush(); closeSheet({ noFocus: true }); ui.heading.focus({ preventScroll: true }); }
    };
    acts.appendChild(go);
    [err, el("p", "help", LG_TIME), acts].forEach(function (n) { foot.appendChild(n); });
    lgScreen({ id: "ready", title: "Ready to publish", nodes: nodes.concat([foot]), err: err, focus: go });
    if (good) announce("Looks good. Ready to publish.");
  }

  /* A fix that is on another page: the page opens, then the screen that makes the change. */
  var lgBaseBegin = begin;
  begin = function (res) {
    lgBaseBegin(res);
    var want = null;
    try { want = JSON.parse(sessionStorage.getItem(LG_GOTO) || "null"); sessionStorage.removeItem(LG_GOTO); } catch (e) { want = null; }
    if (want && want.path === pagePath && typeof want.key === "string") window.setTimeout(function () { if (!session && !sh.open) lgFixHere(want.act, want.key); }, 50);
  };`;

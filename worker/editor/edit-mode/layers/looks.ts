// The looks layer of the owner's editor (build 12, "Pristine by construction"), put in at /*HL_LOOKS*/: Publish first checks how the
// changes look (the measure pass, the words and the outside links) and asks for the review, then shows one screen: what is worth a
// look, what will change, and the one button that publishes.
// Runs inside the editor's own function (script.ts), after the ask box; the demo has a twin in ../try-it/layers/.
// Same rules as script.ts: plain ES2020, no backticks or dollar-brace, nodes only through createElement and textContent.
export const LOOKS_SCRIPT = String.raw`  /* ---------- Publish: does it look right, then the review ---------- */

  /* run: the way to Publish in hand (another number means it was closed or taken over); out: the pass in hand; links: what each outside address answered; frames: the measuring frames that stand now; fonts: the fonts the draft has shown; list: the last list of warnings, for Back to the list; wrote: when the draft was last written. */
  var LG = { run: 0, out: null, links: {}, frames: [], fonts: {}, shorten: null, skip: null, leaving: false, list: null, wrote: 0, apart: 1100, label: null, labelWaits: false };
  var LG_SHOWN = 8;
  var LG_PAGES = 5;
  var LG_THINGS = 60;
  var LG_MS = 8000;
  var LG_ALL_MS = 12000;
  /* Worst first. */
  var LG_RANK = { fit: 0, link: 1, placeholder: 2, example: 3, "zero-price": 4, caps: 5, alt: 6, "name-only": 7 };
  var LG_NARROW = "Measured at this screen's width only.";
  var LG_PART = "Some changes could not be checked from this page. You can still publish.";
  var LG_SKIPPED = "You skipped the check.";
  var LG_TIME = "It takes about five minutes. You can close this.";
  var LG_CHECKING = "Checking how it looks\u2026";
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
      /* The sign is drawn, not read out: the browser says whether the fold is open. */
      ".lfold summary::before{content:'+';content:'+' / '';width:1.25em;flex:none}",
      ".lfold[open] summary::before{content:'\\2212';content:'\\2212' / ''}",
      ".lfold summary:focus-visible{outline:3px solid " + C.acc + ";outline-offset:2px}",
      ".lfold dl{margin:0 0 10px;overflow-wrap:anywhere}",
      ".lfold dt{font-size:.9375rem;color:" + C.muted + "}",
      ".lfold dd{margin:0 0 4px}",
      /* The one thing to do next stays in sight under a long list. */
      ".lfoot{position:sticky;bottom:-12px;margin:0 -16px -12px;padding:10px 16px 12px;background:" + C.white + ";border-top:1px solid " + C.line + "}",
      ".lfoot .acts{margin-top:0}",
      ".lfoot .acts button{flex:1 1 auto;white-space:nowrap}",
      ".lfoot .help{margin:0 0 8px}",
      ".lfoot .err:not(:empty){margin:0 0 8px}",
      ".lfoot.flat{position:static}",
      ".publabel{align-self:flex-end;padding:3px 12px;border-radius:14px;text-align:center;background:" + C.acc + ";color:" + C.white + ";font:600 15px/1.3 system-ui,sans-serif;pointer-events:none}"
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
  function lgThings(out) {
    var pages = {};
    var n = 0;
    var add = function (path, thing) {
      if (!pages[path]) {
        if (Object.keys(pages).length >= LG_PAGES) { out.missed = true; return; }
        pages[path] = [];
      }
      if (n >= LG_THINGS) { out.missed = true; return; }
      n += 1;
      pages[path].push(thing);
    };
    slots.forEach(function (s) {
      if (s.field.kind === "text" && edits[s.full] && s.node.isConnected && shown(s) !== "") add(pagePath, { key: s.full, page: s.target, pointer: s.ptr, word: s.field.word, node: s.node });
    });
    lgEdits().forEach(function (e) {
      /* A day (or a day and a time) is written out by the page itself. */
      if (typeof e.value !== "string" || e.value.trim() === "" || /^\d{4}-\d\d-\d\d(T|$)/.test(e.value) || /\/(href|style|hidden|variant|url|endsOn|serviceArea)$/.test(e.pointer)) return;
      /* Words of a document that this page does not show (the brand, the voice and the prices are no words of a page). */
      if (String(e.page).charAt(0) !== "/") { if (!/^settings:(brand|voice|pricing)$/.test(e.page) && !lgSlot(e.page + e.pointer)) out.missed = true; return; }
      if (e.page === pagePath) return;
      var m = LG_FIELD.exec(String(e.pointer));
      if (!m) { if (/^\/blocks\//.test(e.pointer)) out.missed = true; return; }
      add(e.page, { key: e.page + e.pointer, page: e.page, pointer: e.pointer, word: lgWord(e.label), block: m[1], field: m[2], text: e.value });
    });
    /* A new part or item on another page, and a new page or team member that no page shows yet. */
    changeRows().forEach(function (row) {
      var id = String(row.id);
      if ((/^[sl]:/.test(id) && row.href !== pagePath && /^Added /.test(row.text)) || (/^i:/.test(id) && /^Added /.test(row.text)) || (/^p:/.test(id) && id !== "p:" + pagePath)) out.missed = true;
    });
    return pages;
  }
  /* A copy that runs nothing and asks for nothing but the site's own style sheets, fonts and photos. */
  function lgCopy(root) {
    root.querySelectorAll("script,noscript,template,iframe,object,embed,video,audio,base,meta[http-equiv],link:not([rel=stylesheet]),set,animate,animateMotion,animateTransform,#hl-edit-host,[data-hl-strip]").forEach(function (n) { n.remove(); });
    /* The frame's sandbox would stop these too, but the copy holds nothing that could even ask: no handler, no script address, no style sheet from elsewhere. */
    [root].concat(Array.prototype.slice.call(root.querySelectorAll("*"))).forEach(function (n) {
      Array.prototype.slice.call(n.attributes).forEach(function (a) {
        if (/^on/i.test(a.name) || /^javascript:/i.test(a.value.replace(/[\s\u0000-\u001f]/g, ""))) n.removeAttribute(a.name);
      });
      if (n.tagName === "LINK" && new URL(n.getAttribute("href") || "", location.href).origin !== location.origin) n.remove();
    });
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
      /* The draft's colors and fonts are set there. */
      doc.documentElement.style.cssText = document.documentElement.style.cssText;
      return lgCopy(doc.documentElement);
    });
  }
  function lgSweep() {
    LG.frames.forEach(function (f) { f.remove(); });
    LG.frames = [];
  }
  /* A font the draft picked is known to this page only, so a frame is given its own copy of it. */
  var lgBaseFont = loadEditFont;
  loadEditFont = function (role, opt) {
    LG.fonts[role + "/" + opt.id] = { accent: role === "accent", opt: opt };
    lgBaseFont(role, opt);
  };
  function lgFonts(doc) {
    var win = doc.defaultView;
    var used = document.documentElement.style.cssText;
    return Promise.all(Object.keys(LG.fonts).map(function (key) {
      var f = LG.fonts[key];
      if (used.indexOf("HL Edit " + f.opt.name) < 0) return null;
      var face = new win.FontFace("HL Edit " + f.opt.name, "url(" + new URL(f.opt.file, location.href).href + ")", { style: f.accent ? "italic" : "normal", weight: f.accent ? "400" : "400 700" });
      doc.fonts.add(face);
      return face.load().catch(function () { /* the page keeps its own font too */ });
    }));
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
      return Promise.race([Promise.all(styles.concat(lgFonts(doc))), lgWait(3000)]).then(function () {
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
  function lgFit(out) {
    var pages = lgThings(out);
    var seen = {};
    var judge = function (t, node, at) {
      var m = node ? lgMeasure(node) : null;
      if (m) seen[t.key] = true;
      var line = m ? HLPristine.fitWarning(t.word, at, m) : null;
      if (line && (!out.fit[t.key] || at === "phone")) out.fit[t.key] = { thing: t, line: line };
    };
    var one = function (path) {
      var things = pages[path];
      var here = path === pagePath;
      var mine = [];
      return Promise.resolve().then(function () { return here ? lgHere(things) : lgThere(path, things); }).then(function (root) {
        if (!root || out.stop) return null;
        return Promise.all([lgFrame(root, 390, mine), lgFrame(root, 1440, mine)]).then(function (docs) {
          if (out.stop) return;
          docs.forEach(function (doc, i) {
            if (!doc) return;
            things.forEach(function (t, k) { judge(t, doc.querySelector('[data-hl-m="' + k + '"]'), i === 0 ? "phone" : "wide"); });
          });
          if (docs[0] && docs[1]) return;
          throw new Error("no frame");
        });
      }).catch(function () {
        if (out.stop) return;
        out.narrow = true;
        if (here) things.forEach(function (t) { judge(t, t.node, window.innerWidth <= 640 ? "phone" : "wide"); });
      }).then(function () {
        mine.forEach(function (f) { f.remove(); });
        things.forEach(function (t) { if (!seen[t.key] && !(t.node && t.node.closest("[data-hl-sect=hidden],[data-hl-item=hidden],[data-hl-item=removed]"))) out.missed = true; });
      });
    };
    return Promise.race([
      Object.keys(pages).reduce(function (before, path) {
        return before.then(function () { return out.stop ? null : one(path); });
      }, Promise.resolve()).then(function () { out.measured = !out.stop; }),
      lgWait(LG_MS).then(function () { if (!out.measured) lgHalt(out); })
    ]);
  }
  /* Ends a pass where it is; what it found so far stands. */
  function lgHalt(out) {
    if (!out) return;
    out.stop = true;
    if (out === LG.out) lgSweep();
  }

  /* ---------- what is worth a line ---------- */

  /* Where the links written in a text go: an owner's link in words is checked as a button's is. */
  function lgWordLinks(tokens) {
    var found = [];
    tokens.forEach(function (t) {
      if (t.kind === "link") found.push(t.href);
      else if (t.kind === "list") t.items.forEach(function (item) { found = found.concat(lgWordLinks(item)); });
    });
    return found;
  }
  /* The outside addresses among the changes. */
  function lgLinks() {
    var list = [];
    var post = function (key, body) {
      HLPost.nodesFromBody(Array.isArray(body) ? body : []).forEach(function (n) {
        (n.runs || []).forEach(function (line) { line.forEach(function (r) { if (r.href) list.push({ page: key, pointer: "/body", href: r.href, label: "Link" }); }); });
      });
    };
    ((st && st.items) || []).forEach(function (it) { if (it.post) post("item:" + it.key, it.post.body); });
    lgEdits().forEach(function (e) {
      if (e.pointer === "/body") { post(e.page, e.value); return; }
      if (typeof e.value === "string" && /\/(href|url)$/.test(String(e.pointer))) list.push({ page: e.page, pointer: e.pointer, href: e.value, label: e.label });
      else if (typeof e.value === "string") lgWordLinks(HLMarks.tokenize(e.value, ["bold", "italic", "link", "list", "newline"])).forEach(function (href) { list.push({ page: e.page, pointer: e.pointer, href: href, label: "Link" }); });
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
  /* A new photo that kept the old one's description, unless the owner read it and saved it as it was. */
  function lgPhotos() {
    var kept = altKept();
    return lgEdits().filter(function (e) {
      return e.value && kept.indexOf(e.value.src) < 0 && e.before && typeof e.value.src === "string" && typeof e.before.src === "string" && e.value.src !== e.before.src && typeof e.value.alt === "string" && e.value.alt.trim() !== "" && e.value.alt === e.before.alt;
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
      add("fit", t.page, t.pointer, lgName(t.word, slot ? visible(slot, shown(slot)) : t.node ? t.node.textContent : t.text), out.fit[key].line, slot && (LG.shorten || suggestOk(slot)) ? { act: "shorten", label: "Shorten it for me", cost: askCost(1) } : null);
    });
    links.forEach(function (l) {
      if (!LG.links[l.href]) return;
      var button1 = /\/href$/.test(l.pointer);
      var label = button1 ? lgSlot(lgKey(l.page, l.pointer.replace(/\/href$/, "/label"))) : null;
      var can = button1 && (l.page !== pagePath ? l.page.charAt(0) === "/" : !!label && linkable(label));
      add("link", l.page, l.pointer, label ? lgName("Button", visible(label, shown(label))) : lgName(button1 ? "Button" : cap(String(l.label || "Link")), HLWords.placeName(l.href, [])), (button1 ? "This button's" : "This link's") + " address doesn't answer: " + cut(HLWords.placeName(l.href, []), 60), can ? { act: "link", label: "Fix the link" } : null);
    });
    (Array.isArray(out.words) ? out.words : []).forEach(function (w) {
      add(w.id, w.page, w.pointer, lgName(w.word, w.text), w.line, w.fix ? { act: "words", label: w.fix.label, value: w.fix.value } : null);
    });
    lgPhotos().forEach(function (e) {
      add("alt", e.page, e.pointer, lgName("Photo", e.value.alt), "New photo, old description. Still right?", String(e.page).charAt(0) === "/" || lgSlot(lgKey(e.page, e.pointer)) ? { act: "alt", label: "Change the description" } : null);
    });
    return list.map(function (w, i) { return { w: w, i: i }; }).sort(function (a, b) { return LG_RANK[a.w.kind] - LG_RANK[b.w.kind] || a.i - b.i; }).map(function (x) { return x.w; });
  }
  /* The addresses one request asks about: the Worker takes the first ten different ones and leaves the rest, which are asked in the next look. */
  function lgAsked(links) {
    return links.map(function (l) { return l.href; }).filter(function (h, i, all) { return HLPristine.checkable(h) && all.indexOf(h) === i; }).slice(0, 10);
  }
  /* The whole pass. good is true only when every changed thing was looked at and nothing is worth a line; part when something was not. */
  function lgPass() {
    lgHalt(LG.out);
    var out = { fit: {}, narrow: false, measured: false, missed: false, stop: false, words: null, whole: false };
    LG.out = out;
    var links = lgLinks();
    var fresh = links.filter(function (l) { return LG.links[l.href] === undefined; });
    var ask = lgAsk(fresh).then(function (res) {
      if (!res || !res.ok) return;
      var asked = lgAsked(fresh);
      fresh.forEach(function (l) { if (!res.skipped || !HLPristine.checkable(l.href) || asked.indexOf(l.href) >= 0) LG.links[l.href] = ""; });
      (res.dead || []).forEach(function (d) { LG.links[d.href] = d.why; });
      out.words = res.words || [];
      out.whole = !res.skipped;
      out.note = res.note || "";
    }).catch(function (err) { if (isSignin(err)) throw err; });
    return Promise.race([Promise.all([lgFit(out), ask]), lgWait(LG_ALL_MS)]).then(function () {
      var found = lgCollect(out, links);
      var all = out.whole && out.measured && !out.missed;
      return { found: found, notes: [all ? "" : LG_PART, out.narrow ? LG_NARROW : "", out.note || ""].filter(Boolean), good: found.length === 0 && all };
    });
  }

  /* ---------- the way to Publish: checking, then one screen ---------- */

  function lgOpen() {
    if (sh.open && sh.ctx && sh.ctx.looks) return;
    var ctx = lineCtx();
    ctx.node = ui.review;
    ctx.list = true;
    ctx.looks = true;
    openSheet(ctx);
  }
  /* One screen of the way to Publish: no Back, as tall as it needs. Leaving it for anything but the next one cancels what is on its way. */
  function lgScreen(spec) {
    LG.leaving = true;
    lgOpen();
    spec.onLeave = function () {
      sh.body.style.scrollPaddingBottom = "";
      if (LG.leaving) return;
      LG.run += 1;
      lgHalt(LG.out);
    };
    showView(spec);
    LG.leaving = false;
    sh.err = spec.err || null;
    sh.back.hidden = true;
    sh.dlg.classList.add("own");
    lgPad();
    if (!spec.focus) return;
    spec.focus.focus({ preventScroll: true });
    if (spec.at) { sh.body.scrollTop = spec.scroll || 0; lgInSight(spec.focus); }
  }
  /* The foot covers the end of the list it stands under, so what is scrolled to stops above it. A foot that would take half the screen scrolls with the rest. */
  function lgPad() {
    var foot = sh.body.querySelector(".lfoot");
    if (!foot) return;
    foot.classList.toggle("flat", foot.offsetHeight > sh.body.clientHeight / 2);
    sh.body.style.scrollPaddingBottom = foot.classList.contains("flat") ? "" : foot.offsetHeight + 8 + "px";
  }
  function lgInSight(node) {
    (node.closest("li") || node).scrollIntoView({ block: "nearest" });
    node.scrollIntoView({ block: "nearest" });
  }
  function lgErr() {
    var err = el("p", "err");
    err.setAttribute("role", "alert");
    return err;
  }
  function lgStop(message, err) {
    LG.run += 1;
    lgHalt(LG.out);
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
  function reviewDraft() { lgStart(0); }
  /* at: the row to come back to. */
  function lgStart(at) {
    if (!st || dead || session) return;
    say("");
    lgHush();
    dropAlso(true);
    lgUnlabel();
    if (showBefore) toggleBefore();
    LG.run += 1;
    /* Each press of Publish asks the outside addresses again. */
    LG.links = {};
    var run = LG.run;
    var skip = button("Skip the check", "", function () {
      if (skip.getAttribute("aria-disabled") === "true") return;
      skip.setAttribute("aria-disabled", "true");
      LG.skip();
    });
    skip.setAttribute("data-act", "skip");
    var err = lgErr();
    var skipped = new Promise(function (resolve) {
      LG.skip = function () { lgHalt(LG.out); resolve({ found: [], notes: [LG_SKIPPED], good: false }); };
    });
    lgScreen({ id: "checking", title: LG_CHECKING, nodes: [skip, err], err: err, focus: skip });
    refresh().then(function () { return run === LG.run ? lgLook(run, skipped, at, false) : null; }).catch(function (e) { if (run === LG.run) lgStop("", e); });
  }
  /* The check and the review, side by side: neither waits for the other and the check writes nothing. A hard stop (the review's own) ends both at once. */
  function lgLook(run, skipped, at, again) {
    var pass = lgPass().catch(function (e) {
      if (isSignin(e)) throw e;
      return { found: [], notes: [LG_PART], good: false };
    });
    var review = lgReview().then(function (res) {
      if (!res.ok) throw { stop: words(res.problems, res.message) };
      return res;
    });
    return Promise.all([skipped ? Promise.race([pass, skipped]) : pass, review]).then(function (both) {
      if (run === LG.run) lgOne(both[0], both[1], { every: true, at: at, again: again });
    }).catch(function (e) {
      if (run !== LG.run) return;
      if (e && e.stop) lgStop(e.stop); else lgStop("", e);
    });
  }
  /* The review writes the draft, and a store takes one write to a key each second: right after a save it waits that second out. */
  function lgReview() {
    return lgWait(Math.max(0, LG.wrote + LG.apart - Date.now())).then(function () { return api("POST", "/owner/edit/review"); });
  }
  var lgBaseNote = noteSaved;
  noteSaved = function (name, body, res) {
    if (!/^(looks|review|same|status|request|catalog\/check)$/.test(String(name))) LG.wrote = Date.now();
    lgBaseNote(name, body, res);
    if (ui.savedWaits && !lgFlag("shown") && !lgFlag("done")) { lgFlag("shown", true); LG.labelWaits = true; }
  };

  /* ---------- what stands in a warning's row ---------- */

  /* Shows a thing on the page, and leaves a way back to the list above the bar. */
  function lgShow(w, i) {
    if (LG.list) { LG.list.at = i; LG.list.scroll = sh.body.scrollTop; }
    var key = w.key.replace(/\/href$/, "/label");
    var target = foundNode(key) ? key : "";
    /* The address is saved as a whole, and shows line by line. */
    if (!target) slots.forEach(function (s) { if (!target && s.full.indexOf(key + "/") === 0 && s.node.isConnected) target = s.full; });
    /* A page made in this draft has a way of its own to be opened. */
    if (!target && w.page !== pagePath && ((st && st.newPages) || []).some(function (p) { return p.path === w.page; })) {
      if (!lay.inPlace) lgLater(w.page, { act: "list", at: i });
      Promise.resolve(gotoNewPage(w.page)).then(function () { lgBackLine(i); });
      return;
    }
    if (!target && w.page !== pagePath && w.page.charAt(0) === "/") {
      lgLater(w.page, { act: "list", at: i });
      showRow({ href: w.page, target: w.pointer.replace(/\/href$/, "/label") });
      return;
    }
    lgBackLine(i);
    /* A link in a post: the post opens, where the link can be changed. */
    if (w.pointer === "/body") {
      var key1 = w.page.slice(5);
      var post = document.querySelector('[data-hl-newdoc="' + key1 + '"] [role=button]') || document.querySelector('[data-hl-doc="' + w.page + '"] [data-hl-f="/body"]');
      var ctx = post ? ctxFor(post) : null;
      if (ctx) { openThing(ctx); return; }
    }
    if (target || w.page === pagePath) showRow({ href: pagePath, target: target || key });
    /* A business detail opens on the screen that holds it, with its box ready. */
    else if (w.page === "settings:business") {
      if (w.pointer === "/hoursNote") hoursView({});
      else bizView(sh.ctx, w.pointer === "/social" ? "social" : "contact", { focus: w.pointer });
    }
    /* Something new that no page shows yet stands in the list of changes. */
    else changesView();
  }
  /* One quiet line above the bar, like the offers: it waits until the sheet is closed, and goes at the next tap elsewhere. */
  function lgBackLine(i) {
    var box = el("div", "ol");
    box.appendChild(button("Back to the list", "", function () {
      var held = LG.list;
      dropAlso(true);
      /* Nothing was changed since: the screen comes back as it was. */
      if (held && held.wrote === LG.wrote && st.draft.count > 0) {
        LG.run += 1;
        lgOne(held.res, held.review, { every: true, at: held.at, scroll: held.scroll, again: true, quiet: true });
      } else lgStart(typeof i === "number" ? i : 0);
    }));
    ui.alsoWaits = box;
    showAlso();
  }
  function lgLater(path, what) {
    try { sessionStorage.setItem(LG_GOTO, JSON.stringify(Object.assign({ path: path }, what))); } catch (e) { /* no storage */ }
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
  function lgFixGo(w, i) {
    if (lgFixHere(w.fix.act, w.key)) return;
    if (w.page === pagePath || w.page.charAt(0) !== "/") { lgShow(w, i); return; }
    lgLater(w.page, { act: w.fix.act, key: w.pointer });
    leaveTo(pageHref(w.page));
  }
  /* While a fix is on its way, or the publish is, nothing on the screen that changes the site can be pressed. */
  function lgLock(on) {
    sh.body.querySelectorAll("[data-act=fix],[data-act=shorter],[data-act=publish]").forEach(function (b) {
      if (on) b.setAttribute("aria-disabled", "true"); else b.removeAttribute("aria-disabled");
    });
  }
  function lgOff(b) { return b.getAttribute("aria-disabled") === "true"; }
  /* A fix is kept like any change (one step of Undo), then everything is looked at again and the screen changes in place. */
  function lgFixed(w, i, value, host, err) {
    LG.run += 1;
    var run = LG.run;
    lgLock(true);
    err.textContent = "";
    clear(host);
    host.appendChild(el("p", "help", "Checking\u2026"));
    announce("Checking\u2026");
    /* The version that was picked is gone from the row: the cursor waits on the row's own button. */
    var own = host.parentNode ? host.parentNode.querySelector("[data-act=fix]") : null;
    if (own) own.focus({ preventScroll: true });
    var undo = function (text) { clear(host); lgLock(false); err.textContent = text; if (own && own.isConnected) own.focus({ preventScroll: true }); };
    api("POST", "/owner/edit/draft", { page: w.page, pointer: w.pointer, value: value }).then(function (res) {
      if (!res.ok) { if (run === LG.run) undo(whyNot(res, "That wasn't saved")); return null; }
      return refresh().then(function () { return run === LG.run ? lgLook(run, null, i, true) : null; });
    }).catch(function (e) {
      if (run !== LG.run) return;
      if (isSignin(e)) lgStop("", e); else undo(lostWords(e));
    });
  }
  /* Up to three shorter versions under the warning; the one picked is the change. */
  function lgShorten(w, i, btn, host, err) {
    var slot = lgSlot(w.key);
    if (!slot) return;
    var run = LG.run;
    var now = String(visible(slot, shown(slot)));
    err.textContent = "";
    btn.setAttribute("aria-disabled", "true");
    clear(host);
    host.appendChild(el("p", "help", "Asking the AI\u2026"));
    announce("Asking the AI\u2026");
    var over = function () { return run !== LG.run || !host.isConnected; };
    (LG.shorten ? LG.shorten(slot, now) : ASKHOOK.suggest(slot, "shorter", now)).then(function (res) {
      if (over()) return;
      clear(host);
      btn.removeAttribute("aria-disabled");
      var fits = [];
      (res && res.outcome === "options" && Array.isArray(res.options) ? res.options : []).forEach(function (o) {
        var one = typeof o === "string" ? stripArrow(slot, o) : "";
        if (one !== "" && HLMarks.visibleLength(one, marksOf(slot.field)) < HLMarks.visibleLength(now, marksOf(slot.field)) && HLMarks.visibleLength(one, marksOf(slot.field)) <= room(slot) && fits.indexOf(one) < 0 && fits.length < 3) fits.push(one);
      });
      if (fits.length === 0) { err.textContent = res && res.outcome !== "options" && res.message ? res.message : "No shorter version fit. Shorten it yourself, or try again."; return; }
      if (LG.shorten) host.appendChild(el("p", "help", SAMPLE_ANSWER));
      fits.forEach(function (one) {
        var b = button(HLMarks.plainText(one), "opt2", function () { if (!lgOff(b)) lgFixed(w, i, postedFor(slot, one), host, err); });
        b.setAttribute("data-act", "shorter");
        host.appendChild(b);
      });
      announce(fits.length === 1 ? "One shorter version." : fits.length + " shorter versions.");
      host.querySelector("button").focus({ preventScroll: true });
      host.scrollIntoView({ block: "nearest" });
    }).catch(function (e) {
      if (over()) return;
      clear(host);
      btn.removeAttribute("aria-disabled");
      if (isSignin(e)) lgStop("", e); else err.textContent = lostWords(e);
    });
  }
  /* The warnings as a list, each with its sentence and its buttons. firsts gets each row's Show me. */
  function lgWarnings(found, firsts, err) {
    var list = el("ul", "lwarns");
    list.setAttribute("role", "list");
    list.setAttribute("aria-label", "Things to look at");
    found.slice(0, LG_SHOWN).forEach(function (w, i) {
      var li = el("li", "lwarn");
      li.setAttribute("data-warn", w.kind);
      li.appendChild(el("p", "lname", w.name));
      var line = el("p", "", w.line);
      line.id = "hl-lline-" + i;
      li.appendChild(line);
      var acts = el("div", "acts");
      var more = el("div", "");
      var named = function (b, key) {
        b.setAttribute("data-act", key);
        b.setAttribute("aria-label", b.textContent + ": " + w.name);
        b.setAttribute("aria-describedby", line.id);
        acts.appendChild(b);
        return b;
      };
      firsts.push(named(button("Show me", "", function () { lgShow(w, i); }), "show"));
      if (w.fix) {
        var fix = named(button(w.fix.label, "", function () {
          if (lgOff(fix)) return;
          if (w.fix.act === "words") lgFixed(w, i, w.fix.value, more, err);
          else if (w.fix.act === "shorten") lgShorten(w, i, fix, more, err);
          else lgFixGo(w, i);
        }), "fix");
        if (w.fix.cost) {
          var cost = el("span", "note", w.fix.cost);
          cost.id = "hl-lcost-" + i;
          fix.setAttribute("aria-describedby", line.id + " " + cost.id);
          acts.appendChild(cost);
        }
      }
      li.appendChild(acts);
      li.appendChild(more);
      list.appendChild(li);
    });
    return list;
  }
  /* The old and new words of each change, folded away: the rows already say what will change. */
  function lgFold(rows) {
    var kept = {};
    lgEdits().forEach(function (e) { kept["e:" + e.page + "|" + e.pointer] = e; });
    var dl = el("dl", "");
    /* The words a visitor reads, then where each link in them goes: two sides that read the same can still go to two places. */
    var add = function (name, text, raw) {
      dl.appendChild(el("dt", "", name));
      dl.appendChild(el("dd", "", text));
      if (typeof raw !== "string") return;
      HLMarks.linksInWords(raw).forEach(function (href) { dl.appendChild(el("dd", "", "Link: " + (/^https:/i.test(href) ? href : placeOf(href)))); });
    };
    rows.forEach(function (row) {
      if (typeof row.was !== "string" || row.was === "") return;
      var e = kept[row.id];
      var now = !e ? "" : typeof e.value === "string" ? e.value : e.value && typeof e.value.alt === "string" ? e.value.alt : "";
      var name = e ? e.label : row.text.split(": ")[0];
      add(name + ", old", HLMarks.plainText(row.was), e && e.before);
      add(name + ", new", now.trim() === "" ? (e ? "Removed" : row.text) : HLMarks.plainText(now), now);
    });
    if (!dl.firstChild) return null;
    var fold = el("details", "lfold");
    fold.appendChild(el("summary", "", "See the old and new words"));
    fold.appendChild(dl);
    return fold;
  }
  /* What will change: the preview a brand change needs, then the rows. */
  function lgChanges(res, every) {
    var nodes = [];
    var line = every ? everyPageLine() : "";
    if (line) nodes.push(el("p", "snote", line));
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
    return nodes;
  }
  /* The one screen before publishing: what is worth a look on top, then the changes, then the one button that publishes. */
  function lgOne(res, review, opts) {
    var n = res.found.length;
    var err = lgErr();
    var firsts = [];
    var nodes = [];
    if (res.good) {
      var line = el("p", "lgood");
      line.appendChild(icon("check"));
      line.appendChild(el("span", "", "Looks good."));
      nodes.push(line);
    }
    if (n > 0) nodes.push(lgWarnings(res.found, firsts, err));
    res.notes.forEach(function (text) { nodes.push(el("p", "help", text)); });
    if (opts.intro) nodes.push(el("p", "snote", opts.intro));
    if (n > 0) nodes.push(el("h3", "part", "Your changes"));
    nodes = nodes.concat(lgChanges(review, opts.every));
    var foot = el("div", "lfoot");
    var acts = el("div", "acts");
    var go = button(n > 0 ? "Publish anyway" : "Publish", "primary", function () { if (!lgOff(go)) publish(review.proposal, ctl); });
    go.setAttribute("data-act", "publish");
    var ctl = {
      busy: function (on) { lgLock(on); },
      error: function (text) { err.textContent = text || ""; lgPad(); },
      close: function () { lgHush(); closeSheet({ noFocus: true }); toBar(); }
    };
    acts.appendChild(go);
    /* An undo's page is not drawn as it will be, so only the owner's own changes are shown that way. */
    if (opts.every) {
      var see = button(SEE, "", seeAsVisitors);
      see.setAttribute("data-act", "visitor");
      acts.appendChild(see);
    }
    if (n > 0) acts.appendChild(button("Keep editing", "", function () { closeSheet({}); }));
    [err, el("p", "help", LG_TIME), acts].forEach(function (x) { foot.appendChild(x); });
    var at = n > 0 ? Math.min(opts.at || 0, firsts.length - 1) : 0;
    /* A row further down is brought into sight; the first stands at the top anyway. */
    lgScreen({ id: "ready", title: n > 0 ? "Before you publish" : "Ready to publish", nodes: nodes.concat([foot]), err: err, focus: n > 0 ? firsts[at] : go, at: at > 0 || !!opts.scroll, scroll: opts.scroll });
    LG.list = n > 0 ? { res: res, review: review, wrote: LG.wrote, at: at, scroll: 0 } : null;
    LG.now = opts.every ? { res: res, review: review, wrote: LG.wrote } : null;
    if (opts.quiet) return;
    if (n > 0) announce(opts.again ? n + " left" : n + (n === 1 ? " thing" : " things") + " to look at before you publish");
    else if (res.good) announce("Looks good.");
    /* Nothing found, but not everything could be checked: the line that says so stands above the button the cursor goes to. (A check the owner skipped says nothing: they know.) */
    else if (res.notes.indexOf(LG_PART) >= 0) announce(res.notes.join(" "));
    else if (opts.again) announce("Ready to publish");
  }
  /* An undo's review: its list is about the change it takes back, so nothing is checked and what shows on every page is left out. */
  function openReview(res, intro) {
    LG.run += 1;
    lgOne({ found: [], notes: [], good: false }, res, { intro: intro, every: false });
  }

  /* ---------- the first change of a session: what Publish does, in a small label above it ---------- */

  /* shown: once in this session; done: this owner has published from here. */
  var LG_HINT = "Publish puts it on your site";
  var LG_KEYS = { shown: ["sessionStorage", "hl-edit-publish-hint"], done: ["localStorage", "hl-edit-published"] };
  function lgFlag(name, on) {
    var k = LG_KEYS[name];
    try {
      if (on) window[k[0]].setItem(k[1], "1");
      return window[k[0]].getItem(k[1]) === "1";
    } catch (e) { return true; }
  }
  function publishedOnce() {
    lgFlag("done", true);
    LG.labelWaits = false;
    lgUnlabel();
  }
  function lgUnlabel() {
    if (!LG.label) return;
    LG.label.remove();
    LG.label = null;
    ui.review.removeAttribute("aria-describedby");
    document.removeEventListener("pointerdown", lgFade, true);
    document.removeEventListener("keydown", lgUnkey, true);
    fitBody();
  }
  /* A tap hides it at once but leaves its room until the tap is over: what stands above it must not move from under the finger. */
  function lgFade() {
    var label = LG.label;
    if (!label || label.style.visibility === "hidden") return;
    label.style.visibility = "hidden";
    var up = function () {
      ["pointerup", "pointercancel"].forEach(function (name) { document.removeEventListener(name, up, true); });
      window.setTimeout(function () { if (LG.label === label) lgUnlabel(); }, 400);
    };
    ["pointerup", "pointercancel"].forEach(function (name) { document.addEventListener(name, up, true); });
  }
  /* Tab goes on to the button the label is about; pressing something is the keyboard's tap. */
  function lgUnkey(e) { if (e.key === "Enter" || e.key === " " || e.key === "Escape") lgUnlabel(); }
  /* It waits, like the saved line, until nothing lies over the bar. It is the button's description, so it is not read a second time by itself. */
  var lgBaseShown = showSaved;
  showSaved = function () {
    lgBaseShown();
    /* The line after an answer to the site's question goes first; the hint has its turn when that is gone (the nudges layer). */
    if (!LG.labelWaits || nudge.saved || postUnsaidUp() || session || sh.open || dead || ui.review.hidden) return;
    LG.labelWaits = false;
    lgUnlabel();
    LG.label = el("span", "publabel", LG_HINT);
    LG.label.id = "hl-publish-hint";
    LG.label.setAttribute("aria-hidden", "true");
    ui.over.appendChild(LG.label);
    ui.review.setAttribute("aria-describedby", LG.label.id);
    document.addEventListener("pointerdown", lgFade, true);
    document.addEventListener("keydown", lgUnkey, true);
    fitBody();
  };

  /* A fix that is on another page: the page opens, then the screen that makes the change. */
  var lgBaseBegin = begin;
  begin = function (res) {
    lgBaseBegin(res);
    var want = null;
    try { want = JSON.parse(sessionStorage.getItem(LG_GOTO) || "null"); sessionStorage.removeItem(LG_GOTO); } catch (e) { want = null; }
    if (!want || want.path !== pagePath) return;
    if (want.act === "list") lgBackLine(want.at);
    else if (typeof want.key === "string") window.setTimeout(function () { if (!session && !sh.open) lgFixHere(want.act, want.key); }, 50);
  };`;

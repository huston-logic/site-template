// The looks layer of the demo (Publish: the check, "Before you publish" and the review), put in at /*HL_LOOKS*/. The owner's layer draws
// the screens; here is where their answers come from: the tab's own changes, and nothing is published.
// Spliced after the owner's layer of the same name, so a function defined here wins in the demo.
// Same rules as script.ts: plain ES2020, no backticks or dollar-brace, nodes only through createElement and textContent.
export const TRY_IT_LOOKS_SCRIPT = String.raw`  var LG_OUTSIDE = "On your own site, outside links are checked too.";
  var LG_NOT_WORDS = /\/(href|style|variant|url|serviceArea|hidden)$/;

  /* The words are tidied and checked as the owner's are, by the same rules. */
  var lgBaseCheck = tryCheck;
  tryCheck = function (field, value) {
    return lgBaseCheck(field, field.kind === "text" && typeof value === "string" && value !== field.value ? HLPristine.tidyWords(value, marksOf(field).indexOf("newline") >= 0) : value);
  };
  var lgBaseDoc = trySaveDoc;
  trySaveDoc = function (docs, body) {
    var v = body.page === BUSINESS_PAGE && typeof body.value === "string" ? HLPristine.tidyWords(body.value) : "";
    if (v !== "" && v.indexOf("[[") < 0) {
      if (body.pointer === "/phone" && !HLPristine.isPhone(v)) return tryRefuse("That doesn't look like a phone number. Use numbers, like 555 0142.");
      if (body.pointer === "/email" && !HLPristine.isEmail(v)) return tryRefuse("That doesn't look like an email address.");
    }
    return lgBaseDoc(docs, body);
  };

  /* What is worth a line about the words this tab changed, a new part's untouched example words among them. */
  function lgTryWords(docs) {
    var found = [];
    var facts = tryBusiness(docs);
    var name = facts && facts.facts && typeof facts.facts.name === "string" ? facts.facts.name : "";
    var add = function (page, pointer, word, text, fixable) {
      if (typeof text !== "string" || text === "" || LG_NOT_WORDS.test(pointer)) return;
      HLPristine.wordsWarnings(text, word, name ? [name] : []).forEach(function (w) {
        var one = { page: page, pointer: pointer, word: word, text: text, id: w.id, line: w.line };
        if (w.fix && fixable) one.fix = w.fix;
        found.push(one);
      });
    };
    lgEdits().forEach(function (e) {
      if (e.page === BRAND_PAGE || e.page === VOICE_PAGE || /^\/blocks\/@/.test(String(e.pointer))) return;
      if (Array.isArray(e.value)) { if (e.pointer === "/address") e.value.forEach(function (l) { add(e.page, e.pointer, e.label, l, false); }); return; }
      add(e.page, e.pointer, e.label, e.value, e.page === pagePath || e.page.charAt(0) !== "/");
    });
    Object.keys(T.lay).forEach(function (path) {
      tryBlocks(path, null).forEach(function (b) {
        b.fields.forEach(function (f) {
          if (f.kind !== "text") return;
          var full = "/blocks/" + b.index + "/content" + f.pointer;
          var e = T.edits[tryEditKey(full, path)];
          add(path, full, f.word, e ? e.value : f.value, path === pagePath);
        });
      });
    });
    lgTryExamples().forEach(function (w) { found.push(w); });
    /* A page made in this tab that holds only its name. */
    T.order.forEach(function (path) {
      var parts = tryBlocks(path, null);
      var one = HLPristine.nameOnlyWarning(parts.map(function (b) {
        return b.fields.filter(function (f) {
          var e = T.edits[tryEditKey("/blocks/" + b.index + "/content" + f.pointer, path)];
          var v = e ? e.value : f.value;
          return v !== undefined && v !== null && v !== "";
        }).length;
      }));
      if (one) found.push(Object.assign({ page: path, pointer: parts[0] ? "/blocks/" + parts[0].index + "/content/title" : "/title", word: "Page", text: T.pages[path].name }, one));
    });
    Object.keys(T.dx).forEach(function (k) {
      var made = T.dx[k].added;
      if (made) ["name", "title", "role", "bio", "summary", "description"].forEach(function (key) { add("item:" + k, "/" + key, cap(key), made[key], false); });
    });
    return found;
  }
  /* The example's words still standing in a part or an item added in this tab: the pieces of the build hold each design's example. */
  function lgTryExamples() {
    var found = [];
    var now = function (path, full, value) {
      var e = T.edits[tryEditKey(full, path)];
      return e ? e.value : value;
    };
    var look = function (path, at, fields, pieces) {
      var lines = [];
      fields.forEach(function (f) {
        var text = f.kind === "text" ? now(path, at + f.pointer, f.value) : null;
        if (typeof text === "string") lines.push({ pointer: f.pointer, word: f.word, text: text });
      });
      for (var i = 0; i < pieces.length; i++) {
        var got = HLPristine.exampleWarnings(lines, pieces[i].fields || []);
        if (got.length === 0) continue;
        got.forEach(function (w) { found.push(Object.assign({}, w, { page: path, pointer: at + w.pointer })); });
        return;
      }
    };
    Object.keys(T.lay).forEach(function (path) {
      tryBlocks(path, null).forEach(function (b) {
        look(path, "/blocks/" + b.index + "/content", b.fields, T.sec.filter(function (x) { return x.type === b.type; }));
      });
    });
    Object.keys(T.items).forEach(function (k) {
      var parts = k.split("|");
      if ((T.lay[parts[0]] || []).some(function (x) { return x.key === parts[1] && x.removed; })) return;
      T.items[k].added.forEach(function (a) { look(parts[0], "/blocks/" + parts[1] + "/content", a.fields, T.sec); });
    });
    return found;
  }
  /* A link to one of the site's own pages is asked for once; nothing outside is, and the screen says so. */
  lgAsk = function (links) {
    var dead = [];
    var own = links.filter(function (l) { return /^\/(?!\/)/.test(l.href) && !T.pages[l.href.replace(/[?#].*$/, "")]; });
    var outside = lgLinks().some(function (l) { return HLPristine.checkable(l.href); });
    return Promise.all([tryDocs()].concat(own.slice(0, 10).map(function (l) {
      return fetch(l.href, { method: "HEAD", credentials: "same-origin" }).then(function (response) {
        if (response.status === 404 || response.status === 410) dead.push({ href: l.href, why: "gone" });
      }).catch(function () { dead.push({ href: l.href, why: "no-answer" }); });
    }))).then(function (got) {
      return { ok: true, dead: dead, skipped: 0, words: lgTryWords(got[0]), note: outside ? LG_OUTSIDE : "" };
    });
  };
  /* The prepared shorter version: the first words, cut at a word. With the demo's ask on, the AI gives it. */
  if (SHORTEN) LG.shorten = function (slot, typed) {
    var plain = HLMarks.plainText(String(typed)).replace(/\s+/g, " ").trim();
    var part = plain.slice(0, Math.max(8, Math.ceil(plain.length * 0.55)));
    var at = part.lastIndexOf(" ");
    var short = (at > 0 ? part.slice(0, at) : part).replace(/(?:\s+(?:and|or|the|a|an|with|to|of|for|in|on|at|by))+$/i, "").replace(/[\s,;:.\u2013\u2014-]+$/, "");
    return Promise.resolve({ outcome: "options", options: [short] });
  };
  var lgBaseApi = tryApi;
  tryApi = function (method, url, body) {
    if (method === "POST" && url === "/owner/edit/review") return Promise.resolve({ ok: true, proposal: null, changeList: "", changes: tryRows() });
    return lgBaseApi(method, url, body);
  };
  /* Nothing is written anywhere, so the review never has to wait for the last write to settle. */
  LG.apart = 0;
  /* The demo's end: a screen of its own, with nothing left to publish on it. */
  publish = function () {
    publishedOnce();
    var on = button("Keep trying things", "primary", function () { closeSheet({}); });
    var foot = el("div", "acts");
    foot.appendChild(on);
    lgScreen({ id: "end", title: "This is a demo", nodes: [el("p", "snote", "On your own site, this is where your changes go live, in about five minutes."), foot], focus: on });
  };
  /* Kept per tab, so Reset brings the label on Publish back, and leaving the demo leaves nothing behind. */
  LG_KEYS = { shown: ["sessionStorage", "hl-try-publish-hint"], done: ["sessionStorage", "hl-try-published"] };
  LG_HINT = "On your own site, Publish puts it live";
  function lgForget() {
    [LG_KEYS.shown, LG_KEYS.done, ["sessionStorage", ALT_KEPT]].forEach(function (k) { try { window[k[0]].removeItem(k[1]); } catch (e) { /* no storage */ } });
  }
  var lgBaseDiscard = askDiscard;
  askDiscard = function () { lgForget(); lgBaseDiscard(); };
  var lgBaseExit = exitEdit;
  exitEdit = function () { lgForget(); lgBaseExit(); };`;

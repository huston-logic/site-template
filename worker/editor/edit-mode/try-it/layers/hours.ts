// The hours layer of the demo (build 12, PR 4), put in at /*HL_HOURS*/ after the owner's layer: the same screens, answered in this tab.
// A closure, the announcement and the days off are kept as this tab's changes by the Worker's own rules (HLClosure), with the same
// Take back rule: a last day that came in with the words goes with them. Nothing is posted.
// Spliced after the owner's layer of the same name, so a function defined here wins in the demo.
// Same rules as script.ts: plain ES2020, no backticks or dollar-brace, nodes only through createElement and textContent.
export const TRY_IT_HOURS_SCRIPT = String.raw`  /* ---------- hours, closures and announcements in the demo (build 12, PR 4) ---------- */

  TRY_TRACKED.closure = 1;
  HOURS_KEPT = SAVED;
  FACT_LABELS["/specialHours"] = "Days off and different hours";

  function trySiteOf(docs) {
    var facts = tryDocFor(docs, FACTS_DOC);
    return facts && facts.site ? facts.site : { showsHours: false, google: "", timed: { auto: false } };
  }
  function tryNoticeField(docs, pointer) {
    var found = null;
    var doc = tryDocFor(docs, NOTICE);
    if (doc) doc.fields.forEach(function (f) { if (f.pointer === pointer) found = f; });
    return found;
  }
  /* The announcement with this tab's changes on, as the Worker reads it from the draft. */
  function tryNoticeNow(docs) {
    var words1 = T.edits[tryEditKey("/text", NOTICE)];
    var day = T.edits[tryEditKey("/endsOn", NOTICE)];
    var text = words1 ? words1.value : tryNoticeField(docs, "/text").value;
    var ends = day ? day.value : words1 && words1.value === "" ? null : tryNoticeField(docs, "/endsOn").value;
    return { text: text || "", endsOn: ends || null };
  }
  function tryDayProblem(value) {
    if (value === null) return "";
    if (!HLClosure.isDay(value)) return "Pick a real day.";
    return value < tryToday() ? "Pick today or a later day." : "";
  }
  /* The announcement's words, checked: { value } or { problems }. */
  function tryNoticeWords(docs, value) {
    var checked = tryCheck(tryNoticeField(docs, "/text"), typeof value === "string" ? value.trim() : value === null ? "" : value);
    if (!checked.problems && /[<>]|\[\[/.test(checked.value)) return { problems: ['"Announcement" can\'t have < or > in it. Use plain words only.'] };
    return checked;
  }
  /* Sets checked words, and a last day when one is given; what follows from the words follows here too. A day given here came in with the words, so taking them back takes it back. */
  function tryNoticeSet(docs, value, day) {
    var textKey = tryEditKey("/text", NOTICE);
    var dayKey = tryEditKey("/endsOn", NOTICE);
    var was = T.edits[textKey];
    tryKeep("/text", tryNoticeField(docs, "/text"), value, NOTICE);
    if (value === "") { delete T.edits[dayKey]; return; }
    if (T.edits[textKey] && was && (was.dropsLink || was.value === "")) T.edits[textKey].dropsLink = true;
    var ends = tryNoticeNow(docs).endsOn;
    var passed = day === undefined && ends !== null && ends < tryToday();
    if (day === undefined && !passed) return;
    tryNoticeDay(docs, passed ? null : day);
  }
  /* A last day that came in with the words, or with a day off: it remembers the one the visitor had set alone. */
  function tryNoticeDay(docs, day) {
    var key = tryEditKey("/endsOn", NOTICE);
    var was = T.edits[key];
    tryKeep("/endsOn", tryNoticeField(docs, "/endsOn"), day, NOTICE);
    if (T.edits[key]) T.edits[key].withWords = { own: !was ? null : was.withWords ? was.withWords.own : { value: was.value } };
  }
  function trySaveNotice(docs, body) {
    if (!tryNoticeField(docs, "/text")) return tryRefuse("That can't be changed on this page.");
    var day = body.pointer === "/endsOn" ? body.value : body.endsOn;
    var bad = day === undefined ? "" : tryDayProblem(day);
    if (body.pointer === "/endsOn") {
      if (bad) return tryRefuse(bad);
      if (day !== null && tryNoticeNow(docs).text === "") return tryRefuse("Write the announcement first, then pick its last day.");
      tryKeep("/endsOn", tryNoticeField(docs, "/endsOn"), day, NOTICE);
    } else {
      var checked = tryNoticeWords(docs, body.value);
      if (checked.problems) return tryRefuse(checked.problems);
      if (bad && checked.value !== "") return tryRefuse(bad);
      tryNoticeSet(docs, checked.value, day);
    }
    return { ok: true, count: tryCount() };
  }
  /* The days off, saved on their own unless a closure ties the announcement to them again. */
  function trySetSpecial(docs, list) {
    HLDayOff.onItsOwn(tryEditList()).forEach(function (e) { T.edits[tryEditKey(e.pointer, e.page)] = e; });
    tryKeep("/specialHours", { value: tryBusinessBase(docs).facts.specialHours, row: FACT_LABELS["/specialHours"] }, list, BUSINESS_PAGE);
  }
  function trySaveSpecial(docs, body) {
    var wrong = HLClosure.specialHoursProblems(body.value, tryToday());
    if (!tryBusinessBase(docs)) return tryRefuse("That can't be changed on this page.");
    if (wrong.length > 0) return tryRefuse(wrong);
    trySetSpecial(docs, HLClosure.currentSpecialHours(body.value, tryToday()));
    return { ok: true, count: tryCount() };
  }
  /* The day off, and the announcement when it is asked for or the site shows no hours: one step, as the Worker's closure route. */
  function tryClosure(docs, body) {
    var today = tryToday();
    if (!tryBusinessBase(docs) || !tryNoticeField(docs, "/text")) return tryRefuse("That can't be changed on this page.");
    var wrong = HLClosure.specialHoursProblems([body.entry], today);
    if (wrong.length > 0) return tryRefuse(wrong);
    var entry = HLClosure.currentSpecialHours([body.entry], today)[0];
    if (!entry) return tryRefuse("Pick today or a later day.");
    var facts = tryBusiness(docs).facts;
    var old = body.replaces || {};
    var list = HLClosure.withSpecialHours(facts.specialHours.filter(function (e) { return !(e.from === old.from && e.to === old.to); }), entry, today);
    wrong = HLClosure.specialHoursProblems(list, today);
    if (wrong.length > 0) return tryRefuse(wrong);
    var shows = tryShows(docs);
    var announced = !!body.announce || !shows;
    var words1 = tryNoticeWords(docs, (body.announce && body.announce.text) || HLClosure.closureNotice(entry, today));
    if (announced && words1.problems) return tryRefuse(words1.problems);
    var parts = [[BUSINESS_PAGE, "/specialHours"], [NOTICE, "/text"], [NOTICE, "/endsOn"]];
    var held = function () {
      return parts.map(function (k) { var e = T.edits[tryEditKey(k[1], k[0])]; return JSON.stringify(e ? e.value : undefined); });
    };
    var before = held();
    trySetSpecial(docs, list);
    if (announced) {
      tryNoticeSet(docs, words1.value, entry.to);
      var said = T.edits[tryEditKey("/text", NOTICE)];
      if (said) { said.dropsLink = true; said.withHours = true; }
    } else if (body.until === true) {
      var now = tryNoticeNow(docs);
      if (now.text !== "" && now.endsOn === null) {
        tryNoticeDay(docs, entry.to);
        var day = T.edits[tryEditKey("/endsOn", NOTICE)];
        if (day) day.withHours = true;
      }
    }
    var after = held();
    var changed = parts.filter(function (k, i) { return after[i] !== before[i]; }).map(function (k) { return { page: k[0], pointer: k[1] }; });
    return { ok: true, count: tryCount(), closure: HLClosure.closureName(entry, today), announced: announced, text: announced ? words1.value : null, showsHours: shows, changed: changed };
  }
  function tryShows(docs) {
    var now = tryBusiness(docs);
    return trySiteOf(docs).showsHours === true && !!now && now.facts.hours !== null;
  }
  function tryEditList() {
    return Object.keys(T.edits).map(function (k) { return T.edits[k]; });
  }
  /* What was saved together in one step is one change here too: one count, one row, one Take back (HLDayOff). */
  function tryTogetherBack(page, pointer) {
    var left = HLDayOff.takenBack(tryEditList(), page, pointer);
    T.edits = {};
    left.forEach(function (e) { T.edits[tryEditKey(e.pointer, e.page)] = e; });
    return { ok: true, count: tryCount() };
  }
  var hrTryCount = tryCount;
  tryCount = function () {
    return hrTryCount() - HLDayOff.partsOf(tryEditList()).size;
  };
  var hrTryRows = tryRows;
  tryRows = function () {
    var under = {};
    var hidden = {};
    HLDayOff.partsOf(tryEditList()).forEach(function (main, part) {
      var id = "e:" + main.page + "|" + main.pointer;
      hidden["e:" + part.page + "|" + part.pointer] = true;
      (under[id] = under[id] || []).push(HLDayOff.partLine(part, tryToday()));
    });
    return hrTryRows().filter(function (row) { return !hidden[row.id]; }).map(function (row) {
      if (!under[row.id]) return row;
      var out = Object.assign({}, row, { parts: under[row.id] });
      /* No page shows the day off, so it leads to the announcement that says it. */
      if (row.href === null && T.edits[tryEditKey("/text", NOTICE)]) Object.assign(out, HLShows.showsWhere(NOTICE, "/text", {}, false), { target: NOTICE + "/text", note: undefined });
      return out;
    });
  };

  var hrTryBusiness = tryBusiness;
  tryBusiness = function (docs) {
    var out = hrTryBusiness(docs);
    if (!out) return out;
    out.facts.specialHours = HLClosure.currentSpecialHours(out.facts.specialHours, tryToday());
    out.specialRows = out.facts.specialHours.map(function (e) { return HLClosure.formatSpecialHours(e, tryToday()); });
    return out;
  };
  var hrTryApi = tryApi;
  tryApi = function (method, url, body) {
    var name = String(url).split("?")[0].split("/edit/")[1] || "";
    if (method === "GET" && (name === "state" || name === "status")) {
      return tryDocs().then(function (docs) { T.hours = tryShows(docs); return Promise.all([hrTryApi(method, url, body), docs]); }).then(function (got) {
        var res = got[0];
        var site = trySiteOf(got[1]);
        res.today = tryToday();
        res.timed = site.timed;
        if (name === "state") {
          res.showsHours = tryShows(got[1]);
          res.google = site.google;
          var notice = tryDocFor(got[1], NOTICE);
          /* The announcement comes along on every page that can be edited, as the Worker sends it. */
          if (notice && res.page && res.docs && res.docs.indexOf(notice) < 0) res.docs = res.docs.concat([notice]);
        }
        return res;
      });
    }
    if (method === "POST" && name === "closure") return tryDocs().then(function (docs) { return tryClosure(docs, body); });
    if (method === "POST" && name === "draft" && body && body.page === NOTICE) return tryDocs().then(function (docs) { return trySaveNotice(docs, body); });
    if (method === "POST" && name === "draft" && body && body.page === BUSINESS_PAGE && body.pointer === "/specialHours") return tryDocs().then(function (docs) { return trySaveSpecial(docs, body); });
    if (method === "POST" && name === "revert" && body && ((body.page === NOTICE && body.pointer === "/text") || (body.page === BUSINESS_PAGE && body.pointer === "/specialHours"))) return Promise.resolve(tryTogetherBack(body.page, body.pointer));
    return hrTryApi(method, url, body);
  };
  /* The rows and the names of Undo, in the Worker's words. */
  var hrTryEditWords = tryEditWords;
  tryEditWords = function (e) {
    if (e.page === BUSINESS_PAGE && e.pointer === "/specialHours") return HLClosure.specialHoursChanges(e.before, e.value, tryToday()).join("; ") || hrTryEditWords(e);
    if (e.page !== NOTICE) return hrTryEditWords(e);
    if (e.pointer === "/endsOn") return e.value ? "Announcement: shows until " + HLClosure.shortDate(e.value, tryToday()) : "Announcement: no last day";
    return e.value === "" ? "Announcement taken down" : "Announcement: " + tryQuote(e.value);
  };
  var hrTryWhere = tryWhere;
  tryWhere = function (target) {
    return target === NOTICE ? "The top of every page" : hrTryWhere(target);
  };
  var hrTryLabel = tryLabelFor;
  tryLabelFor = function (name, body, res, before, changes) {
    if (name === "closure") return res.closure;
    if (name === "draft" && body && body.page === BUSINESS_PAGE && body.pointer === "/specialHours") return "your days off and different hours";
    if (name === "revert" && body && (body.page === NOTICE || (body.page === BUSINESS_PAGE && body.pointer === "/specialHours"))) return "took back " + (body.page === BUSINESS_PAGE ? "your days off and different hours" : body.pointer === "/endsOn" ? "the announcement's last day" : "the announcement");
    if (name === "draft" && body && body.page === NOTICE) return body.pointer === "/endsOn" ? "the announcement's last day" : body.value ? "the announcement" : "took the announcement down";
    return hrTryLabel(name, body, res, before, changes);
  };`;

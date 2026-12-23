// The nudges layer of the demo (the site asks), put in at /*HL_NUDGES*/ after the owner's layer. The same rules (HLNudges) run in this tab
// on the page's own data, the site's file says which country's holidays (and says nothing while the questions are off), and an answer
// changes only this tab. With no question due, the next holiday of the year is asked about, so the demo always shows one.
// Spliced after the owner's layer of the same name, so a function defined here wins in the demo.
// Same rules as script.ts: plain ES2020, no backticks or dollar-brace, nodes only through createElement and textContent.
export const TRY_IT_NUDGES_SCRIPT = `
  var TRY_YEAR = 365;
  var TRY_HIDDEN_DAYS = 30;
  nudgesOn = function () { return true; };

  /* What was answered in this tab: holidays open as usual, and what "Not now" hid until when. */
  function tryNudgeKey() { return TRY_DRAFT + ":asked"; }
  function tryNudgeKept() {
    var kept = null;
    try { kept = JSON.parse(sessionStorage.getItem(tryNudgeKey()) || "null"); } catch (e) { kept = null; }
    return { openOn: kept && Array.isArray(kept.openOn) ? kept.openOn : [], hidden: kept && kept.hidden && typeof kept.hidden === "object" ? kept.hidden : {} };
  }
  function tryNudgeKeep(kept) {
    try { sessionStorage.setItem(tryNudgeKey(), JSON.stringify(kept)); } catch (e) { /* no storage: asked again on the next page */ }
  }
  var tryNudgeClear = tryClearDraft;
  tryClearDraft = function () {
    try { sessionStorage.removeItem(tryNudgeKey()); } catch (e) { /* no storage */ }
    nudgeKeep(null);
    tryNudgeClear();
  };
  function tryDaysOn(day, days) {
    return new Date(Date.parse(day + "T00:00:00Z") + days * 86400000).toISOString().slice(0, 10);
  }

  /* This page's offers whose last day has passed while the page still shows them. */
  function tryOffersOver(today) {
    var over = [];
    if (!pageEl) return over;
    pageEl.querySelectorAll('[data-block="offer"][data-hl-b]').forEach(function (wrap) {
      var key = wrap.getAttribute("data-hl-b");
      var field = /^\\d+$/.test(key) && !wrap.hasAttribute("data-hl-gone") ? anyDayOf(key) : null;
      if (!field) return;
      var at = "/blocks/" + key;
      var gone = T.edits[tryEditKey(at + "/hidden", pagePath)];
      var e = T.edits[tryEditKey(at + "/content" + field.pointer, pagePath)];
      var day = e ? e.value : field.value;
      var entry = entryByKey(key);
      if (!(gone && gone.value === true) && !(entry && entry.removed) && typeof day === "string" && day !== "" && day < today) over.push({ page: pagePath, block: Number(key), endsOn: day });
    });
    return over;
  }
  function tryNudges(country) {
    return tryDocs().then(function (docs) {
      if (!country || !tryBusinessBase(docs) || !tryNoticeField(docs, "/text")) return { docs: docs, all: [], list: [] };
      var today = tryToday();
      var kept = tryNudgeKept();
      var notice = tryNoticeNow(docs);
      /* Only an announcement this page was built with still shows. */
      if (notice.endsOn && notice.endsOn < today && !document.querySelector('[data-hl-doc="' + NOTICE + '"]')) notice = null;
      var input = {
        today: today, country: country, business: tryBusiness(docs).facts, notice: notice, events: [], offers: tryOffersOver(today), gallery: null,
        texts: slots.filter(function (s) { return s.target === pagePath && s.field.kind === "text"; }).map(function (s) { return { page: pagePath, pageName: placeOf(pagePath), pointer: s.full, text: String(shown(s) || "") }; }),
        facts: { firstSeen: today, openOn: kept.openOn }
      };
      var all = HLNudges.nudgesFor(input);
      HLNudges.nudgesFor(Object.assign({}, input, { holidayDays: TRY_YEAR })).forEach(function (n) {
        if (!all.some(function (a) { return a.id === n.id; })) all.push(n);
      });
      return { docs: docs, all: all, list: HLNudges.pickNudges(all, kept.hidden, today) };
    });
  }
  var tryCountryKnown = null;
  function tryCountry() {
    if (tryCountryKnown) return tryCountryKnown;
    tryCountryKnown = tryOwnOr("nudges", fetch("/_try-it/site.json", { credentials: "same-origin", headers: { accept: "application/json" } }).then(function (response) {
      return { ok: response.ok, json: function () { return response.json().then(function (site) { return site && site.nudges ? site.nudges : null; }); } };
    })).then(function (found) { return found && typeof found.country === "string" ? found.country : ""; });
    return tryCountryKnown;
  }

  function tryNudgeAnswer(country, body) {
    return tryNudges(country).then(function (now) {
      var ask = now.all.filter(function (n) { return n.id === body.id; })[0];
      if (!ask) return { ok: false, settled: true, message: "That question is already settled.", nudges: now.list };
      var data = ask.data || {};
      var kept = tryNudgeKept();
      var done = function (more) {
        return tryNudges(country).then(function (after) {
          return Object.assign({ ok: true, nudges: after.list.filter(function (n) { return n.id !== ask.id; }) }, more);
        });
      };
      /* Saved through the demo's own routes, so each is one step of this tab's Undo. */
      var save = function (name, what, go) {
        return api("POST", "/owner/edit/" + name, what).then(function (res) {
          return res.ok ? done(Object.assign(name === "closure" ? { closure: res.closure, announced: res.announced, text: res.text, showsHours: res.showsHours } : {}, { count: res.count }, go ? { go: go } : {})) : { ok: false, message: res.message, problems: res.problems };
        });
      };
      if (body.answer === "closed") {
        var up = tryNoticeNow(now.docs);
        if (!tryShows(now.docs) && up.text !== "" && !(up.endsOn && up.endsOn < tryToday())) return done({ go: { job: "closure", date: data.date } });
        return save("closure", { entry: { from: data.date, to: data.date, label: data.name, closed: true } });
      }
      if (body.answer === "take-down") return save("draft", { page: NOTICE, pointer: "/text", value: "" });
      if (body.answer === "publish") {
        if (tryCount() > 0) return done({ go: { job: "publish" } });
        return save("draft", { page: data.page, pointer: "/blocks/" + data.block + "/hidden", value: true }, { job: "publish" });
      }
      if (body.answer === "show") return done({ go: { page: data.page, pointer: data.pointer } });
      if (body.answer === "open") kept.openOn.push(data.holiday + ":" + data.date.slice(0, 4));
      else kept.hidden[ask.id] = tryDaysOn(tryToday(), TRY_HIDDEN_DAYS);
      tryNudgeKeep(kept);
      return done({});
    });
  }

  var tryNudgeApi = api;
  api = function (method, url, body) {
    var name = String(url).split("?")[0].split("/edit/")[1] || "";
    if (name === "nudges") return tryCountry().then(tryNudges).then(function (now) { return { ok: true, nudges: now.list }; });
    if (name === "nudge") return tryCountry().then(function (country) { return tryNudgeAnswer(country, body); });
    return tryNudgeApi(method, url, body);
  };
`;

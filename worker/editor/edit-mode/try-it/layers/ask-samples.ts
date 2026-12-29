// The demo's sample asks for the screens of build 13 (the twin of ../../layers/ask-answers.ts), put in after the demo's base
// layer only while the demo ask is off (../editor-js.ts): the sentence with two jobs and one blank, a hidden section and a part
// that needs building. Each is a prepared answer, played in this tab by the same screens the owner sees; nothing is sent
// anywhere. The words of the first two asks are the corpus's (docs/superpowers/specs/2026-12-27-edit-mode-build-13-asks.md,
// cases 31 and 6); where this page has no section of that name, the sample names one it does have.
// Same rules as script.ts: plain ES2020, no backticks or dollar-brace, nodes only through createElement and textContent.

export const TRY_IT_ASK_SCRIPT = String.raw`  /* ---------- the demo's sample asks (build 13) ---------- */

  var SAMPLE_BUTTON = "See the demo";
  var SAMPLE_PLAYED = "Sample answer played: in this tab, nothing saved. Undo takes it back.";
  var SAMPLE_CLOCK = "A countdown clock is something new, so it needs to be built.";

  function trySaturdayNext() {
    var day = new Date(tryToday() + "T00:00:00Z");
    day.setUTCDate(day.getUTCDate() + (6 - day.getUTCDay() + 7) % 7);
    return day.toISOString().slice(0, 10);
  }
  function tryDayWords(iso) {
    return new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
  }
  function tryMinutes(time) { return Number(time.slice(0, 2)) * 60 + Number(time.slice(3)); }
  function tryClockTime(minutes) {
    return String(Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0");
  }
  /* The coming Saturday's opening time and four closing times before its usual one; plain times where the week says it is closed. */
  function tryEarlyTimes() {
    var week = st && st.business && st.business.facts ? st.business.facts.hours : null;
    var day = week ? week.saturday : null;
    if (day && typeof day === "object") {
      var opens = tryMinutes(day.opens);
      var closes = tryMinutes(day.closes);
      var choices = [180, 120, 60, 30].map(function (early) { return closes - early; }).filter(function (at) { return at > opens; }).map(tryClockTime);
      if (choices.length > 0) return { opens: day.opens, choices: choices };
    }
    return { opens: "08:00", choices: ["12:00", "13:00", "14:00", "15:00"] };
  }
  function tryEntryName(e) { return sectionName(wrapOf(e.key), e.key); }
  /* "Try it now" where the page has a section headed so, else the first section with room for a button. */
  function tryButtonList() {
    var found = null;
    var named = null;
    ((st && st.lists) || []).forEach(function (l) {
      if (!l.row || !l.canAdd || !wrapOf(String(l.block))) return;
      var name = sectionName(wrapOf(String(l.block)), String(l.block));
      if (!name) return;
      if (!found) found = { list: l, name: name };
      if (name.toLowerCase() === "\u201ctry it now\u201d") named = { list: l, name: name };
    });
    return named || found;
  }
  function tryNamedSample() {
    var target = tryButtonList();
    if (!target || !st.business) return null;
    var day = trySaturdayNext();
    var times = tryEarlyTimes();
    var heading = target.name.slice(1, -1);
    return {
      ask: "We're closing early this Saturday, and add a button under '" + heading + "' that takes people to the demo.",
      held: {
        lines: [
          tryDayWords(day) + ": different hours, and it says so at the top of the site",
          "A new button under " + target.name + ": \u201c" + SAMPLE_BUTTON + "\u201d, going to Home in demo mode"
        ],
        blank: { kind: "time", day: day, question: "What time do you close on " + tryDayWords(day) + "?", choices: times.choices }
      },
      steps: function (answer) {
        return [
          { closure: { from: day, to: day, opens: times.opens, closes: answer } },
          { button: { block: target.list.block, list: target.list.pointer, name: target.name } }
        ];
      }
    };
  }
  function tryHideSample() {
    var hideable = liveEntries().filter(function (e) { return !e.hidden && !hideWhyOf(e) && /^\d+$/.test(e.key) && tryEntryName(e); });
    if (hideable.length === 0) return null;
    var hiring = hideable.filter(function (e) { var wrap = wrapOf(e.key); return !!wrap && wrap.getAttribute("data-block") === "hiring"; })[0];
    var e = hiring || hideable[hideable.length - 1];
    var name = tryEntryName(e);
    return {
      ask: hiring ? "Hide the hiring section, we're full up" : "Hide the part " + name + " for now",
      held: { lines: ["Hide " + name + ". It can be shown again."] },
      steps: function () { return [{ hide: { key: e.key, name: name } }]; }
    };
  }
  function tryLeftSample() {
    return { ask: "Add a countdown clock to the holiday", left: [{ what: SAMPLE_CLOCK, kind: "build" }] };
  }

  /* A sample's answer has the room an owner's has (ask-script.ts, room): the sheet is tall while it is up. */
  function sampleShow(sample, nodes, head) {
    showView({ id: "sample-say", title: "Sample answer", sub: "You asked: " + sample.ask, nodes: nodes, focus: head, onLeave: function () { sh.dlg.classList.remove("tall"); } });
    sh.dlg.classList.add("tall");
    grabState();
  }
  /* The sample's say-back, on the owner's own screen: Do it, or a time, makes it in this tab as one step. */
  function trySayHeld(sample) {
    var box = el("div", "sayback");
    var status = el("p", "snote");
    status.setAttribute("role", "status");
    var busy = false;
    var head = askHeldDraw(box, sample.held, {
      act: function (answer, control) {
        if (busy) return;
        busy = true;
        control.setAttribute("aria-disabled", "true");
        api("POST", "/owner/edit/ask/do", { steps: sample.steps(answer) }).then(function (res) {
          busy = false;
          control.removeAttribute("aria-disabled");
          if (!res || res.ok === false) { status.textContent = (res && res.message) || "That could not be played."; control.focus({ preventScroll: true }); return; }
          closeSheet({});
          askTour(res, function () { announce(SAMPLE_PLAYED); });
        });
      },
      change: function () {
        askScreen(sh.ctx || lineCtx());
        line.box.value = sample.ask;
        lineGrow();
        lineCount();
        line.box.focus({ preventScroll: true });
      },
      cancel: function () { closeSheet({}); }
    });
    sampleShow(sample, [box, status], head);
  }
  function trySayLeft(sample) {
    var box = el("div", "sayback");
    var head = askLeftDraw(box, { left: sample.left }, {
      offer: null,
      send: function (words1) { sendView(sh.ctx || lineCtx(), "", words1); }
    });
    sampleShow(sample, [box], head);
  }

  /* One step of the demo's Do it, through the same requests a tap makes. */
  function tryDoStep(step, tour) {
    if (step.closure) {
      tour.push({ page: pagePath, pointer: "settings:notice/text", label: "Announcement" });
      return tryApi("POST", "/owner/edit/closure", { entry: step.closure, announce: {} });
    }
    if (step.button) {
      tour.push({ page: pagePath, section: String(step.button.block), label: "A new button under " + step.button.name });
      return tryApi("POST", "/owner/edit/layout", { page: pagePath, action: "add-item", block: step.button.block, list: step.button.list, content: { action: { label: SAMPLE_BUTTON, href: "/?try-it" } } });
    }
    tour.push({ page: pagePath, section: step.hide.key, label: step.hide.name + " is hidden" });
    return tryApi("POST", "/owner/edit/draft", { page: pagePath, pointer: "/blocks/" + step.hide.key + "/hidden", value: true });
  }
  /* All of the steps or none: one Undo takes back the lot. */
  function tryAskDo(body) {
    var before = trySnap();
    var tour = [];
    var chain = Promise.resolve({ ok: true });
    (body.steps || []).forEach(function (step) {
      chain = chain.then(function (res) { return res && res.ok === false ? res : tryDoStep(step, tour); });
    });
    return chain.then(function (res) {
      if (res && res.ok === false) { tryRestore(before); return res; }
      return { ok: true, outcome: "done", count: tryCount(), tour: tour, message: HLSteps.changedLine(tour.map(function (t) { return t.label; }), "") };
    });
  }
  TRY_TRACKED["ask/do"] = 1;
  var tryAskDoApi = tryApi;
  tryApi = function (method, url, body) {
    if (method === "POST" && /\/ask\/do$/.test(String(url))) return tryAskDo(body || {});
    return tryAskDoApi(method, url, body);
  };
  var tryAskDoLabel = tryLabelFor;
  tryLabelFor = function (name, body, res, before, changes) {
    if (name === "ask/do") return HLSteps.askStepLabel(changes, "");
    return tryAskDoLabel(name, body, res, before, changes);
  };

`;

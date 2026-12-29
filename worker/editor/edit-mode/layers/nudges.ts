// The nudges layer of the owner's editor (the site asks, the owner says yes; docs/EDITING.md, "The site asks"), put in at /*HL_NUDGES*/:
// one quiet line above the bar with a question the site's own rules made (src/nudges/, run by the Worker) and its answers as buttons. It
// waits while anything else stands above the bar or a sheet, a card or a dialog is open. One question a visit (this tab, today).
// Runs inside the editor's own function (script.ts), after the ask box; the demo has a twin in ../try-it/layers/.
// Same rules as script.ts: plain ES2020, no backticks or dollar-brace, nodes only through createElement and textContent.
export const NUDGES_SCRIPT = `
  /* ---------- the site asks (build 12, PR 7) ---------- */

  var NUDGE_NAME = "A quick question";
  var NUDGE_KEY = "hl-nudge";
  /* How long a result stays when nobody taps, and how long after a tap the line may appear. */
  var NUDGE_STAYS = 8000;
  var NUDGE_READS = 20000;
  var NUDGE_AFTER_TAP = 400;
  var NUDGE_AGAIN = 800;
  /* now: the question in the line; held: a finger is down, or a tap has only just ended; told: the question already read out; saved: the line after an answer that made a change, while it waits or stands; box: the line, text and acts its two parts. */
  var nudge = { now: null, busy: false, held: false, holding: 0, again: 0, told: "", saved: null, wrap: null, box: null, text: null, acts: null, err: null };

  function nudgesOn() { return BOOT.nudges === true; }

  /* The one question of this visit: { day, id }, with id "" once it is answered. A new day is a new visit. */
  function nudgeVisit() {
    var kept = null;
    try { kept = JSON.parse(sessionStorage.getItem(NUDGE_KEY) || "null"); } catch (e) { kept = null; }
    return kept && kept.day === siteToday() && typeof kept.id === "string" ? kept.id : null;
  }
  function nudgeKeep(id) {
    try {
      if (id === null) sessionStorage.removeItem(NUDGE_KEY);
      else sessionStorage.setItem(NUDGE_KEY, JSON.stringify({ day: siteToday(), id: id }));
    } catch (e) { /* no storage: asked again on the next page */ }
  }

  function nudgeLoad() {
    /* The questions are about this site, not about a made-up one shown on it. */
    if (OWN_PAGE || !nudgesOn() || dead || nudge.busy || nudgeVisit() === "") return;
    /* An extra: when it cannot be read, nothing is asked and nothing is said. */
    api("GET", "/owner/edit/nudges").then(function (res) { if (res && res.ok && !nudge.busy) nudgeTake(res.nudges); }).catch(function () {});
  }
  /* A change or an Undo can settle the question, or open it again: it is looked at once the owner pauses. */
  function nudgeLater() {
    if (nudge.again) window.clearTimeout(nudge.again);
    nudge.again = window.setTimeout(function () { nudge.again = 0; nudgeLoad(); }, NUDGE_AGAIN);
  }
  function nudgeTake(list) {
    var visit = nudgeVisit();
    var next = (Array.isArray(list) ? list : []).filter(function (n) { return visit === null || n.id === visit; })[0] || null;
    if (JSON.stringify(next) === JSON.stringify(nudge.now)) { nudgePlace(); return; }
    var held = nudge.box.contains(ui.root.activeElement);
    nudge.now = next;
    nudgeDraw();
    if (held && !nudge.box.contains(ui.root.activeElement)) nudgeFocus();
  }

  function nudgeDraw() {
    clear(nudge.text);
    clear(nudge.acts);
    nudge.err = null;
    var ask = nudge.now;
    if (ask) {
      var text = el("p", "nq", ask.question);
      text.id = "hl-nudge-q";
      nudge.text.appendChild(text);
      if (ask.data && ask.data.hours) {
        var hours = el("ul", "nh");
        hours.setAttribute("role", "list");
        hours.id = "hl-nudge-h";
        ask.data.hours.split("\\n").forEach(function (row) { hours.appendChild(el("li", "", row)); });
        nudge.text.appendChild(hours);
      }
      nudge.text.appendChild(el("p", "ns", HLNudges.NUDGE_SMALL));
      nudge.err = el("p", "err");
      nudge.err.setAttribute("role", "alert");
      nudge.err.id = "hl-nudge-err";
      nudge.acts.appendChild(nudge.err);
      var row1 = el("div", "na");
      ask.answers.forEach(function (answer) {
        var b = button(answer.label, "", function () { nudgeAnswer(ask, answer.id, b); });
        b.setAttribute("data-act", "nudge-" + answer.id);
        b.setAttribute("aria-describedby", text.id + (ask.data && ask.data.hours ? " hl-nudge-h" : ""));
        row1.appendChild(b);
      });
      nudge.acts.appendChild(row1);
    }
    nudgePlace();
  }

  /* One quiet thing above the bar at a time, and this one is the last in the row: whatever else has something to say there goes first. */
  function nudgeMay() {
    var ask = nudge.now;
    if (!ask || !st || dead || session || sh.open || pend || showBefore || openDialogs > 0) return false;
    /* LG: the way to Publish and the first hint over it (the looks layer), which stands in the same place. */
    if (ui.savedWaits || ui.alsoWaits || (LG.labelWaits && !ui.review.hidden) || LG.label || quick.point || (tour && tour.note)) return false;
    return ui.over.textContent === "";
  }
  /* Hidden at once; shown only when no finger is down and the tap that cleared the way is over, so it is never pressed by a tap meant for the page. */
  function nudgePlace() {
    if (!nudge.wrap) return;
    var may = nudgeMay();
    if (may && nudge.wrap.hidden && nudge.held) return;
    if (nudge.wrap.hidden !== !may) {
      nudge.wrap.hidden = !may;
      /* Never over what has the focus: it waits until the focus or the page has moved on. */
      if (may) {
        nudge.wrap.style.bottom = ui.bar.offsetHeight + "px";
        var at = focusBox();
        var line1 = nudge.box.getBoundingClientRect();
        if (at && at.bottom > line1.top && at.top < line1.bottom && at.left < line1.right && at.right > line1.left) { nudge.wrap.hidden = true; return; }
      }
      fitBody();
      if (may && nudge.told !== nudge.now.id) {
        nudge.told = nudge.now.id;
        if (nudgeVisit() === null) nudgeKeep(nudge.now.id);
        /* Read out once it stands there. */
        window.setTimeout(function () { if (nudge.now && !nudge.wrap.hidden) announce(NUDGE_NAME + ": " + nudge.now.question + (nudge.now.data && nudge.now.data.hours ? " " + nudge.now.data.hours.split("\\n").join(", ") : "")); }, 100);
      }
    } else if (may) nudgeFit();
  }
  function nudgeDown() {
    nudge.held = true;
    window.clearTimeout(nudge.holding);
  }
  function nudgeUp() {
    if (!nudge.held) return;
    window.clearTimeout(nudge.holding);
    nudge.holding = window.setTimeout(function () { nudge.held = false; nudgePlace(); }, NUDGE_AFTER_TAP);
  }
  /* The page can be scrolled clear of the line, and what the keyboard reaches stops above it. */
  function nudgeFit() {
    if (!nudge.wrap || nudge.wrap.hidden) return;
    nudge.wrap.style.bottom = ui.bar.offsetHeight + "px";
    /* Words that do not fit scroll, by keyboard too. */
    if (nudge.text.scrollHeight > nudge.text.clientHeight + 1) nudge.text.setAttribute("tabindex", "0");
    else nudge.text.removeAttribute("tabindex");
    var tall = ui.bar.offsetHeight + nudge.wrap.offsetHeight;
    if (!ui.pressed) document.body.style.paddingBottom = ui.basePad + tall + "px";
    document.documentElement.style.scrollPaddingBottom = tall + "px";
  }
  /* The pressed button is gone: focus goes to what took its place. */
  function nudgeFocus() {
    var to = nudge.wrap.hidden ? null : nudge.box.querySelector("button");
    if (to) to.focus({ preventScroll: true }); else toBar();
  }
  /* A result that has nothing to press: said, shown, and gone after a while or at the next tap. */
  function nudgeSay(text) {
    say(text, true);
    window.setTimeout(function () { if (ui.good.textContent === text) { say(""); fitBody(); } }, NUDGE_STAYS);
  }

  function nudgeAnswer(ask, answer, pressed) {
    if (nudge.busy) return;
    nudge.busy = true;
    nudge.err.textContent = "";
    var buttons = Array.prototype.slice.call(nudge.box.querySelectorAll("button"));
    buttons.forEach(function (b) { b.setAttribute("aria-disabled", "true"); });
    var free = function () {
      nudge.busy = false;
      buttons.forEach(function (b) { b.removeAttribute("aria-disabled"); });
    };
    /* The question stays, with the reason under it and the pressed button ready to be tried again. */
    var refuse = function (why) {
      free();
      nudge.err.textContent = why;
      fitBody();
      pressed.focus({ preventScroll: true });
      /* On a very short screen the reason can push the answers out of their box. */
      pressed.scrollIntoView({ block: "nearest" });
    };
    api("POST", "/owner/edit/nudge", { id: ask.id, answer: answer }).then(function (res) {
      if (!res.ok && !res.settled) { refuse(words(res.problems, res.message || "That could not be saved.")); return null; }
      var saved = res.ok && typeof res.count === "number" && res.count > 0;
      /* The answer is in: a page that cannot be read again does not undo that. */
      return (saved ? refresh().catch(function (err) { if (isSignin(err)) throw err; }) : Promise.resolve()).then(function () {
        free();
        nudgeKeep("");
        nudge.now = null;
        nudgeDraw();
        if (!res.ok) { nudgeSay(res.message); nudgeFocus(); return; }
        if (res.go) { nudgeGo(res.go); return; }
        if (saved) { nudgeSaved(ask, res); return; }
        nudgeSay(HLNudges.NUDGE_SAID[answer] || "");
        nudgeFocus();
      });
    }).catch(function (err) {
      if (isSignin(err)) { free(); signedOut(); } else refuse(lostWords(err));
    });
  }

  /* A change was made: what now shows, that it is not published, and the ways on. It goes at the next tap elsewhere, like the other offers above the bar, or by itself. */
  function nudgeSaved(ask, res) {
    hintDone();
    ui.savedWaits = false;
    ui.saved.textContent = "";
    /* This is a first change like any other: the hint over Publish comes after this line, never beside it. */
    var hint = LG.labelWaits || !!LG.label || (!lgFlag("shown") && !lgFlag("done"));
    lgUnlabel();
    if (hint) { lgFlag("shown", true); LG.labelWaits = true; }
    dropAlso(true);
    var day = ask.data ? ask.data.date : "";
    var box = el("div", "ol nsaved");
    /* With no hours on any page, the announcement says it. */
    var done = !res.closure ? "" : res.announced && !res.showsHours ? res.text + " " + BAR_LATER : HLDayOff.closedDone(day, day, siteToday());
    box.appendChild(el("p", "", (done ? done + " " : "") + NOT_YET));
    var add = function (label, act, run) {
      var b = button(label, "", run);
      b.setAttribute("data-act", act);
      box.appendChild(b);
    };
    if (res.closure) {
      var row = changeRows().filter(function (r) { return r.id === "e:" + HOURS_OF + "|/specialHours"; })[0];
      if (row && row.href) add("Show me", "nudge-show", function () { showRow(row); });
      if (!res.announced) add("Also say so at the top", "nudge-top", function () { dropAlso(true); openHoursJob("closure", day); });
    }
    add("Undo", "nudge-undo", function () {
      nudgeKeep(ask.id);
      nudge.told = "";
      stepHistory("undo").then(function (step) {
        if (!step.ok) { nudgeKeep(""); return; }
        nudgeLoad();
        var said = ui.good.textContent;
        window.setTimeout(function () { if (ui.good.textContent === said) say(""); }, NUDGE_STAYS);
      });
    });
    nudge.saved = box;
    ui.alsoWaits = box;
    showAlso();
    window.setTimeout(function () { if (ui.also === box) box.querySelector("button").focus({ preventScroll: true }); }, 0);
    var goes = function () {
      if (ui.also !== box) return;
      if (box.contains(ui.root.activeElement)) window.setTimeout(goes, NUDGE_STAYS);
      else dropAlso();
    };
    window.setTimeout(goes, NUDGE_READS);
  }

  /* The line is gone: the hint that waited behind it has its turn, once the tap that sent the line away is over. */
  var nudgeBaseDrop = dropAlso;
  dropAlso = function (waiting) {
    nudgeBaseDrop(waiting);
    if (!nudge.saved || ui.also === nudge.saved || ui.alsoWaits === nudge.saved) return;
    nudge.saved = null;
    if (LG.labelWaits) window.setTimeout(function () { showSaved(); }, NUDGE_AFTER_TAP);
  };

  /* An answer that opens something goes the way Quick changes goes: the job, on its own page; else the page, with the thing outlined. */
  function nudgeGo(go) {
    if (go.job) quickArrive({ id: go.job, date: go.date || "", item: go.item || "" });
    else showRow({ href: go.page, target: String(go.pointer || "") });
  }

  var nudgeBaseApi = api;
  api = function (method, url, body) {
    return nudgeBaseApi(method, url, body).then(function (res) {
      if (method === "POST" && res && res.ok !== false && res.history && !/\\/nudge$/.test(String(url))) nudgeLater();
      return res;
    });
  };
  var nudgeBaseCss = css;
  css = function () {
    return nudgeBaseCss() + "\\n" + [
      ".nudge{position:fixed;left:0;right:0;bottom:0;z-index:2147482999;padding:0 8px 8px;pointer-events:none}",
      ".nudge[hidden]{display:none}",
      /* Never more than a third of the screen: the words scroll, the buttons stay. */
      ".nudge .ol{flex-flow:column;flex-wrap:nowrap;align-items:stretch;gap:6px;width:max-content;max-width:min(100%,36rem);max-height:calc(33vh - 8px);max-height:calc(33dvh - 8px);box-sizing:border-box;padding:8px 12px;font:16px/1.35 system-ui,sans-serif}",
      ".nudge .nt{flex:0 1 auto;min-height:1.35em;overflow-y:auto}",
      ".nudge .nx{flex:none;min-width:0}",
      ".nudge .nq{font-weight:600;overflow-wrap:anywhere}",
      ".nudge .ns{color:" + C.muted + ";font-size:.9375rem}",
      ".nudge .nh{margin:0;padding:0;list-style:none}",
      ".nudge .err{margin:0 0 6px}",
      ".nudge .na{display:flex;flex-wrap:wrap;gap:8px}",
      ".nudge button,.nsaved button{white-space:nowrap}",
      ".nsaved p{flex:1 1 100%}",
      ".nsaved{max-width:min(100%,36rem)}",
      /* A short screen: the answers wrap there too, and scroll down inside the line, never sideways. */
      "@media (max-height:700px){.nudge .nx{flex:0 1 auto;min-height:48px;overflow-y:auto;padding:4px;margin:-4px}}",
      /* A screen as short as 400% zoom leaves: one line of the question, one row of answers and the top of the next, so it shows that there is more. Each scrolls inside the line, which gives up its third only under 256 px. */
      "@media (max-height:340px){.nudge{padding-bottom:2px}.nudge .ol{gap:0;padding:0 12px;max-height:max(33vh - 2px,82px);max-height:max(33dvh - 2px,82px)}.nudge .nt{min-height:1.2em;line-height:1.2}.nudge .nx{min-height:60px;padding:1px 0;margin:0}.nudge .na{gap:2px 8px}.nudge .nx button:focus-visible{outline-offset:-3px}}"
    ].join("\\n");
  };
  var nudgeBaseBuild = buildUi;
  buildUi = function () {
    nudgeBaseBuild();
    nudge.wrap = el("div", "nudge");
    nudge.wrap.hidden = true;
    nudge.box = el("div", "ol");
    nudge.box.setAttribute("role", "region");
    nudge.box.setAttribute("aria-label", NUDGE_NAME);
    nudge.text = el("div", "nt");
    nudge.acts = el("div", "nx");
    nudge.box.appendChild(nudge.text);
    nudge.box.appendChild(nudge.acts);
    nudge.wrap.appendChild(nudge.box);
    /* Before the bar, so Tab reaches it first. */
    ui.root.insertBefore(nudge.wrap, ui.bar);
    /* Whatever is said above the bar, by any part of the editor, sends it away and lets it back. */
    new MutationObserver(nudgePlace).observe(ui.over, { childList: true, characterData: true, subtree: true });
    var quiet = 0;
    var later = function () { window.clearTimeout(quiet); quiet = window.setTimeout(function () { if (nudge.now && nudge.wrap.hidden) nudgePlace(); }, 150); };
    document.addEventListener("focusin", later);
    window.addEventListener("scroll", later, { passive: true });
    window.addEventListener("pointerdown", nudgeDown, true);
    ["pointerup", "pointercancel", "click", "blur"].forEach(function (name) { window.addEventListener(name, nudgeUp, true); });
  };
  var nudgeBaseFit = fitBody;
  fitBody = function () {
    nudgeBaseFit();
    nudgeFit();
  };
  var nudgeBaseHint = hintPlace;
  hintPlace = function () {
    nudgeBaseHint();
    nudgePlace();
  };
  var nudgeBaseAfter = afterClose;
  afterClose = function () {
    nudgeBaseAfter();
    nudgePlace();
  };
  /* The note after an ask stands in the same place. */
  var nudgeBaseNote = tourNote;
  tourNote = function (refocus) {
    nudgeBaseNote(refocus);
    nudgePlace();
  };
  var nudgeBaseEnd = tourEnd;
  tourEnd = function () {
    nudgeBaseEnd();
    nudgePlace();
  };
  var nudgeBaseExit = exitEdit;
  exitEdit = function () {
    nudgeKeep(null);
    nudgeBaseExit();
  };
  var nudgeBaseBegin = begin;
  begin = function (res) {
    nudgeBaseBegin(res);
    /* After the first paint: the page and the bar are there before anything is asked. */
    window.requestAnimationFrame(function () { window.setTimeout(nudgeLoad, 0); });
  };
`;

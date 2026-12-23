// The nudges layer of the owner's editor (the site asks, the owner says yes; docs/EDITING.md, "The site asks"), put in at /*HL_NUDGES*/:
// one quiet line above the bar with a question the site's own rules made (src/nudges/, run by the Worker) and its answers as buttons. It
// waits while anything else stands above the bar or a sheet, a card or a dialog is open. At most two questions a page load.
// Runs inside the editor's own function (script.ts), after the ask box; the demo has a twin in ../try-it/layers/.
// Same rules as script.ts: plain ES2020, no backticks or dollar-brace, nodes only through createElement and textContent.
export const NUDGES_SCRIPT = `
  /* ---------- the site asks (build 12, PR 7) ---------- */

  var NUDGE_NAME = "A quick question";
  var NUDGE_MOST = 2;
  /* How long "Saved, not published." stays when nobody taps. */
  var NUDGE_STAYS = 8000;
  /* now: the question in the line; next: the others the rules gave; done: the ids answered on this page. */
  var nudge = { now: null, next: [], done: [], busy: false, wrap: null, box: null };

  function nudgesOn() { return BOOT.nudges === true; }

  function nudgeLoad() {
    if (!nudgesOn() || dead) return;
    /* An extra: when it cannot be read, nothing is asked and nothing is said. */
    api("GET", "/owner/edit/nudges").then(function (res) { if (res && res.ok) nudgeTake(res.nudges); }).catch(function () {});
  }
  function nudgeTake(list) {
    nudge.next = (Array.isArray(list) ? list : []).filter(function (n) { return nudge.done.indexOf(n.id) < 0; });
    nudge.now = nudge.done.length < NUDGE_MOST ? nudge.next[0] || null : null;
    nudgeDraw();
  }

  function nudgeDraw() {
    clear(nudge.box);
    var ask = nudge.now;
    if (ask) {
      var text = el("p", "nq", ask.question);
      text.id = "hl-nudge-q";
      nudge.box.appendChild(text);
      if (ask.data && ask.data.hours) {
        var hours = el("ul", "nh");
        hours.setAttribute("role", "list");
        ask.data.hours.split("\\n").forEach(function (row) { hours.appendChild(el("li", "", row)); });
        nudge.box.appendChild(hours);
      }
      var acts = el("div", "na");
      ask.answers.forEach(function (answer) {
        var b = button(answer.label, "", function () { nudgeAnswer(ask, answer.id); });
        b.setAttribute("data-act", "nudge-" + answer.id);
        b.setAttribute("aria-describedby", text.id);
        acts.appendChild(b);
      });
      nudge.box.appendChild(acts);
    }
    nudgePlace();
  }

  /* One quiet thing above the bar at a time, and this one is the last in the row: whatever else has something to say there goes first. */
  function nudgeMay() {
    var ask = nudge.now;
    if (!ask || !st || dead || session || sh.open || pend || showBefore || openDialogs > 0) return false;
    if (ui.savedWaits || ui.alsoWaits || quick.point || (tour && tour.note)) return false;
    /* The changes it asks about were published or taken back meanwhile. */
    if (ask.id === "draft" && st.draft.count === 0) return false;
    return ui.over.textContent === "";
  }
  function nudgePlace() {
    if (!nudge.wrap) return;
    var may = nudgeMay();
    if (nudge.wrap.hidden !== !may) {
      nudge.wrap.hidden = !may;
      fitBody();
    } else if (may) nudgeFit();
  }
  /* The page can be scrolled clear of the line, and what the keyboard reaches stops above it. */
  function nudgeFit() {
    if (!nudge.wrap || nudge.wrap.hidden) return;
    nudge.wrap.style.bottom = ui.bar.offsetHeight + "px";
    var tall = ui.bar.offsetHeight + nudge.wrap.offsetHeight;
    document.body.style.paddingBottom = ui.basePad + tall + "px";
    document.documentElement.style.scrollPaddingBottom = tall + "px";
  }
  /* The pressed button is gone: focus goes to what took its place. */
  function nudgeFocus() {
    var to = nudge.wrap.hidden ? null : nudge.box.querySelector("button");
    (to || ui.heading).focus({ preventScroll: true });
  }

  function nudgeAnswer(ask, answer) {
    if (nudge.busy) return;
    nudge.busy = true;
    say("");
    var buttons = Array.prototype.slice.call(nudge.box.querySelectorAll("button"));
    buttons.forEach(function (b) { b.setAttribute("aria-disabled", "true"); });
    var free = function () {
      nudge.busy = false;
      buttons.forEach(function (b) { b.removeAttribute("aria-disabled"); });
    };
    api("POST", "/owner/edit/nudge", { id: ask.id, answer: answer }).then(function (res) {
      if (!res.ok) {
        free();
        if (res.settled) { nudgeTake(res.nudges); nudgeFocus(); }
        say(words(res.problems, res.message || "That could not be saved."));
        return null;
      }
      var saved = typeof res.count === "number" && res.count > 0;
      return (saved ? refresh() : Promise.resolve()).then(function () {
        free();
        nudge.done.push(ask.id);
        if (saved && !res.go) nudgeSaved(ask.id);
        nudgeTake(res.nudges);
        if (res.go) nudgeGo(res.go);
        else if (!saved) nudgeFocus();
      });
    }).catch(function (err) { free(); failed(err); });
  }

  /* A change was made: said once, with the one step back beside it. It goes at the next tap, like the other offers above the bar, or by itself. */
  function nudgeSaved(id) {
    hintDone();
    ui.savedWaits = false;
    ui.saved.textContent = "";
    dropAlso(true);
    var box = el("div", "ol");
    box.appendChild(el("p", "", "Saved, not published."));
    var undo = button("Undo", "", function () {
      stepHistory("undo").then(function (res) {
        if (!res.ok) return;
        /* The question is open again. */
        nudge.done = nudge.done.filter(function (d) { return d !== id; });
        nudgeLoad();
        var said = ui.good.textContent;
        window.setTimeout(function () { if (ui.good.textContent === said) say(""); }, NUDGE_STAYS);
      });
    });
    undo.setAttribute("data-act", "nudge-undo");
    box.appendChild(undo);
    ui.alsoWaits = box;
    showAlso();
    window.setTimeout(function () { if (ui.also === box && !useCard()) undo.focus({ preventScroll: true }); }, 0);
    var goes = function () {
      if (ui.also !== box) return;
      if (box.contains(ui.root.activeElement)) window.setTimeout(goes, NUDGE_STAYS);
      else dropAlso();
    };
    window.setTimeout(goes, NUDGE_STAYS);
  }

  /* An answer that opens something goes the way Quick changes goes: the job, on its own page; else the page, with the thing outlined. */
  function nudgeGo(go) {
    if (go.job) quickArrive({ id: go.job, date: go.date || "" });
    else if (go.page) showRow({ href: go.page, target: String(go.pointer || "") });
    else nudgeFocus();
  }

  var nudgeBaseCss = css;
  css = function () {
    return nudgeBaseCss() + "\\n" + [
      ".nudge{position:fixed;left:0;right:0;bottom:0;z-index:2147482999;padding:0 8px 8px;pointer-events:none}",
      ".nudge[hidden]{display:none}",
      ".nudge .ol{width:max-content;max-width:min(100%,36rem);box-sizing:border-box;padding:10px 12px;font:16px/1.4 system-ui,sans-serif}",
      ".nudge .nq{flex:1 1 100%;font-weight:600;overflow-wrap:anywhere}",
      ".nudge .nh{flex:1 1 100%;margin:0;padding:0;list-style:none}",
      ".nudge .na{display:flex;flex-wrap:wrap;gap:8px}",
      ".nudge button{white-space:nowrap}"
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
    nudge.box.setAttribute("aria-live", "polite");
    nudge.wrap.appendChild(nudge.box);
    /* Before the bar, so Tab reaches it first. */
    ui.root.insertBefore(nudge.wrap, ui.bar);
    /* Whatever is said above the bar, by any part of the editor, sends it away and lets it back. */
    new MutationObserver(nudgePlace).observe(ui.over, { childList: true, characterData: true, subtree: true });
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
  var nudgeBaseBegin = begin;
  begin = function (res) {
    nudgeBaseBegin(res);
    /* After the first paint: the page and the bar are there before anything is asked. */
    window.requestAnimationFrame(function () { window.setTimeout(nudgeLoad, 0); });
  };
`;

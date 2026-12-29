// The hours layer of the owner's editor (build 12, PR 4; docs/EDITING.md, "Hours, closures and announcements"), put in at /*HL_HOURS*/:
// the screens Hours, Closed or different hours and Announcement, the announcement's own row in the typing card, and a closure typed as
// one sentence. Runs inside the editor's own function (script.ts), after the ask box; the demo has a twin in ../try-it/layers/.
// The rules are HLClosure (src/settings/closure-sentence.ts and special-hours.ts), the same the Worker checks a save with.
// Same rules as script.ts: plain ES2020, no backticks or dollar-brace, nodes only through createElement and textContent.
export const HOURS_SCRIPT = String.raw`  /* ---------- hours, closures and announcements (build 12, PR 4) ---------- */

  var NOTICE = "settings:notice";
  var HOURS_OF = "settings:business";
  var CLOSURE = "Closed or different hours";
  var NOT_YET = "Saved, not published.";
  var NO_END = "It stays up until you take it down.";
  var TAKEN_DOWN = "Announcement taken down, not published.";
  var NO_HOURS_SHOWN = "Your site doesn't show opening hours, so the announcement at the top says it.";
  var REAL_DAY = "Pick a real day.";
  var NOT_KEPT = "Not saved yet. Press Save to keep this, or leave again to drop it.";
  /* Said on the first way out with a value that cannot be saved; the second one leaves and lets go of that value alone. */
  var LEAVE_AGAIN = "Not saved yet. Fix this, or leave again to drop it.";
  /* The same for a save that never reached the site: nothing is wrong with the value, and the second way out sends it once more. */
  var LEAVE_LOST = "Couldn't reach the site. Not saved yet. Try again, or leave again to drop it.";
  /* What the saved line says after "... now shows as closed in your hours."; the demo has its own words. */
  var HOURS_KEPT = NOT_YET;
  /* The bar with Publish is behind an open sheet, so a screen that saves inside it also says what to do next. */
  var SAVED_NEXT = "Close this, then press Publish when you're ready.";
  /* A short screen's saved line (words) and, after a save, the second line under it. line is already on the screen. */
  function savedSay(line, words) {
    line.textContent = words;
    if (line.hlNext) { line.hlNext.remove(); line.hlNext = null; }
    if (words !== NOT_YET && words !== TAKEN_DOWN) return;
    var next = el("p", "hrnext", SAVED_NEXT);
    line.parentNode.insertBefore(next, line.nextSibling);
    line.hlNext = next;
  }
  /* done: what the next saved line starts with; up: where Back goes from a screen of this layer that was opened from another one; busy: the button whose save is on its way; hold: what the open screen has typed and not saved. */
  var hr = { done: "", up: null, busy: null, after: null, hold: null };

  function hrToday() {
    return st && st.today ? st.today : new Date().toISOString().slice(0, 10);
  }
  /* The announcement as the draft has it. */
  function hrNotice() {
    var now = { text: "", endsOn: null };
    ((st && st.docs) || []).forEach(function (d) {
      if (d.key === NOTICE) d.fields.forEach(function (f) { if (f.pointer === "/text") now.text = f.value || ""; else now.endsOn = f.value || null; });
    });
    [pubs, edits].forEach(function (from) {
      var text = from[NOTICE + "/text"];
      var day = from[NOTICE + "/endsOn"];
      if (text) { now.text = text.value || ""; if (now.text === "") now.endsOn = null; }
      if (day) now.endsOn = day.value || null;
    });
    return now;
  }
  /* The one that shows: one whose last day has passed is on no page, so it counts as none. */
  function hrShowing() {
    var now = hrNotice();
    return now.text !== "" && (now.endsOn === null || now.endsOn >= hrToday()) ? now : { text: "", endsOn: null };
  }
  /* Whether the site rebuilds itself the night a thing ends. */
  function comesDownAlone() { return !!(st && st.timed && st.timed.auto); }
  /*
   * An announcement the page was not built with stands where the site will show it: above the site's own header, in the site's two colors for
   * it, marked as not published. A page that was built with one draws the draft's words in that.
   */
  function hrStrip() {
    var now = dead || showBefore || !st || document.querySelector('[data-hl-doc="' + NOTICE + '"]') ? { text: "" } : hrShowing();
    var going = !edits[NOTICE + "/text"] && !!pubs[NOTICE + "/text"];
    var key = now.text === "" ? "" : (going ? "going " : "") + now.text;
    if (hr.strip && hr.strip.key === key && hr.strip.host.isConnected) return;
    var held = !!hr.strip && !!hr.strip.host.shadowRoot && !!hr.strip.host.shadowRoot.activeElement;
    if (hr.strip) hr.strip.host.remove();
    hr.strip = null;
    if (key === "") { if (held) toBar(); return; }
    var h = barHost("notice");
    var box = el("div", "hrnotice");
    box.setAttribute("role", "region");
    box.setAttribute("aria-label", "Announcement, " + (going ? "being published" : "not published"));
    var words1 = el("p", "");
    renderText(words1, now.text);
    box.appendChild(words1);
    box.appendChild(el("span", "tag", going ? "Being published" : "New, not published"));
    var change = button("Change", "", function () { openHoursJob("announcement"); });
    change.setAttribute("aria-label", "Change the announcement");
    if (!going) box.appendChild(change);
    h.root.appendChild(box);
    var header = document.querySelector("body header");
    if (header && !header.closest("main")) header.parentNode.insertBefore(h.host, header); else document.body.insertBefore(h.host, document.body.firstChild);
    hr.strip = { host: h.host, key: key };
    if (held && !going) change.focus({ preventScroll: true });
  }
  var hrUpdate = update;
  update = function () {
    hrUpdate();
    hrStrip();
  };
  var hrPaintAll = paintAll;
  paintAll = function () {
    hrPaintAll();
    hrStrip();
  };
  var hrFound = foundNode;
  foundNode = function (target) {
    var n = hrFound(target);
    return !isShowable(n) && hr.strip && String(target || "").indexOf(NOTICE) === 0 ? hr.strip.host : n;
  };
  function hrComesDown(day) {
    var words1 = HLClosure.shortDate(day, hrToday());
    return HLWords.comesDownLine(words1, comesDownAlone());
  }
  function googleLink() {
    var a = el("a", "", "Also update your Google profile (opens in a new tab)");
    a.setAttribute("href", (st && st.google) || "https://business.google.com/");
    a.setAttribute("target", "_blank");
    a.setAttribute("rel", "noopener noreferrer");
    return a;
  }
  /* The phone number or an address line was just changed where it shows: Google has its own copy. */
  function hrOnGoogle(target) {
    return target.page === HOURS_OF && /^\/(phone|specialHours|address(\/\d+)?)$/.test(String(target.pointer));
  }
  offerWith = function (target, box) {
    if (hrOnGoogle(target)) box.appendChild(googleLink());
  };
  offerNone = function (target) {
    if (!hrOnGoogle(target)) return;
    var box = el("div", "ol");
    box.appendChild(googleLink());
    ui.alsoWaits = box;
    showAlso();
  };

  /* An announcement that says the business is closed: the hours can say so too, in one tap. The words are there already, so only the day off is saved, and their last day when they have none. */
  var hrShowSaved = showSaved;
  showSaved = function () {
    var waits = ui.savedWaits;
    hrShowSaved();
    if (!waits || ui.savedWaits || !hr.done) return;
    ui.saved.textContent = hr.done + " " + HOURS_KEPT;
    hr.done = "";
    fitBody();
    /* Two sentences take longer to read than one. */
    window.clearTimeout(ui.savedTimer);
    ui.savedTimer = window.setTimeout(function () { ui.savedTimer = 0; ui.saved.textContent = ""; fitBody(); }, 8000);
  };
  function hrOfferClosed(text) {
    if (!st || !st.business || !st.showsHours) return false;
    var offer = HLDayOff.closedOffer(text, st.business.facts, hrToday());
    if (!offer) return false;
    dropAlso(true);
    var box = el("div", "ol");
    var asks = el("p", "", offer.question);
    asks.id = "hl-also-q";
    box.appendChild(asks);
    var yes = button("Yes", "", function () {
      if (yes.getAttribute("aria-disabled") === "true") return;
      yes.setAttribute("aria-disabled", "true");
      api("POST", "/owner/edit/closure", { entry: offer.entry, until: true }).then(function (res) {
        if (!res.ok) { dropAlso(); say(whyNot(res, "That wasn't changed")); return null; }
        /* Said only of a save that changed the hours and left something to publish. The saved line shows after this, never before. */
        var hoursToo = (res.changed || []).some(function (c) { return c.pointer === "/specialHours"; });
        hr.done = hoursToo && res.count !== 0 ? offer.done : "";
        return refresh().then(function () { dropAlso(); offerNone({ page: HOURS_OF, pointer: "/specialHours" }); });
      }).catch(function (err) { dropAlso(); failed(err); });
    });
    yes.setAttribute("data-act", "closed-too");
    yes.setAttribute("aria-describedby", asks.id);
    box.appendChild(yes);
    ui.alsoWaits = box;
    showAlso();
    return true;
  }
  var hrOfferSame = offerSame;
  offerSame = function (target, old, next) {
    if (target.page === NOTICE && typeof next === "string" && hrOfferClosed(next)) return;
    hrOfferSame(target, old, next);
  };

  var hrCss = css;
  css = function () {
    return hrCss() + "\n" + [
      ".hrnotice{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:4px 12px;padding:8px 16px;background:var(--hl-ink," + C.ink + ");color:var(--hl-silver," + C.white + ");font-family:inherit;font-size:.9375rem;text-align:center}",
      ".hrnotice p{margin:0}",
      ".hrnotice a{color:inherit}",
      ".hrnotice .tag{color:inherit;border:1px dashed currentColor;border-radius:999px;padding:0 10px;font-size:.8125rem}",
      ".hrnotice button{min-height:44px;background:transparent;border:0;color:inherit;text-decoration:underline;text-underline-offset:4px}",
      ".hrnotice button:focus-visible{outline:3px solid currentColor;outline-offset:-4px}",
      ".wk{display:flex;flex-wrap:wrap;align-items:center;gap:0 10px;border-top:1px solid " + C.line + ";padding:4px 0}",
      ".wk .dn{flex:1 1 auto;font-weight:600}",
      ".wk .shut{color:" + C.muted + "}",
      ".wk label.opt{margin-right:0}",
      ".hrtimes{flex:1 1 100%;display:flex;align-items:center;gap:8px;padding:0 0 6px}",
      ".hrtimes input,.hrtimes label{flex:1 1 0;min-width:0}",
      ".hrtimes label{font-size:.9375rem;color:" + C.muted + "}",
      ".hrtimes label input{display:block;width:100%}",
      "button.same{margin:0 0 6px -6px}",
      ".special{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;padding:6px 0;border-bottom:1px solid " + C.line + "}",
      ".special p{flex:1 1 100%;margin:0;font-weight:600;overflow-wrap:anywhere}",
      "input[type=date]{display:block;width:100%;max-width:16rem;min-width:0;appearance:none;-webkit-appearance:none}",
      ".which{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0 8px}",
      ".which button{flex:1 1 auto;white-space:nowrap}",
      ".said p{margin:0 0 6px}",
      ".said p:first-child{font-weight:600}",
      ".said a{padding-left:0}",
      /* Save stays in sight under a list longer than the sheet, and a box reached by keyboard is never under it. */
      ".savebar{position:sticky;bottom:-12px;z-index:1;display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;margin:8px -16px -12px;padding:8px 16px 12px;border-top:1px solid " + C.line + ";background:" + C.white + "}",
      ".savebar.flow{position:static}",
      ".savebar p{margin:0}",
      ".savebar p.hrnext{flex:0 0 100%}",
      "a.hrafter{display:block;margin-top:20px}",
      ".savebar a{padding-left:0}",
      ".wk .err{flex:1 1 100%;margin:0 0 6px}",
      ".crow .cpart{font-size:.9375rem}",
      ".lastday{flex:1 1 100%;display:flex;flex-wrap:wrap;align-items:center;gap:0 10px}",
      ".lastday label.fld{margin:0}",
      ".lastday input[type=date]{flex:1 1 9rem}",
      ".lastday .help{flex:1 1 100%}",
      ".tb:not(.dock):has(.lastday){width:min(28rem,calc(100vw - 16px))}"
    ].join("\n");
  };

  /* A labelled date box. note is the quieter half of its label. */
  function hrDate(host, id, label, note, value, min) {
    var lab = el("label", "fld", label);
    lab.setAttribute("for", id);
    if (note) { lab.appendChild(document.createTextNode(" ")); lab.appendChild(el("span", "note", note)); }
    var input = el("input", "");
    input.setAttribute("type", "date");
    input.id = id;
    input.setAttribute("min", min);
    input.value = value || "";
    host.appendChild(lab);
    host.appendChild(input);
    return input;
  }
  function hrTime(value, name) {
    var input = el("input", "");
    input.setAttribute("type", "time");
    if (name) input.setAttribute("aria-label", name);
    input.value = value;
    return input;
  }
  function hrErr(id) {
    var err = el("p", "err");
    err.setAttribute("role", "alert");
    err.id = id;
    return err;
  }
  /* A box that holds part of a date, or a day no calendar has, reads as empty: it is never saved as "no day". */
  function hrHalf(input) {
    return !!(input.validity && input.validity.badInput);
  }
  /* One digit alone counts only once the box is left, so the box with the cursor is left before it is read. */
  function hrSettle() {
    var at = ui.root.activeElement;
    if (at && at.type === "date") at.blur();
  }
  /* The room the Save bar takes is kept clear under every box; one that fills half the sheet stops sticking. */
  function hrFit() {
    var bar = sh.body.querySelector(".savebar");
    if (!bar) return;
    /* On a short, narrow phone the Google link goes just under the bar, so Save and its two lines still stick. */
    var link = bar.querySelector("a");
    if (link && !link.hidden && bar.offsetHeight > sh.body.clientHeight / 2) {
      link.className = "hrafter";
      bar.parentNode.insertBefore(link, bar.nextSibling);
    }
    var tall = bar.offsetHeight > sh.body.clientHeight / 2;
    bar.classList.toggle("flow", tall);
    sh.body.style.scrollPaddingBottom = tall ? "" : bar.offsetHeight + 8 + "px";
  }
  function hrHome(err) {
    if (err.hlHome) err.hlHome.appendChild(err);
  }
  /* A refusal stands right under the box it is about, tied to it until the next try. */
  function hrRefuse(err, input, text) {
    if (hrLast(text)) return;
    if (input) {
      if (!err.hlHome) err.hlHome = err.parentNode;
      var at = input.closest(".hrtimes") || input;
      at.parentNode.insertBefore(err, at.nextSibling);
    } else hrHome(err);
    err.textContent = hrStays(text);
    hrFit();
    if (!input) return;
    if (!isLostWords(text)) input.setAttribute("aria-invalid", "true");
    setToken(input, err.id, true);
    input.focus({ preventScroll: true });
    showNear(input);
  }
  function hrClear(err, inputs) {
    err.textContent = "";
    hrHome(err);
    inputs.forEach(function (n) { n.removeAttribute("aria-invalid"); setToken(n, err.id, false); });
  }
  /* One save at a time on these screens: each is sent from what was drawn, so a second one beside it could undo the first. The answer is drawn only where it was asked for. */
  function hrPost(btn, name, body, err, done, refused) {
    if (hr.busy) { if (hr.busy !== btn) err.textContent = BUSY_WORDS; return; }
    hr.busy = btn;
    btn.setAttribute("aria-disabled", "true");
    hrHome(err);
    var screen = sh.body.firstChild;
    var here = function () { return sh.open && sh.body.firstChild === screen; };
    var free = function () { hr.busy = null; btn.removeAttribute("aria-disabled"); };
    api("POST", "/owner/edit/" + name, body).then(function (res) {
      if (!res.ok) {
        free();
        var why = whyNot(res, "That wasn't saved");
        if (!here()) sheetSay(why);
        else if (refused) refused(why);
        else err.textContent = why;
        return null;
      }
      return refresh().then(function () { free(); if (here()) done(res); });
    }).catch(function (e) {
      free();
      if (hrLeaving()) hr.hold.lost = true;
      if (isSignin(e)) { hr.hold = null; closeSheet({ noFocus: true }); signedOut(); }
      else if (here() && refused && hrLeaving()) refused(lostWords(e));
      else if (here()) { if (!hrLast(lostWords(e))) err.textContent = hrStays(lostWords(e)); }
      else sheetSay(lostWords(e));
    }).then(function () {
      var after = hr.after;
      if (!after || hr.busy) return;
      hr.after = null;
      if (sh.open) hrLeave(after);
    });
  }

  /* ---------- the hours where they show ---------- */

  var HOURS_ROWS = '[data-hl-doc="settings:business"] [data-hl-f="/hours"]';
  var SPECIAL_ROWS = '[data-hl-doc="settings:business"] [data-hl-f="/specialHours"]';
  /* The rows are a list, not words: a click anywhere on them opens Hours, and the keyboard reaches them like any other thing. */
  function hrReach(dl) {
    if (dl.hlReach) return;
    dl.hlReach = true;
    dl.setAttribute("data-hl-editable", "");
    dl.setAttribute("tabindex", "0");
    dl.setAttribute("aria-describedby", "hl-edit-hint");
    hrName(dl);
    dl.style.cursor = "pointer";
    dl.addEventListener("keydown", function (e) {
      if (e.target !== dl || session || (e.key !== "Enter" && e.key !== " ")) return;
      e.preventDefault();
      var ctx = ctxFor(dl);
      if (ctx) openThing(ctx);
    });
  }
  /* A list of days has no words that name it, so it is a group with the name of what it holds. Its lines keep what they are. */
  function hrName(dl) {
    dl.setAttribute("role", "group");
    dl.setAttribute("aria-label", dl.getAttribute("data-hl-f") === "/hours" ? "Opening hours" : "Days off and different hours");
    dl.querySelectorAll("dt").forEach(function (n) { n.setAttribute("role", "term"); });
    dl.querySelectorAll("dd").forEach(function (n) { n.setAttribute("role", "definition"); });
  }
  var hrCollect = collect;
  collect = function () {
    hrCollect();
    if (st && st.business) document.querySelectorAll(HOURS_ROWS + "," + SPECIAL_ROWS).forEach(hrReach);
  };
  function hrSpecialEdited() {
    return [edits, pubs].some(function (from) { return !!from[HOURS_OF + "/specialHours"]; }) || [].concat((st && st.draft && st.draft.edits) || [], (st && st.draft && st.draft.published && st.draft.published.edits) || []).some(function (e) { return e.page === HOURS_OF && e.pointer === "/specialHours"; });
  }
  /* The days off and different hours under the weekly rows: redrawn from the state while the draft changes them, in the weekly rows' own classes. A page built with none gets a list of its own until then. */
  var hrPaintHours = paintHours;
  paintHours = function () {
    hrPaintHours();
    var rows = st && st.business ? st.business.specialRows : null;
    var want = !!rows && !showBefore && hrSpecialEdited();
    document.querySelectorAll(HOURS_ROWS).forEach(function (weekly) {
      var next = weekly.nextElementSibling;
      var dl = next && next.getAttribute("data-hl-f") === "/specialHours" ? next : null;
      if (!dl) {
        if (!want || rows.length === 0) return;
        dl = el("dl", weekly.className);
        dl.setAttribute("data-hl-f", "/specialHours");
        dl.style.cssText = "border-top:1px solid var(--hl-line,currentColor);padding-top:.75rem";
        dl.hlOwn = { kids: [], none: true };
        weekly.parentNode.insertBefore(dl, weekly.nextSibling);
        hrReach(dl);
      }
      if (!dl.hlOwn) dl.hlOwn = { kids: Array.prototype.slice.call(dl.childNodes), none: false };
      var look = weekly.hlOrig || { cls: "", row: "" };
      dl.hidden = weekly.hidden || (want ? rows.length === 0 : dl.hlOwn.none);
      clear(dl);
      if (!want) { dl.hlOwn.kids.forEach(function (k) { dl.appendChild(k); }); dl.removeAttribute("data-hl-changed"); return; }
      dl.setAttribute("data-hl-changed", "draft");
      rows.forEach(function (r) {
        var row = el("div", look.row);
        row.appendChild(el("dt", look.cls, r.days));
        row.appendChild(el("dd", "", r.time));
        dl.appendChild(row);
      });
    });
    document.querySelectorAll(HOURS_ROWS + "," + SPECIAL_ROWS).forEach(function (dl) { if (dl.hlReach) hrName(dl); });
  };
  /* A link that stood beside the old words goes with them: taken down, or replaced by a closure. */
  var hrPaint = paint;
  paint = function (slot) {
    hrPaint(slot);
    if (slot.target !== NOTICE || slot.ptr !== "/text") return;
    var e = edits[slot.full] || pubs[slot.full];
    var bar = slot.node.closest("[data-hl-doc]");
    if (bar) bar.querySelectorAll("a[href]").forEach(function (a) { if (!a.contains(slot.node)) a.hidden = !!e && !showBefore && (e.value === "" || e.dropsLink === true); });
  };

  /* ---------- the screens ---------- */

  var hrBack = backToMain;
  function hrGoBack() {
    var up = hr.up;
    hr.up = null;
    sh.dlg.classList.remove("tall");
    if (up && (sh.view === "hours" || sh.view === "closure" || sh.view === "announcement" || sh.view.indexOf("biz-") === 0)) up();
    else hrBack();
  }
  /* What is typed on one of these screens and not saved. Every way out (Back, Close, Escape, a tap outside, the handle, the phone's own Back) asks here first, so nothing typed is dropped without a word. */
  function hrUnsaved() {
    if (!hr.hold || !sh.open || sh.body.firstChild !== hr.hold.screen) return false;
    hrSettle();
    return hr.hold.dirty();
  }
  /* The one rule of every screen that saves when it is left: what can be saved is; a value that cannot be keeps the screen open once, with the cursor on it and its reason, and the next way out with nothing changed leaves without it. */
  function hrLeave(next) {
    hr.after = null;
    if (!hrUnsaved()) { hr.hold = null; next(); return; }
    /* A save is on its way: the answer comes first. A way out already asked for is the same one; one pressed during Save is remembered. */
    if (hr.busy && hr.busy.getAttribute("data-act") === "save") { if (!hrLeaving()) hr.after = next; return; }
    var again = hr.hold.stuck === hrTyped();
    hr.hold.out = function () { hr.hold = null; next(); };
    if (again && !hr.hold.lost) { hr.hold.out(); return; }
    /* After a lost connection everything is sent once more; what still cannot be sent is then left. */
    hr.hold.last = again;
    hr.hold.lost = false;
    hr.hold.leaving = true;
    hr.hold.leave(hr.hold.out);
  }
  /* The last try on the way out was in vain too: it leaves when the site still cannot be reached, or for a reason that was already said. A reason heard for the first time keeps the screen. */
  function hrLast(text) {
    if (!hrLeaving() || !hr.hold.last || (!isLostWords(text) && text !== hr.hold.said)) return false;
    hr.hold.out();
    return true;
  }
  function hrLeaving() { return !!hr.hold && hr.hold.leaving; }
  /* A reason to stay, said for a save or for a way out: a way out remembers what it stayed for. words: what is said in place of the usual line. */
  function hrStays(text, words1) {
    if (!hrLeaving()) return text;
    hr.hold.leaving = false;
    hr.hold.stuck = hrTyped();
    hr.hold.said = text;
    if (isLostWords(text)) return LEAVE_LOST;
    return ((text || "") + " " + (words1 || LEAVE_AGAIN)).trim();
  }
  /* Everything the open screen holds, to tell a second way out from a new try. */
  function hrTyped() {
    return JSON.stringify(Array.prototype.map.call(sh.body.querySelectorAll("input,textarea,button[aria-pressed]"), function (n) {
      return n.tagName === "BUTTON" ? n.getAttribute("aria-pressed") : n.type === "checkbox" ? n.checked : hrHalf(n) ? "half" : n.value;
    }));
  }
  /* Another save is on its way: said, and the way out is asked for again. */
  function hrWaits(save, err) {
    if (!hr.busy) return false;
    if (hr.busy !== save) { err.textContent = BUSY_WORDS; if (hr.hold) hr.hold.leaving = false; }
    return true;
  }
  function hrHold(dirty, leave) {
    hr.hold = { screen: sh.body.firstChild, dirty: dirty, leave: leave, leaving: false, stuck: null, said: "", lost: false, last: false, out: null };
  }
  sheetHeld = hrUnsaved;
  sheetLeave = hrLeave;
  backToMain = function () { hrLeave(hrGoBack); };
  var hrClose = closeSheet;
  closeSheet = function (opts) {
    if (!hrUnsaved()) { hrClose(opts); return; }
    var o = Object.assign({}, opts);
    if (o.fromPop) {
      /* The phone's Back has used the sheet's history entry: the sheet stays for now, so it gets one again. */
      delete o.fromPop;
      window.history.pushState({ hlSheet: 1 }, "");
      sh.pushed = true;
    }
    sh.dlg.style.transform = "";
    hrLeave(function () { hrClose(o); });
  };
  /* Escape twice in a row: the browser shuts the dialog by itself the second time. It is put back up, and leaving is asked for as ever. */
  var hrTeardown = teardown;
  teardown = function (opts) {
    if (!hrUnsaved() || sh.dlg.open) { hrTeardown(opts); return; }
    sh.dlg.showModal();
    closeSheet(opts);
  };
  var hrRetarget = retarget;
  retarget = function (x, y) { hrLeave(function () { hrRetarget(x, y); }); };
  function hrShow(spec, o, err) {
    var watch = null;
    hr.hold = null;
    showView(Object.assign({ form: true, onLeave: function () {
      if (watch) watch.disconnect();
      sh.body.style.scrollPaddingBottom = "";
    } }, spec));
    var bar = sh.body.querySelector(".savebar");
    if (bar && window.ResizeObserver) {
      watch = new ResizeObserver(hrFit);
      watch.observe(bar);
      watch.observe(sh.dlg);
    }
    hr.up = o.up || null;
    if (o.up) sh.back.hidden = false;
    sh.err = err || null;
    /* A short form shows all of itself; the week is long either way, so there the page keeps its half. */
    sh.dlg.classList.toggle("tall", spec.id !== "hours");
    grabState();
    hrFit();
  }
  /* The day off already saved for exactly this day: its screen changes that one, so it is never saved twice. */
  function hrOn(day) {
    var list = (day && st && st.business && st.business.facts.specialHours) || [];
    return list.filter(function (e) { return e.from === day; })[0];
  }
  var hrMain = renderMain;
  renderMain = function () {
    var ctx = sh.ctx;
    var screen = !ctx ? "" : ctx.kind;
    if (screen !== "hours" && screen !== "closure" && screen !== "announcement") { hrMain(); return; }
    leaveView();
    sh.base = "main";
    sh.view = "main";
    sh.mainId = screen;
    if (screen === "hours") hoursView({ up: ctx.up });
    else if (screen === "closure") closureView({ up: ctx.up, day: ctx.day, say: !!ctx.day, entry: hrOn(ctx.day) });
    else noticeView({ up: ctx.up });
  };
  /* The jobs Quick changes, the owner home and a nudge open: "closure", "hours" or "announcement". A day (YYYY-MM-DD) opens the closure filled in: that day, Closed, and the box ticked. False when it could not open. */
  function openHoursJob(name, day, up) {
    if (!st || dead || session || (name !== "closure" && name !== "hours" && name !== "announcement")) return false;
    var good = name === "closure" && HLClosure.isDay(day) && day >= hrToday();
    openSheet({ node: ui.more, mark: null, kind: name, slot: null, heading: "", note: "", sectionKey: null, sectionName: "", href: "", day: good ? day : "", up: up || null });
    return true;
  }

  function hoursView(o) {
    var biz = st && st.business;
    if (!biz) { hrShow({ id: "hours", title: "Hours", nodes: [el("p", "snote", "Business details can't be changed here.")] }, o); return; }
    var again = function (more) { return function () { hoursView(Object.assign({ up: o.up }, more)); }; };
    var list = biz.facts.specialHours || [];
    var err = hrErr("hl-hours-err");
    var save = button("Save", "primary", function () {
      /* The list stays where it is: the owner looks at the day that was just changed. */
      var at = sh.body.scrollTop;
      var room = sh.body.getBoundingClientRect();
      var day = -1;
      rows.forEach(function (r, i) {
        var seen = r.row.getBoundingClientRect();
        if (day < 0 && seen.bottom > room.top && seen.top < room.bottom && !same(r.read(), base ? base[DAYS[i]] : "closed")) day = i;
      });
      keep(function () { hoursView({ up: o.up, said: NOT_YET, focus: "save", at: at, day: day }); }, true);
    });
    save.setAttribute("data-act", "save");
    /* A change in the weekly rows is kept before another screen takes their place. */
    var go = function (next) { return function () { if (!hrWaits(save, err)) hrLeave(next); }; };

    var top = el("div", "");
    addAct(top, "A day off or different hours", go(function () { closureView({ up: again({}) }); }), "", "closure");
    list.forEach(function (entry, i) {
      var row = el("div", "special");
      var what = biz.specialRows[i];
      var text = el("p", "", what.days + ": " + what.time);
      text.id = "hl-special-" + i;
      row.appendChild(text);
      var change = button("Change", "", go(function () { closureView({ up: again({}), entry: entry }); }));
      var remove = button("Remove", "", go(function () {
        hrPost(remove, "draft", { page: HOURS_OF, pointer: "/specialHours", value: list.filter(function (e) { return e !== entry; }) }, err, function () {
          again({ said: NOT_YET, focus: "closure", left: hrShowing().text === HLClosure.closureNotice(entry, hrToday()) })();
        });
      }));
      [change, remove].forEach(function (b) { b.setAttribute("aria-describedby", text.id); row.appendChild(b); });
      top.appendChild(row);
    });
    /* The day off is gone, but its announcement is a thing of its own and would still say so. */
    if (o.left) {
      var still = el("div", "warnbox");
      var stillText = el("div", "");
      stillText.appendChild(el("p", "", "The announcement still says: " + hrShowing().text));
      var down = button("Take it down", "", function () { hrPost(down, "draft", { page: NOTICE, pointer: "/text", value: "" }, err, again({ said: TAKEN_DOWN, focus: "closure" })); });
      stillText.appendChild(down);
      still.appendChild(stillText);
      stillText.firstChild.id = "hl-still-says";
      down.setAttribute("aria-describedby", "hl-still-says");
      top.appendChild(still);
    }

    var week = el("div", "");
    week.setAttribute("role", "group");
    week.setAttribute("aria-labelledby", "hl-week");
    var head = el("h3", "part", "Every week");
    head.id = "hl-week";
    week.appendChild(head);
    var base = normHours(biz.facts.hours);
    var none = el("input", "");
    none.setAttribute("type", "checkbox");
    none.checked = base === null;
    var days = el("div", "");
    var rows = DAYS.map(function (d, i) {
      var cur = base ? base[d] : "closed";
      var open = cur !== "closed";
      var row = el("div", "wk");
      var name = el("span", "dn", cap(d));
      name.id = "hl-day-" + d;
      row.setAttribute("role", "group");
      row.setAttribute("aria-labelledby", name.id);
      row.appendChild(name);
      var shut = el("span", "shut", "Closed");
      row.appendChild(shut);
      var lab = el("label", "opt");
      var cb = el("input", "");
      cb.setAttribute("type", "checkbox");
      cb.setAttribute("aria-label", cap(d) + " open");
      cb.checked = open;
      lab.appendChild(cb);
      lab.appendChild(el("span", "", "Open"));
      row.appendChild(lab);
      var times = el("div", "hrtimes");
      var opens = hrTime(open ? cur.opens : "09:00", cap(d) + " opens");
      var closes = hrTime(open ? cur.closes : "17:00", cap(d) + " closes");
      [["Opens", opens], ["Closes", closes]].forEach(function (p) {
        var lab2 = el("label", "", p[0]);
        lab2.appendChild(p[1]);
        times.appendChild(lab2);
      });
      row.appendChild(times);
      var r = { row: row, cb: cb, o: opens, c: closes, shut: shut, times: times, same: null };
      r.read = function () { return cb.checked ? { opens: opens.value, closes: closes.value } : "closed"; };
      if (i > 0) {
        r.same = button("Same as the day above", "linkbtn same", function () {
          var above = rows[i - 1];
          cb.checked = above.cb.checked;
          opens.value = above.o.value;
          closes.value = above.c.value;
          sync();
          announce(cap(d) + " is now the same as " + cap(DAYS[i - 1]) + ".");
          cb.focus({ preventScroll: true });
        });
        r.same.setAttribute("aria-describedby", "hl-day-" + d);
        row.appendChild(r.same);
      }
      days.appendChild(row);
      return r;
    });
    /* The times of a closed day are put away, and "Same as the day above" shows only where it would change something. */
    var sync = function () {
      days.hidden = none.checked;
      rows.forEach(function (r, i) {
        r.times.hidden = !r.cb.checked;
        r.shut.hidden = r.cb.checked;
        if (r.same) r.same.hidden = same(r.read(), rows[i - 1].read());
      });
    };
    days.addEventListener("input", sync);
    days.addEventListener("change", sync);
    none.addEventListener("change", sync);
    sync();
    week.appendChild(days);
    var noneLab = el("label", "opt");
    noneLab.appendChild(none);
    noneLab.appendChild(el("span", "", "Don't show opening hours"));
    week.appendChild(noneLab);
    if (!document.querySelector(HOURS_ROWS)) week.appendChild(el("p", "help", "Opening hours show on the page once you publish."));
    var noteBase = String(biz.facts.hoursNote || "");
    var note = el("input", "");
    note.id = "hl-hours-note";
    note.setAttribute("type", "text");
    note.setAttribute("maxlength", String(FACT_MAX.hoursNote));
    note.value = noteBase;
    var noteLab = el("label", "fld", "Note about hours");
    noteLab.setAttribute("for", note.id);
    /* Above the week, so the rows stay near the Save bar at the end. */
    top.appendChild(noteLab);
    top.appendChild(note);
    var noteChanged = function () { return note.value.trim() !== noteBase; };

    var read = function () {
      if (none.checked) return null;
      var out = {};
      DAYS.forEach(function (d, i) { out[d] = rows[i].read(); });
      return out;
    };
    var inputs = [none];
    rows.forEach(function (r) { inputs.push(r.o, r.c); });
    function keep(next, asked) {
      if (hrWaits(save, err)) return;
      var leaving = hrLeaving();
      hrClear(err, inputs.concat([note]));
      if (same(read(), base) && !noteChanged()) { if (asked) { savedSay(said, "Nothing to save."); announce("Nothing to save."); } else next(); return; }
      /* On the way out the other days and the note are saved beside a day that cannot be; the first refusal is the one said. */
      var bad = null;
      var refuse = function (input, text, on) {
        if (!bad) bad = { input: input, text: text };
        if (leaving && !isLostWords(text)) on();
        else hrRefuse(err, bad.input, bad.text);
      };
      var end = function (res) { if (bad) hrRefuse(err, bad.input, bad.text); else next(res); };
      var saveNote = function (res) {
        if (!noteChanged()) { end(res); return; }
        var words1 = note.value.trim();
        hrPost(save, "draft", { page: HOURS_OF, pointer: "/hoursNote", value: words1 }, err, function (res2) { noteBase = words1; end(res2); }, function (text) { refuse(note, text, end); });
      };
      var saveWeek = function (week1) {
        if (same(week1, base)) { saveNote(); return; }
        hrPost(save, "draft", { page: HOURS_OF, pointer: "/hours", value: week1 }, err, function (res) { base = week1; saveNote(res); }, function (text) {
          var at = -1;
          DAYS.forEach(function (d, i) { if (text.indexOf(cap(d)) >= 0) at = i; });
          var known = at >= 0;
          if (!known) DAYS.forEach(function (d, i) { if (at < 0 && !same(rows[i].read(), base ? base[d] : "closed")) at = i; });
          if (at < 0) at = 0;
          refuse(rows[at].cb.checked ? (/real times/.test(text) ? rows[at].o : rows[at].c) : null, text, function () {
            if (!week1 || !base || !known || same(week1[DAYS[at]], base[DAYS[at]])) { saveNote(); return; }
            var rest = Object.assign({}, week1);
            rest[DAYS[at]] = base[DAYS[at]];
            saveWeek(rest);
          });
        });
      };
      saveWeek(read());
    }
    var bar = el("div", "savebar");
    var said = el("p", "");
    bar.appendChild(save);
    bar.appendChild(said);
    savedSay(said, o.said || "");
    if (o.said && o.said !== TAKEN_DOWN) bar.appendChild(googleLink());
    bar.appendChild(err);
    var nodes = [top, week, bar];
    hrShow({ id: "hours", title: "Hours", nodes: nodes, focus: o.focus === "save" ? save : top.firstChild }, o, err);
    hrHold(function () { return !same(read(), base) || noteChanged(); }, function (next) { keep(next, false); });
    if (o.focus === "save") {
      sh.body.scrollTop = o.at;
      /* The bar has grown by a line or two: the changed day comes out from under it. Where the bar does not stick, Save and its line are shown instead. */
      if (sh.body.querySelector(".savebar.flow")) { showNear(save); showNear(said); }
      else if (o.day >= 0) showNear(rows[o.day].row);
    }
    if (o.said) announce(o.said + (o.left ? " The announcement still says: " + hrShowing().text : "") + " " + SAVED_NEXT);
  }

  /* One day off, or one day (or run of days) with other hours. entry: the one being changed; day: filled in for a job; say: the box starts ticked. */
  function closureView(o) {
    var today = hrToday();
    var old = o.entry || null;
    var showing = hrShowing();
    var shows = !st || st.showsHours !== false;
    var isOpen = !!old && !old.closed;
    var host = el("div", "");
    var first = hrDate(host, "hl-closure-from", "Which day?", "", old ? old.from : o.day, old && old.from < today ? old.from : today);
    var last = hrDate(host, "hl-closure-to", "to", "Last day, if more than one", old && old.to !== old.from ? old.to : "", today);
    var which = el("div", "which");
    which.setAttribute("role", "group");
    which.setAttribute("aria-label", "Closed or open");
    var pick = function (open) {
      return function () { isOpen = open; if (open) usual(); sync(); };
    };
    var shut = button("Closed", "", pick(false));
    var other = button("Open different hours", "", pick(true));
    which.appendChild(shut);
    which.appendChild(other);
    host.appendChild(which);
    var times = el("div", "hrtimes");
    var opens = hrTime(old && !old.closed ? old.opens : "09:00", "");
    var closes = hrTime(old && !old.closed ? old.closes : "17:00", "");
    var typed = !!old && !old.closed;
    [["Opens", opens], ["Closes", closes]].forEach(function (p) {
      var lab = el("label", "", p[0]);
      lab.appendChild(p[1]);
      times.appendChild(lab);
      p[1].addEventListener("input", function () { typed = true; });
    });
    host.appendChild(times);
    /* The times start from that weekday's own hours, until the owner sets one. */
    function usual() {
      var week = st && st.business && st.business.facts.hours;
      if (typed || !week || !HLClosure.isDay(first.value)) return;
      var day = week[DAYS[(new Date(first.value + "T00:00:00Z").getUTCDay() + 6) % 7]];
      if (day && typeof day === "object") { opens.value = day.opens; closes.value = day.closes; }
    }
    var box = el("input", "");
    box.setAttribute("type", "checkbox");
    /* The old day's own announcement follows it to the new day. */
    box.checked = !shows || !!o.say || (!!old && showing.text === HLClosure.closureNotice(old, today));
    box.disabled = !shows;
    var boxLab = el("label", "opt");
    boxLab.appendChild(box);
    boxLab.appendChild(el("span", "", "Also say so at the top of the site"));
    host.appendChild(boxLab);
    if (!shows) host.appendChild(el("p", "help", NO_HOURS_SHOWN));
    var sayPart = el("div", "");
    var sayLab = el("label", "fld", "Announcement");
    sayLab.setAttribute("for", "hl-closure-say");
    var say1 = el("textarea", "");
    say1.id = "hl-closure-say";
    say1.setAttribute("rows", "2");
    var replaces = el("p", "help", "");
    replaces.id = "hl-closure-replaces";
    [sayLab, say1, replaces].forEach(function (n) { sayPart.appendChild(n); });
    host.appendChild(sayPart);
    var own = false;
    say1.addEventListener("input", function () { own = true; });
    say1.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.isComposing) e.preventDefault(); });

    var read = function () {
      var entry = { from: first.value, to: last.value || first.value };
      if (old && old.label) entry.label = old.label;
      if (isOpen) { entry.opens = opens.value; entry.closes = closes.value; } else entry.closed = true;
      return entry;
    };
    function sync() {
      shut.setAttribute("aria-pressed", String(!isOpen));
      other.setAttribute("aria-pressed", String(isOpen));
      times.hidden = !isOpen;
      sayPart.hidden = !box.checked;
      var entry = read();
      if (!own) say1.value = HLClosure.specialHoursProblems([entry], today).length === 0 ? HLClosure.closureNotice(entry, today) : "";
      replaces.textContent = showing.text !== "" && showing.text !== say1.value ? "This replaces: " + showing.text : "";
      replaces.hidden = replaces.textContent === "";
      setToken(say1, replaces.id, !replaces.hidden);
      if (first.value) last.setAttribute("min", first.value > today ? first.value : today);
    }
    host.addEventListener("input", sync);
    host.addEventListener("change", sync);
    /* The sentence that will show comes into sight with the box. */
    box.addEventListener("change", function () { sync(); if (box.checked) showNear(sayPart); });
    first.addEventListener("change", usual);
    usual();
    sync();

    var err = hrErr("hl-closure-err");
    /* What the screen held at the last Save, while its answer can still be on the screen. */
    var tried = null;
    var refuse = function (text) {
      hrRefuse(err, /last day/.test(text) ? last : /closes at|real times|opening/.test(text) ? closes : /announcement/i.test(text) ? say1 : first, text);
    };
    var save = button("Save", "primary", function () {
      hrClear(err, [first, last, opens, closes, say1]);
      var entry = read();
      hrSettle();
      tried = hrTyped();
      var half = [first, last].filter(hrHalf)[0];
      if (half) { hrRefuse(err, half, REAL_DAY); return; }
      var wrong = HLClosure.specialHoursProblems([entry], today);
      if (wrong.length > 0) { refuse(wrong[0]); return; }
      var body = { entry: entry };
      if (box.checked) body.announce = { text: say1.value.replace(/\s+/g, " ").trim() };
      if (old) body.replaces = { from: old.from, to: old.to };
      hrPost(save, "closure", body, err, function (res) { closureDone(o, entry, res); }, refuse);
    });
    save.setAttribute("data-act", "save");
    var bar = el("div", "savebar");
    bar.appendChild(save);
    bar.appendChild(err);
    hrShow({ id: "closure", title: CLOSURE, nodes: [host, bar], focus: first }, o, err);
    /* A day off is not made by leaving: the first way out says so and stays, the next one leaves. */
    var typed1 = function () { return JSON.stringify([read(), box.checked, own ? say1.value : "", hrHalf(first), hrHalf(last)]); };
    var start = typed1();
    hrHold(function () { return typed1() !== start; }, function () {
      /* Why Save was just refused stays in front, with the cursor on the box it is about; once something has changed it is no longer true. */
      var why = tried === hrTyped() ? err.textContent : "";
      var about = why ? [first, last, opens, closes, say1].filter(function (n) { return n.getAttribute("aria-invalid") === "true"; })[0] : null;
      tried = null;
      if (!why) hrClear(err, [first, last, opens, closes, say1]);
      err.textContent = (why + " " + hrStays("", NOT_KEPT)).trim();
      hrFit();
      var to = about || save;
      /* After the key press: a date box that takes the focus while Escape is still being handled gets the same Escape, and one press would leave. */
      window.setTimeout(function () {
        if (!sh.open || !sh.body.contains(to)) return;
        to.focus({ preventScroll: true });
        showNear(about || err);
      }, 0);
    });
  }
  /* What was kept, when it comes down, and the one other place it has to be said. */
  function closureDone(o, entry, res) {
    var told = el("div", "said");
    var row = HLClosure.formatSpecialHours(entry, hrToday());
    var same1 = Array.isArray(res.changed) && res.changed.length === 0;
    var line1 = el("p", "");
    told.appendChild(line1);
    savedSay(line1, same1 ? "Your site already says that, so nothing changed." : NOT_YET);
    told.appendChild(el("p", "", row.days + ": " + row.time));
    if (res.announced && !document.querySelector('[data-hl-doc="' + NOTICE + '"]')) told.appendChild(el("p", "", BAR_LATER));
    told.appendChild(el("p", "", hrComesDown(entry.to)));
    told.appendChild(googleLink());
    var acts = el("div", "acts");
    var done = button("Done", "primary", function () { closeSheet({}); });
    acts.appendChild(done);
    hrShow({ id: "closure", title: CLOSURE, nodes: [told, acts], focus: done }, o);
    announce(told.firstChild.textContent + (same1 ? "" : " " + SAVED_NEXT));
  }

  var BAR_LATER = "The announcement shows at the top of every page once you publish.";
  function noticeView(o) {
    var now = hrShowing();
    var host = el("div", "");
    var lab = el("label", "fld", "Words");
    lab.setAttribute("for", "hl-notice-words");
    var box = el("textarea", "");
    box.id = "hl-notice-words";
    box.setAttribute("rows", "3");
    box.value = now.text;
    var count = el("p", "help count");
    count.id = "hl-notice-count";
    box.setAttribute("aria-describedby", count.id);
    box.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.isComposing) e.preventDefault(); });
    [lab, box, count].forEach(function (n) { host.appendChild(n); });
    var day = hrDate(host, "hl-notice-day", "Show until", "", now.endsOn, hrToday());
    var till = el("p", "help");
    till.id = "hl-notice-till";
    setToken(day, till.id, true);
    host.appendChild(till);
    var sync = function () {
      var left = 120 - box.value.length;
      count.textContent = lettersLeft(left);
      count.classList.toggle("bad", left < 0);
      till.textContent = HLClosure.isDay(day.value) ? hrComesDown(day.value) : NO_END;
    };
    host.addEventListener("input", sync);
    host.addEventListener("change", sync);
    sync();
    var err = hrErr("hl-notice-err");
    var again = function (said) { return function () { noticeView({ up: o.up, said: said }); }; };
    var typed = function () { return box.value.replace(/\s+/g, " ").trim(); };
    var keep = function (next) {
      hrClear(err, [box, day]);
      savedSay(said, "");
      hrSettle();
      var text = typed();
      var on = day.value || null;
      var bad = hrHalf(day) ? { input: day, text: REAL_DAY } : text === "" ? { input: box, text: "This line can't be empty." } : null;
      var stay = function () { hrRefuse(err, bad.input, bad.text); };
      /* On the way out the half that can be saved is, beside the one that cannot. */
      var other = function () {
        var words1 = bad.input === day;
        if (!hrLeaving() || bad.text === NETWORK || (words1 ? text === "" || text === now.text : now.text === "" || hrHalf(day) || on === now.endsOn)) { stay(); return; }
        hrPost(save, "draft", words1 ? { page: NOTICE, pointer: "/text", value: text } : { page: NOTICE, pointer: "/endsOn", value: on }, err, function () { if (words1) now.text = text; else now.endsOn = on; stay(); }, stay);
      };
      if (bad) { other(); return; }
      if (text === now.text && on === now.endsOn) { savedSay(said, "Nothing to save."); announce("Nothing to save."); return; }
      var body = text === now.text ? { page: NOTICE, pointer: "/endsOn", value: on } : { page: NOTICE, pointer: "/text", value: text };
      if (text !== now.text && on !== now.endsOn) body.endsOn = on;
      hrPost(save, "draft", body, err, function () {
        next();
        if (text !== now.text) hrOfferClosed(text);
      }, function (t) { bad = { input: /^Pick /.test(t) ? day : box, text: t }; if (body.endsOn === undefined) stay(); else other(); });
    };
    var save = button("Save", "primary", function () { keep(again(NOT_YET)); });
    save.setAttribute("data-act", "save");
    var said = el("p", "");
    var bar = el("div", "savebar");
    bar.appendChild(save);
    if (now.text !== "") {
      var down = button("Take it down", "", function () { hrPost(down, "draft", { page: NOTICE, pointer: "/text", value: "" }, err, again(TAKEN_DOWN)); });
      bar.appendChild(down);
    }
    bar.appendChild(said);
    savedSay(said, o.said || "");
    if (o.said === NOT_YET && !document.querySelector('[data-hl-doc="' + NOTICE + '"]')) bar.appendChild(el("p", "", BAR_LATER));
    bar.appendChild(err);
    /* On a touch screen the words are not focused for the owner: the keyboard would cover the screen. */
    hrShow({ id: "announcement", title: "Announcement", nodes: [host, bar], focus: o.said || useCard() ? save : box }, o, err);
    hrHold(function () { return !(typed() === "" && now.text === "") && (typed() !== now.text || (day.value || null) !== now.endsOn || hrHalf(day)); }, keep);
    if (o.said) showNear(save);
    if (o.said) announce(o.said + " " + SAVED_NEXT);
  }

  /* ---------- the announcement where it shows: typed at once, with the day it shows until and Take it down beside Done ---------- */

  var hrWordActs = wordActs;
  wordActs = function (host, slot, done, cancel, bold) {
    if (slot.target !== NOTICE) { hrWordActs(host, slot, done, cancel, bold); return; }
    var now = hrNotice();
    var row = el("div", "lastday");
    var day = hrDate(row, "hl-card-day", "Show until", "", now.endsOn, hrToday());
    var till = el("p", "help");
    till.id = "hl-card-till";
    setToken(day, till.id, true);
    var sync = function () { till.textContent = HLClosure.isDay(day.value) ? hrComesDown(day.value) : NO_END; };
    sync();
    day.addEventListener("input", hrDayOk);
    day.addEventListener("change", function () { sync(); if (session && session.card) { session.measure = true; cardPlace(); } else placeToolbar(); });
    day.addEventListener("keydown", function (e) {
      if (e.key !== "Enter") return;
      e.preventDefault();
      if (session && session.card) cardDone(); else finishEdit(true);
    });
    row.appendChild(till);
    session.day = day;
    session.dayWas = day.value;
    host.appendChild(row);
    host.appendChild(done);
    host.appendChild(cancel);
    if (now.text !== "") {
      var down = button("Take it down", "", hrTakeDown);
      down.setAttribute("data-act", "down");
      host.appendChild(down);
    }
    /* Tab from the words goes to the last day first, as it is read. */
    if (!session.card) ui.tbFirst = day;
  };
  /* A refusal about the day belongs to the date box, not to the words. */
  function hrDayOk() {
    var s = session;
    if (!s || !s.day || !s.day.hasAttribute("aria-invalid")) return;
    s.day.removeAttribute("aria-invalid");
    var err = s.card ? s.err : ui.tbErr;
    setToken(s.day, err.id, false);
    if (s.card) setToken(s.ta, err.id, true);
    err.textContent = "";
  }
  function hrDayErr(text) {
    var s = session;
    if (!s || !s.day) return;
    if (!s.card) { toolbarError(""); ui.tbErr.id = "hl-day-err"; }
    var err = s.card ? s.err : ui.tbErr;
    if (s.card) setToken(s.ta, err.id, false);
    s.day.setAttribute("aria-invalid", "true");
    setToken(s.day, err.id, true);
    err.textContent = text;
    s.day.focus({ preventScroll: true });
    if (s.card) { s.measure = true; cardPlace(); showNear(s.day); } else placeToolbar();
  }
  function hrSessionErr(text) {
    if (/^Pick /.test(text)) { hrDayErr(text); return; }
    if (session && session.card) session.err.textContent = text; else toolbarError(text);
  }
  function hrFailed(err) {
    if (session) session.saving = false;
    if (isSignin(err)) { if (session && session.card) closeCard(); else endEdit(); signedOut(); } else hrSessionErr(lostWords(err));
  }
  /* What was typed is let go: the announcement goes, its link and its last day with it. */
  function hrTakeDown() {
    if (!session || session.saving) return;
    session.saving = true;
    api("POST", "/owner/edit/draft", { page: NOTICE, pointer: "/text", value: "" }).then(function (res) {
      if (session) session.saving = false;
      if (!res.ok) { hrSessionErr(whyNot(res, "That wasn't saved")); return null; }
      if (session && session.card) closeCard(); else endEdit();
      return refresh().then(function () { announce(TAKEN_DOWN); });
    }).catch(hrFailed);
  }
  function hrNewDay() {
    return !!session && !!session.day && session.day.value !== session.dayWas;
  }
  /* The words and the last day are one save, so one step of Undo. */
  var hrCommitOne = commitTextOne;
  commitTextOne = function (slot, posted, more) {
    if (slot.target !== NOTICE) return hrCommitOne(slot, posted, more);
    var body = { page: NOTICE, pointer: slot.ptr, value: posted };
    if (hrNewDay() && posted !== "") body.endsOn = session.day.value || null;
    return api("POST", "/owner/edit/draft", body).then(function (res) {
      if (!res.ok) {
        var why = whyNot(res, "That wasn't saved");
        /* The words' own refusal is written first; one about the day then moves to its box. */
        if (/^Pick /.test(why)) window.setTimeout(function () { hrDayErr(why); }, 0);
        return { ok: false, message: why };
      }
      return refresh().then(function () { return { ok: true, changed: true }; });
    });
  };
  /* Only the last day was changed: it is saved, and then the words close as they are. */
  function hrDayFirst(base, node) {
    return function (next) {
      hrDayOk();
      if (session && !session.saving && session.day) {
        hrSettle();
        if (hrHalf(session.day)) { hrDayErr(REAL_DAY); return; }
      }
      if (!session || session.saving || !hrNewDay() || readRaw(node()) !== session.raw || session.raw === "") { base(next); return; }
      session.saving = true;
      api("POST", "/owner/edit/draft", { page: NOTICE, pointer: "/endsOn", value: session.day.value || null }).then(function (res) {
        if (session) session.saving = false;
        if (!res.ok) { hrSessionErr(whyNot(res, "That wasn't saved")); return; }
        base(function () { refresh().then(function () { announce(CHANGED); if (next) next(); }); });
      }).catch(hrFailed);
    };
  }
  var hrCardDone = cardDone;
  cardDone = function (next) {
    if (!session || !session.card) return;
    hrDayFirst(hrCardDone, wordsNode)(next);
  };
  var hrFinish = finishEdit;
  finishEdit = function (save, next) {
    if (!save || !session) { hrFinish(save, next); return; }
    hrDayFirst(function (n) { hrFinish(true, n); }, wordsNode)(next);
  };

  /* ---------- a closure in one sentence: read here, saved like the screen's, never an AI call ---------- */

  var hrMatch = freeMatch;
  freeMatch = function (text, pages, parts) {
    var known = hrMatch(text, pages, parts);
    if (known || !st || !st.business) return known;
    var found = HLClosure.parseClosure(text, hrToday());
    return found ? { cmd: "closure", found: found } : null;
  };
  var hrLineSay = lineSay;
  lineSay = function (text, good) {
    /* The two dates go when the line has its answer, whatever it is, so focus moves off them first. */
    if (hr.which && hr.which.contains(ui.root.activeElement)) (line.send.hidden ? line.see : line.send).focus({ preventScroll: true });
    hrLineSay(text, good);
    if (hr.which) hr.which.remove();
    hr.which = null;
  };
  /* "next Friday" is meant two ways: which one is asked here, free, with the two dates to tap. */
  function hrWhich(found) {
    /* What was typed is on its way, so it leaves the box, and the question says what it is about. */
    hr.asked = line.box.value.trim();
    lineClear();
    if (tour) tourEnd();
    chatLine(null);
    lineSay("\u201c" + hr.asked + "\u201d: " + found.which, true);
    var group = hr.which = el("div", "choices");
    group.setAttribute("role", "group");
    group.setAttribute("aria-labelledby", line.status.id);
    found.choices.forEach(function (choice) {
      var chip = button(choice.words, "chip", function () { hrLineClose(choice.entry, hr.asked); });
      chip.setAttribute("data-act", "closure-" + choice.entry.from);
      group.appendChild(chip);
    });
    line.status.parentNode.insertBefore(group, line.status.nextSibling);
    fitBody();
    group.firstChild.focus({ preventScroll: true });
    return true;
  }
  var hrRun = freeRun;
  freeRun = function (cmd) {
    if (cmd.cmd !== "closure") return hrRun(cmd);
    if (cmd.found.ask) return freeWhy(cmd.found.ask);
    return cmd.found.which ? hrWhich(cmd.found) : hrLineClose(cmd.found.entry);
  };
  function hrLineClose(entry, asked) {
    if (lay.busy || ui.stepping) return freeWhy(BUSY_WORDS);
    lineBusy(true);
    var was = hrShowing();
    var back = function () { if (asked && line.box.value === "") linePut(asked, []); };
    api("POST", "/owner/edit/closure", { entry: entry }).then(function (res) {
      if (!res.ok) { lineBusy(false); back(); lineSay(whyNot(res, "That wasn't changed")); return null; }
      return refresh().then(function () {
        lineBusy(false);
        if (Array.isArray(res.changed) && res.changed.length === 0) { lineClear(); lineSay("Your site already says that, so nothing changed."); return; }
        lineSay("");
        /* The line over the page is the first of these; why, and what the announcement replaced, stay in the chat. */
        freeDone(["Done: " + res.closure + "." + (res.announced ? " The announcement says so" + (res.showsHours === false ? "." : " too.") : ""),
          res.showsHours !== false ? "" : res.announced ? "Your site doesn't show opening hours, so that is where visitors read it." : NO_HOURS_SHOWN,
          res.announced ? HLSteps.replacedLine(was, res.text, hrToday()) : ""].filter(Boolean).join("\n"), false, asked);
        var shows = res.announced ? foundNode(NOTICE + "/text") : null;
        if (shows) { shows.scrollIntoView({ block: "center", behavior: "instant" }); pop(shows); }
      });
    }).catch(function (e) { lineBusy(false); back(); if (isSignin(e)) { closeSheet({}); signedOut(); } else lineSay(lostWords(e)); });
    return true;
  }`;

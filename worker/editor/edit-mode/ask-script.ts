// The ask box's browser code (docs/superpowers/specs/2026-12-10-edit-mode-build-2-design.md, A12; build 5, P6). Spliced into build 1's
// script at ASK_MARKER (contract.ts) only while the ask box is on; with it off the marker is removed and nothing ships.
// It runs inside build 1's function, so it sees `ui`, `st`, `api`, `el`, `button`, `say`, `ingest`, `sh`, `showView` and the rest, and
// The screens themselves are in layers/ask-answers.ts, which this script starts with and the demo shares.
// plugs in by wrapping ingest, update, buildUi and noEdit (function declarations, which can be reassigned) and by filling ASKHOOK,
// which the sheet reads: whether asking is on, the credits left, the ask screen and the suggestion call.
// Build 11: the one text box is the ask line at the top of the sheet (script.ts); this screen shows what comes back from asking.
// Same rules as script.ts: plain ES2020, no backticks or dollar-brace, every node built with createElement and textContent.

import { ASK_ANSWERS_SCRIPT } from "./layers/ask-answers.ts";

export const ASK_SCRIPT = ASK_ANSWERS_SCRIPT + String.raw`  /* ---------- the ask box ---------- */

  var ASK = BOOT.ask || null;
  /* Draws the offer to build something new; set by the layer big-build.ts, which is served only while such builds are on. */
  var BIGHOOK = null;
  var ask = { credits: null, last: null, answering: false, held: null, spent: false, cur: null, dropping: false, go: null };
  var askBaseBuildUi = buildUi;
  buildUi = function () {
    askBaseBuildUi();
    if (ASK) askBuildUi();
  };
  var askBaseIngest = ingest;
  ingest = function (res) {
    askBaseIngest(res);
    if (ASK && res.ask) {
      ask.credits = res.ask.credits;
      ask.last = res.ask.lastAsk || null;
    }
  };
  var askBaseUpdate = update;
  update = function () {
    if (ASK && ui.drop) ui.drop.hidden = !ask.last;
    askBaseUpdate();
  };
  var askBaseNoEdit = noEdit;
  noEdit = function () {
    askBaseNoEdit();
    if (ASK) ui.slot.hidden = true;
  };
  if (ASK) {
    ASKHOOK = {
      on: function () { return !noAskHere; },
      credits: function () { return ask.credits; },
      describe: function (ids) { return askOnce("describe", { uploads: ids }); },
      tidy: function (title, notes) { return askOnce("tidy", { title: title, notes: notes }); },
      view: askView,
      suggest: askSuggest,
      live: function () { return !!ask.cur && !!ask.go && sh.view === "ask"; },
      go: function () { if (ask.go) ask.go(); }
    };
  }

  /* The bar keeps only Drop last ask; asking itself is in the sheet. */
  function askBuildUi() {
    ui.drop = button("Drop last ask", "act", dropLast);
    ui.drop.hidden = true;
    ui.slot.appendChild(ui.drop);
  }
  function askRender() {
    if (!ui.drop) return;
    update();
  }

  /* The two asks with a button of their own (build 12): a few words for each new photo, and notes made into a post. */
  function askOnce(name, body) {
    return api("POST", "/owner/edit/ask/" + name, body).then(function (res) {
      if (res && res.credits) { ask.credits = res.credits; askRender(); }
      return res;
    });
  }
  /* One suggestion: the AI offers options for one field; nothing is saved until the owner picks one. */
  function askSuggest(slot, style, typed) {
    return api("POST", "/owner/edit/ask/suggest", typeof typed === "string" ? { page: pagePath, pointer: slot.full, style: style, typed: typed } : { page: pagePath, pointer: slot.full, style: style }).then(function (res) {
      if (res && res.credits) { ask.credits = res.credits; askRender(); }
      return res;
    });
  }

  /* The ask screen, as a view in the sheet: what comes back from the ask line's words (status, say-back, question, what could not be done). The words and
     their Send are the line at the top of the sheet; the section (block is its page-file index) or whole page they are about is its chip. */
  function askView(aim) {
    ask.answering = false;
    ask.spent = false;
    var token = {};
    ask.cur = token;
    lineMax(ASK && ASK.maxAskChars ? ASK.maxAskChars : 500);
    var box = line.box;
    /* The result area describes the box, so a question back or a problem is read with the field it is about. */
    box.setAttribute("aria-describedby", "hl-line-chip hl-line-hint hl-line-status hl-ask-status");
    var status = el("div", "askstatus");
    status.id = "hl-ask-status";
    status.setAttribute("role", "status");
    status.setAttribute("tabindex", "-1");
    var busy = false;
    var reqNow = null;
    /* The one way to a person, shown only after a "can't" (build 13), with its line. */
    /* The owner's own words, with the answers to any question back: what Change my ask puts in the box again. */
    var myWords = "";
    /* The same as they stood when the question on the screen came: an answer is added to these once, however often it is sent. */
    var askedWords = "";
    /* The id of the say-back that is up: Do it and Cancel are for that one, whatever another screen has asked since. */
    var sayId = null;
    /* The say-back, the big view and the partial message (build 9): one block under the status line, in place of the acts. */
    var sayBox = el("div", "sayback");
    sayBox.hidden = true;
    /* The request screen for this ask: what is held with it (what the AI said was missing) goes along. */
    function openPerson(words) {
      sendView(sh.ctx || lineCtx(), "", words, sendAsked);
    }
    function sendAsked(words) {
      return api("POST", "/owner/edit/ask/send", { words: words, page: pagePath, what: sh.ctx ? whatOf(sh.ctx) : "", at: sh.ctx ? atOf(sh.ctx) : "" });
    }
    var sayUp = false;
    /* A held answer has the sheet to itself: the line is put away and the sheet is tall, so what is asked is on the screen. Its
       words stay in the box for Change my ask. */
    var held = false;
    function holding(on) {
      if (held === !!on) return;
      held = !!on;
      lineHide(held);
      sh.dlg.classList.toggle("tall", held);
      grabState();
    }
    var buildShort = false;
    var sayReach = "page";
    var alive = function () { return ask.cur === token && sh.open; };
    /* A busy Send keeps focus and says why (aria-disabled), instead of dropping focus as a disabled button does. */
    function sendOff(off) {
      lineBusy(off);
    }
    function show(lines, problems) {
      clear(status);
      lines.forEach(function (line) { if (line) status.appendChild(el("p", "", line)); });
      if (problems && problems.length) {
        var ul = el("ul", "");
        problems.forEach(function (p) { ul.appendChild(el("li", "", p)); });
        status.appendChild(ul);
      }
    }
    /* While a say-back is shown the words are read-only, and the line says what to do. */
    function lock(on) {
      lineLock(on);
    }

    function letGo(id) {
      api("POST", "/owner/edit/ask/cancel", id ? { held: id } : {}).catch(function () {});
    }
    function forget() {
      sayUp = false;
      letGo(sayId);
    }
    function sayLines(head, lines, also) {
      clear(sayBox);
      var h = el("p", "sayhead", head);
      h.setAttribute("tabindex", "-1");
      /* Focus goes to the heading, so what stands under it is read with it. */
      h.setAttribute("aria-describedby", ("hl-ask-lines " + (also || "")).trim());
      sayBox.appendChild(h);
      askList(sayBox, lines, "hl-ask-lines");
      return h;
    }
    function sayPart(id, words1) {
      sayBox.appendChild(el("p", "", words1)).id = id;
    }
    function showActs() {
      holding(false);
      lock(false);
      sayUp = false;
      sayBox.hidden = true;
      lineBoth();
      box.focus({ preventScroll: true });
    }
    function putBox(text) {
      box.value = text;
      lineGrow();
      lineCount();
    }
    function changeAsk() {
      if (busy) return;
      forget();
      showActs();
      putBox(myWords);
    }
    /* A held ask (build 13): said back in the editor's words; Do it, or a tap on a time, applies it with no AI call and no charge. */
    function showHeld(res) {
      ask.answering = false;
      sayId = res.held || null;
      lineLabel(null);
      putBox(myWords);
      var head = askHeldDraw(sayBox, res, {
        act: function (answer, control) { doIt(res, answer, control); },
        change: changeAsk,
        cancel: function () { if (busy) return; forget(); closeSheet({}); }
      });
      sayBox.hidden = false;
      sayUp = true;
      holding(true);
      askFocus(head);
    }
    function showWords(res) {
      ask.answering = false;
      sayId = res.held || null;
      lineLabel(null);
      putBox(myWords);
      var head = askWordsDraw(sayBox, res.question, {
        act: function (text, control) {
          if (busy) return;
          busy = true;
          control.setAttribute("aria-disabled", "true");
          var back = function () { busy = false; control.removeAttribute("aria-disabled"); };
          api("POST", "/owner/edit/ask/do", { held: res.held, answer: text }).then(function (next) {
            back();
            /* An ask that is still held (words that are too long) keeps the box; a question that has run out, or a changed site, frees the line. */
            if (next.outcome === "refused") {
              show([next.message], next.problems);
              if (next.held) control.focus({ preventScroll: true });
              else showActs();
              return;
            }
            if (!next.ok && next.outcome !== "unusable") { show([next.message || "That did not work. Try again."]); control.focus({ preventScroll: true }); return; }
            holding(false);
            sayUp = false;
            sayBox.hidden = true;
            onAnswer(next, true);
          }).catch(function (err) {
            back();
            lost(err, control);
          });
        },
        change: changeAsk,
        cancel: function () { if (busy) return; forget(); closeSheet({}); }
      });
      sayBox.hidden = false;
      sayUp = true;
      holding(true);
      askFocus(head);
    }
    /* No reply came. What was asked for may have been made, so the page is read again; a second press gets the first one's answer. */
    function lost(err, control) {
      if (isSignin(err)) { closeSheet({ noFocus: true }); signedOut(); return; }
      if (alive()) { show([NETWORK]); control.focus({ preventScroll: true }); }
      loadPieces().then(refresh).catch(function () {});
    }
    /* Changes that landed while this screen was away: shown as any are, then the part that is left is said in the bar. */
    function away(res) {
      var view = HLSteps.leftView(res.left || [], false);
      askTour(res, function () { say([res.message].concat(view.notes, view.head ? [view.head].concat(view.parts) : []).join(" ")); });
    }
    function doIt(said, answer, control) {
      if (busy) return;
      busy = true;
      control.setAttribute("aria-disabled", "true");
      /* From here the ask is no longer let go by Escape or Back: it is being made. */
      sayUp = false;
      show(["Making your changes…"]);
      var back = function () { busy = false; sayUp = true; control.removeAttribute("aria-disabled"); };
      api("POST", "/owner/edit/ask/do", answer ? { held: said.held, answer: answer } : { held: said.held }).then(function (res) {
        if (res.credits) { ask.credits = res.credits; askRender(); }
        if (res.outcome === "done" || res.outcome === "partial") {
          busy = false;
          var left = res.left && res.left.length ? res.left : said.left || [];
          ask.last = { count: res.count || 1 };
          askRender();
          if (left.length > 0) {
            res.left = left;
            res.bigBuild = res.bigBuild || said.bigBuild;
            res.outcome = "partial";
            if (alive()) showLeft(res);
            else away(res);
            return;
          }
          if (alive()) closeSheet({});
          askTour(res, function () { announce(res.message); });
          return;
        }
        back();
        if (!alive()) { if (res.held) sayId = res.held; forget(); return; }
        /* Another day still misses its time: that one is asked next. */
        if (res.outcome === "say-back" && res.lines) { show([]); showHeld(res); return; }
        if (res.outcome === "nothing" && res.left) { showLeft(res); return; }
        show([res.message || "That did not work. Try again."], res.problems);
        /* A say-back that has run out, or cannot be made, is over: the words are free again. One that is still held keeps its question up, with the reason. */
        if ((res.outcome === "refused" && !res.held) || res.outcome === "unusable") showActs();
        else control.focus({ preventScroll: true });
      }).catch(function (err) {
        back();
        lost(err, control);
      });
    }
    /* What no step could do, and what did change: never a bare "can't". */
    function showLeft(res) {
      var landed = res.outcome === "partial";
      var draw = function () {
        if (!alive()) return;
        var head = askLeftDraw(sayBox, res, {
          said: landed ? res.message : "",
          note: res.note,
          offer: BIGHOOK,
          started: function () { lineClear(); },
          send: openPerson,
          done: landed ? function () {
            var targets = askTargets(res);
            closeSheet({});
            if (targets.length > 0) tourPlay(targets, function () { return Promise.resolve(); }, askExtra(res));
          } : null
        });
        sayBox.hidden = false;
        lineBoth();
        /* With something to build there are two buttons and their lines, and after a part that landed one more line above them: the sheet
           is made tall, so all of it is on the screen. */
        if (landed || (res.bigBuild && BIGHOOK)) { sh.dlg.classList.add("tall"); grabState(); }
        askFocus(head, sayBox);
      };
      ask.answering = false;
      lineLabel(null);
      holding(false);
      lineLock(false);
      sayUp = false;
      sayBox.hidden = true;
      show([]);
      if (!landed) { draw(); return; }
      /* The words did what they could: the box is emptied, so Ask AI cannot make the same changes twice. */
      lineClear();
      /* The answer is in hand, so it is drawn whether or not the page can be read again. */
      draw();
      askRefresh();
    }
    /* A medium ask: said back with its price; nothing more is spent until Build. */
    function showSay(res) {
      var head = sayLines("Here is what I think you want:", res.understood, (res.hustonPart ? "hl-ask-part " : "") + "hl-ask-cost");
      /* A medium ask with a part only Huston Logic can do (build 10, V3): said back in two parts. */
      if (res.hustonPart) sayPart("hl-ask-part", "I can build the rest now. " + String(res.hustonPart).replace(/[.\s]+$/, "") + " needs a one-time setup with Huston Logic.");
      var cost = res.cost || 5;
      var more = cost - 1;
      var credits = res.credits || ask.credits;
      var left = credits ? Math.min(credits.left, credits.dailyLeft) : more;
      buildShort = left < more;
      sayId = null;
      sayReach = res.reach === "site" ? "site" : "page";
      var reachLine = el("p", "reach", "");
      reachLine.setAttribute("aria-live", "polite");
      var reachSwitch = button("", "", function () {
        sayReach = sayReach === "site" ? "page" : "site";
        paintReach();
        reachSwitch.focus();
      });
      function paintReach() {
        reachLine.textContent = sayReach === "site" ? "Reach: the whole site" : "Reach: this page";
        reachSwitch.textContent = sayReach === "site" ? "Switch to this page" : "Switch to the whole site";
      }
      paintReach();
      sayBox.appendChild(reachLine);
      sayBox.appendChild(reachSwitch);
      sayPart("hl-ask-cost", "This uses " + cost + " of your asks. Build it?");
      var buildBtn = button("Build", "primary", function () { doBuild(buildBtn); });
      var row = el("div", "acts");
      row.appendChild(buildBtn);
      row.appendChild(button("Change my ask", "", changeAsk));
      row.appendChild(button("Cancel", "", function () { forget(); closeSheet({}); }));
      if (buildShort) {
        var why = el("p", "help", "Build needs " + more + " more asks, and you have " + left + " left.");
        why.id = "hl-ask-short";
        sayBox.appendChild(why);
        buildBtn.setAttribute("aria-disabled", "true");
        buildBtn.setAttribute("aria-describedby", "hl-ask-short");
      }
      sayBox.appendChild(row);
      sayBox.hidden = false;
      sayUp = true;
      lock(true);
      head.focus();
    }
    function doBuild(buildBtn) {
      if (busy || buildShort) return;
      busy = true;
      buildBtn.setAttribute("aria-disabled", "true");
      show(["Building your changes..."]);
      api("POST", "/owner/edit/ask/build", { reach: sayReach }).then(function (res) {
        busy = false;
        buildBtn.removeAttribute("aria-disabled");
        onBuilt(res, buildBtn);
      }).catch(function (err) {
        busy = false;
        buildBtn.removeAttribute("aria-disabled");
        if (isSignin(err)) { closeSheet({ noFocus: true }); signedOut(); } else if (alive()) { show([NETWORK]); buildBtn.focus(); }
      });
    }
    function onBuilt(res, buildBtn) {
      if (res.credits) { ask.credits = res.credits; askRender(); }
      var open = alive();
      var landed = (res.changed ? res.changed.length : 0) + (res.did ? res.did.length : 0);
      /* A plan that takes words out names them before it lands: the same say-back as an ask's, already paid for. */
      if (res.outcome === "say-back" && res.lines) {
        sayId = res.held || null;
        if (open) { show([]); showHeld(res); } else forget();
        return;
      }
      if (res.outcome === "done") {
        if (landed > 0) ask.last = { count: res.count || landed };
        askRender();
        if (open) closeSheet({});
        askTour(res, function () { announce(res.message); });
        return;
      }
      if (res.outcome === "partial" && res.left) {
        ask.last = { count: res.count || landed || 1 };
        askRender();
        if (open) showLeft(res);
        else away(res);
        return;
      }
      if (res.outcome === "partial") {
        ask.last = { count: res.count || landed || 1 };
        askRender();
        sayBox.hidden = true;
        sayUp = false;
        askRefresh(function () {
          if (!alive()) return;
          show(["Changed: " + plural(landed, "thing") + ", not yet published.", res.message], res.notDone);
          var fin = button("Done", "primary", function () {
            closeSheet({});
            var targets = askTargets(res);
            if (targets.length > 0) tourPlay(targets, function () { return Promise.resolve(); }, askExtra(res));
          });
          clear(sayBox);
          sayBox.appendChild(fin);
          sayBox.hidden = false;
          fin.focus();
        });
        return;
      }
      if (!open) return;
      /* A plan that landed nothing, or a say-back that has run out, ends here: the next Send starts a new ask. */
      if (res.outcome === "refused" || res.outcome === "unusable") {
        show([res.message], res.problems);
        showActs();
        return;
      }
      show([res.message || "That did not work. Try again."]);
      if (res.outcome === "no-credits") { buildShort = true; buildBtn.setAttribute("aria-disabled", "true"); }
      buildBtn.focus();
    }
    /* A big ask, or one for Huston Logic: said back, then sent as a write-up. */
    function showBig(res) {
      sayId = null;
      var head = sayLines("Here is what I think you want:", res.understood, (res.needs ? "hl-ask-part " : "") + "hl-ask-why");
      if (res.needs) sayPart("hl-ask-part", res.needs);
      sayPart("hl-ask-why", res.message || "This needs Huston Logic to build.");
      var sendBig = personButton("primary", function () { openPerson(res.words || box.value.trim()); });
      var row = el("div", "acts");
      /* Something new can be built (layers/big-build.ts): only when the answer carries the month's allowance, so with it off nothing here changes. */
      if (res.bigBuild && BIGHOOK) {
        sendBig.className = "";
        sayBox.appendChild(BIGHOOK(res.bigBuild, sendBig, function () { sayUp = false; lineClear(); }));
      } else row.appendChild(sendBig);
      row.appendChild(button("Change my ask", "", function () { forget(); showActs(); }));
      sayBox.appendChild(row);
      /* The offer draws this line under the button itself. */
      if (!res.bigBuild || !BIGHOOK) sayBox.appendChild(el("p", "help", PERSON_LINE));
      sayBox.hidden = false;
      sayUp = true;
      lock(true);
      head.focus();
    }
    /* current: this answer is for the newest request of this screen. An older one still lands a change that was made (the draft has it), but never touches the screen or the question back of a newer ask. */
    function onAnswer(res, current) {
      if (res.credits) { ask.credits = res.credits; askRender(); }
      var open = current && alive();
      if (res.outcome === "done") {
        var n = res.changed ? res.changed.length : 0;
        if (current) ask.answering = false;
        if (n > 0 || res.layout) ask.last = { count: n > 0 ? n : 1 };
        askRender();
        if (open) closeSheet({});
        askTour(res, function () { announce(res.message); });
        return;
      }
      /* The question back has run out (it is kept 15 minutes): the next Send starts a new ask. */
      if (current && res.outcome === "refused" && ask.answering && !res.held && !(res.problems && res.problems.length)) {
        ask.answering = false;
        lineLabel(null);
      }
      if (!open) {
        /* A say-back or write-up nobody is looking at is let go, so the server does not hold it. */
        if (res.outcome === "say-back" || res.outcome === "big") letGo(res.held);
        /* What landed stays landed, seen or not. */
        if (res.outcome === "partial") { ask.last = { count: res.count || 1 }; askRender(); away(res); }
        return;
      }
      if (res.outcome === "say-back" && res.lines) { show([]); showHeld(res); return; }
      if (res.outcome === "say-back") { show([]); showSay(res); return; }
      if ((res.outcome === "partial" || res.outcome === "nothing") && res.left) {
        if (res.outcome === "partial") { ask.last = { count: res.count || 1 }; askRender(); }
        showLeft(res);
        return;
      }
      if (res.outcome === "big") { show([]); showBig(res); return; }
      /* A photo's description: a box for the words, and no AI call to answer it. */
      if (res.outcome === "question" && res.photoWords) { show([]); showWords(res); return; }
      ask.spent = res.outcome === "no-credits";
      lineSpent(ask.spent);
      var focusOn = box;
      if (res.outcome === "question") {
        ask.answering = true;
        ask.held = res.held || null;
        askedWords = myWords;
        lineLabel("Your answer");
        lineClear();
        if (res.choices && res.choices.length) {
          show([]);
          /* A tapped answer goes as the next ask, as a typed one does. */
          var head = askChoicesDraw(sayBox, res.question || res.message, res.choices, function (answer) {
            putBox(answer);
            /* The chips go as it is sent, so focus waits on the line that says so. */
            status.focus({ preventScroll: true });
            send();
          });
          sayBox.hidden = false;
          box.setAttribute("aria-describedby", "hl-line-chip hl-line-hint hl-line-status hl-ask-status hl-ask-question");
          askFocus(head);
          return;
        }
        show([res.question || res.message]);
      } else if (res.outcome === "refused") {
        show([res.message], res.problems);
      } else {
        show([res.message || "That did not work. Try again."]);
      }
      focusOn.focus({ preventScroll: true });
    }
    /* The words are the line's. The chip says which section they are about (null once cleared) and which field was tapped. */
    function send() {
      var text = box.value.trim();
      if (busy) return;
      if (ask.spent) {
        var c = ask.credits;
        show([c ? "Asks are back " + c.renews + "." : "Asking isn't available right now."]);
        return;
      }
      if (text.length < 2) { show(["Type what you would like to change first."]); box.setAttribute("aria-invalid", "true"); box.focus({ preventScroll: true }); return; }
      clear(sayBox);
      sayBox.hidden = true;
      lineBoth();
      box.setAttribute("aria-describedby", "hl-line-chip hl-line-hint hl-line-status hl-ask-status");
      myWords = ask.answering && askedWords ? askedWords + " " + text : text;
      busy = true;
      var req = {};
      reqNow = req;
      sendOff(true);
      show(["Asking the AI…"]);
      var chip = lineChipNow();
      var body = { page: pagePath, block: chip.block, ask: text, answering: ask.answering };
      if (ask.answering && ask.held) body.held = ask.held;
      if (chip.tapped) body.tapped = chip.tapped;
      return api("POST", "/owner/edit/ask", body).then(function (res) {
        var current = reqNow === req;
        if (current) { busy = false; reqNow = null; sendOff(false); }
        onAnswer(res, current);
      }).catch(function (err) {
        var current = reqNow === req;
        if (current) { busy = false; reqNow = null; sendOff(false); }
        if (isSignin(err)) { closeSheet({ noFocus: true }); signedOut(); } else if (current && alive()) { show([NETWORK]); box.focus({ preventScroll: true }); }
      });
    }
    ask.go = send;
    var title = aim.block === null && aim.text.indexOf("whole page") >= 0 ? "Change this page" : aim.section ? PART : "Something else";
    return {
      id: "ask",
      title: title,
      sub: aim.text,
      nodes: [status, sayBox].concat(EXTRA.nodes()),
      focus: box,
      go: send,
      onLeave: function () {
        if (sayUp) forget();
        held = false;
        sh.dlg.classList.remove("tall");
        reqNow = null;
        if (ask.cur === token) { ask.cur = null; ask.go = null; }
        ask.answering = false;
        ask.spent = false;
        lineSpent(false);
        lineLabel(null);
        lineLock(false);
        lineBusy(false);
        box.setAttribute("aria-describedby", "hl-line-chip hl-line-hint hl-line-status");
      }
    };
  }

  tourChoicesFor = function (extra) {
    if (!extra || extra.choices !== "huston") return [];
    var list = [];
    if (extra.events) list.push({ label: "Add my events myself", run: function () { tourAddEvents(); } });
    list.push({ label: PERSON, run: function () {
      tourSend(extra.part || "", function (words) { return api("POST", "/owner/edit/ask/send", { words: words, page: pagePath }); });
    } });
    list.push({ label: "Drop it", run: function () { tourUndo(); } });
    return list;
  };
  function dropLast() {
    if (ask.dropping) return;
    closeSheet({ noFocus: true });
    say("");
    ask.dropping = true;
    ui.drop.setAttribute("aria-disabled", "true");
    api("POST", "/owner/edit/ask/drop", {}).then(function (res) {
      ask.dropping = false;
      ui.drop.removeAttribute("aria-disabled");
      if (!res.ok) { say(res.message); return; }
      toBar();
      ask.last = null;
      askRender();
      askRefresh(function () { say(res.message, true); });
    }).catch(function (err) {
      ask.dropping = false;
      ui.drop.removeAttribute("aria-disabled");
      failed(err);
    });
  }

`;

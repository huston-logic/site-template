// The ask box's browser code (docs/superpowers/specs/2026-12-10-edit-mode-build-2-design.md, A12; build 5, P6). Spliced into build 1's
// script at ASK_MARKER (contract.ts) only while the ask box is on; with it off the marker is removed and nothing ships.
// It runs inside build 1's function, so it sees `ui`, `st`, `api`, `el`, `button`, `say`, `ingest`, `sh`, `showView` and the rest, and
// plugs in by wrapping ingest, update, buildUi and noEdit (function declarations, which can be reassigned) and by filling ASKHOOK,
// which the sheet reads: whether asking is on, the credits left, the ask screen and the suggestion call.
// Build 11: the one text box is the ask line at the top of the sheet (script.ts); this screen shows what comes back from asking.
// Same rules as script.ts: plain ES2020, no backticks or dollar-brace, every node built with createElement and textContent.

export const ASK_SCRIPT = String.raw`  /* ---------- the ask box ---------- */

  var ASK = BOOT.ask || null;
  var ask = { credits: null, last: null, answering: false, spent: false, cur: null, dropping: false, go: null };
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

  /* The ask screen, as a view in the sheet: what comes back from the ask line's words (status, say-back, question, needs-us). The words and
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
    var busy = false;
    var reqNow = null;
    /* Also here (build 6, D5): the typed words can go to Huston Logic instead, through the sheet's own request route. */
    var sendReq = button("Send this to Huston Logic", "", function () { sendToUs(); });
    var acts = el("div", "acts");
    acts.appendChild(sendReq);
    /* The say-back, the big view and the partial message (build 9): one block under the status line, in place of the acts. */
    var sayBox = el("div", "sayback");
    sayBox.hidden = true;
    /* The note step (build 10, B1) takes the sheet's place while a request is about to go; whoever opened it supplies noteGo. */
    var noteGo = null;
    var sendUs = null;
    var noteStepUi = noteStep(function (note) { return noteGo(note); }, function () {
      [acts, sayBox, sendUs].forEach(function (n) { if (n) n.hidden = true; });
    });
    function noteBack() {
      acts.hidden = false;
      sayBox.hidden = true;
      sayUp = false;
      lock(false);
    }
    var sayUp = false;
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

    function forget() {
      sayUp = false;
      api("POST", "/owner/edit/ask/cancel", {}).catch(function () {});
    }
    function sayLines(head, lines) {
      clear(sayBox);
      var h = el("p", "sayhead", head);
      h.setAttribute("tabindex", "-1");
      sayBox.appendChild(h);
      var ul = el("ul", "");
      var warning = null;
      /* A bulk price ask's last line (the Worker's, for 10 or more prices) stands out as a warning; the rest are plain lines. */
      (lines || []).forEach(function (line) {
        if (String(line).indexOf("That's a lot of prices.") === 0) warning = line;
        else ul.appendChild(el("li", "", line));
      });
      sayBox.appendChild(ul);
      if (warning) {
        var warn = el("div", "warnbox");
        warn.appendChild(icon("warn"));
        warn.appendChild(el("p", "", warning));
        sayBox.appendChild(warn);
        /* A live region inserted already holding text is skipped, so the warning is spoken once through the editor's own announcer. */
        setTimeout(function () { announce(warning); }, 0);
      }
      return h;
    }
    function showActs() {
      lock(false);
      sayUp = false;
      sayBox.hidden = true;
      acts.hidden = false;
      box.focus({ preventScroll: true });
    }
    /* A medium ask: said back with its price; nothing more is spent until Build. */
    function showSay(res) {
      var head = sayLines("Here is what I think you want:", res.understood);
      /* A medium ask with a part only Huston Logic can do (build 10, V3): said back in two parts. */
      if (res.hustonPart) sayBox.appendChild(el("p", "", "I can build the rest now. " + String(res.hustonPart).replace(/[.\s]+$/, "") + " needs a one-time setup with Huston Logic."));
      var cost = res.cost || 5;
      var more = cost - 1;
      var credits = res.credits || ask.credits;
      var left = credits ? Math.min(credits.left, credits.dailyLeft) : more;
      buildShort = left < more;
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
      sayBox.appendChild(el("p", "", "This uses " + cost + " of your credits. Build it?"));
      var buildBtn = button("Build", "primary", function () { doBuild(buildBtn); });
      var row = el("div", "acts");
      row.appendChild(buildBtn);
      row.appendChild(button("Change my ask", "", function () { forget(); showActs(); }));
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
      acts.hidden = true;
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
      if (res.outcome === "done") {
        if (landed > 0) ask.last = { count: res.count || landed };
        askRender();
        if (open) closeSheet({});
        askTour(res, function () { announce(res.message); });
        return;
      }
      if (res.outcome === "partial") {
        ask.last = { count: res.count || landed || 1 };
        askRender();
        sayBox.hidden = true;
        sayUp = false;
        askRefresh(function () {
          if (!alive()) return;
          show(["Done: " + plural(landed, "change") + ", not yet published.", res.message], res.notDone);
          acts.hidden = true;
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
      var head = sayLines("Here is what I think you want:", res.understood);
      if (res.needs) sayBox.appendChild(el("p", "", res.needs));
      sayBox.appendChild(el("p", "", res.message || "This needs Huston Logic to build."));
      var sendBig = button("Send this to Huston Logic", "primary", function () {
        noteGo = function (note) {
          return api("POST", "/owner/edit/ask/send", note ? { note: note } : {}).then(function (r) {
            if (r.ok) { noteBack(); lineClear(); box.focus({ preventScroll: true }); }
            show([r.message || (r.ok ? "Sent." : "That could not be sent. Try again.")]);
            return !!r.ok;
          }).catch(function (err) {
            if (isSignin(err)) { closeSheet({ noFocus: true }); signedOut(); } else show([NETWORK]);
            return false;
          });
        };
        noteStepUi.open();
      });
      var row = el("div", "acts");
      /* Big builds (B9): only when the answer carries the month's allowance, so with it off nothing here changes. */
      var bb = res.bigBuild;
      if (bb && ASK && ASK.big) {
        var left = bb.left;
        var uses = el("p", "", left < 1
          ? "You have used all " + bb.perMonth + " big builds this month." + (bb.renews ? " They renew on " + bb.renews + "." : " They renew next month.")
          : "This uses 1 of your " + bb.perMonth + " big builds this month. You have " + left + " left.");
        uses.id = "hl-big-uses";
        sayBox.appendChild(uses);
        var previewBtn = button("Build a preview", "primary", function () { startBig(previewBtn); });
        if (left < 1) { previewBtn.setAttribute("aria-disabled", "true"); previewBtn.setAttribute("aria-describedby", "hl-big-uses"); }
        row.appendChild(previewBtn);
        sendBig.className = "";
      }
      row.appendChild(sendBig);
      row.appendChild(button("Change my ask", "", function () { forget(); showActs(); }));
      sayBox.appendChild(row);
      sayBox.hidden = false;
      acts.hidden = true;
      sayUp = true;
      lock(true);
      head.focus();
    }
    /* A big build: queued, building, checks running, then a preview to open, accept or drop. Polled while the sheet is open. */
    var bigTimer = 0;
    var bigLast = "";
    /* The status line is the one live region for a big build, and it speaks only when its words change. */
    function bigSay(line) { if (line !== bigLast) { bigLast = line; show([line]); } }
    function bigStop() { if (bigTimer) { clearTimeout(bigTimer); bigTimer = 0; } }
    function startBig(btn) {
      if (busy || btn.getAttribute("aria-disabled") === "true") return;
      busy = true;
      btn.setAttribute("aria-disabled", "true");
      bigLast = "";
      bigSay("Queued");
      api("POST", "/owner/edit/ask/big/start", {}).then(function (r) {
        busy = false;
        if (!r.ok) { btn.removeAttribute("aria-disabled"); bigSay(r.message || "That could not be started. Try again."); return; }
        sayUp = false;
        bigProgress(r);
      }).catch(function (err) {
        busy = false;
        btn.removeAttribute("aria-disabled");
        if (isSignin(err)) { closeSheet({ noFocus: true }); signedOut(); } else if (alive()) bigSay(NETWORK);
      });
    }
    function bigNext() {
      bigStop();
      bigTimer = setTimeout(function () {
        bigTimer = 0;
        if (!alive()) return;
        fetch("/owner/edit/ask/big/status", { method: "GET", credentials: "same-origin", headers: { accept: "application/json" } }).then(function (response) {
          if (response.status === 404) { bigDone(["Big builds are switched off, so there is nothing to check on."]); return null; }
          if ((response.headers.get("content-type") || "").indexOf("application/json") < 0) throw new Error("signin");
          return response.json();
        }).then(function (r) {
          if (!r || !alive()) return;
          if (r.ok) bigProgress(r); else { bigSay(r.message || NETWORK); bigNext(); }
        }).catch(function (err) {
          if (isSignin(err)) { closeSheet({ noFocus: true }); signedOut(); } else if (alive()) { bigSay(NETWORK); bigNext(); }
        });
      }, 1500);
    }
    function bigDone(lines, first) {
      clear(sayBox);
      var fin = button("Done", "primary", function () { bigStop(); showActs(); lineClear(); });
      sayBox.appendChild(fin);
      sayBox.hidden = false;
      acts.hidden = true;
      bigLast = "";
      bigSay(lines[0]);
      (first || fin).focus();
    }
    function bigProgress(r) {
      if (r.state === "ready" && r.previewUrl && /^https:\/\//.test(r.previewUrl)) { bigReady(r); return; }
      if (r.state === "failed" || r.state === "none") { bigDone([r.message || "Couldn't finish: nothing was changed"]); return; }
      bigSay(r.message || "Building");
      bigNext();
    }
    function bigReady(r) {
      bigStop();
      clear(sayBox);
      var head = el("p", "sayhead", r.message || "Ready: open the preview");
      head.setAttribute("tabindex", "-1");
      sayBox.appendChild(head);
      var link = el("a", "", "Open the preview (opens in a new tab)");
      link.href = r.previewUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      var p = el("p", "");
      p.appendChild(link);
      sayBox.appendChild(p);
      var acting = false;
      function act(which, btn) {
        if (acting) return;
        acting = true;
        btn.setAttribute("aria-disabled", "true");
        api("POST", "/owner/edit/ask/big/" + which, {}).then(function (res) {
          acting = false;
          if (!res.ok) { btn.removeAttribute("aria-disabled"); bigLast = ""; bigSay(res.message || "That did not work. Try again."); btn.focus(); return; }
          bigDone([res.message]);
        }).catch(function (err) {
          acting = false;
          btn.removeAttribute("aria-disabled");
          if (isSignin(err)) { closeSheet({ noFocus: true }); signedOut(); } else if (alive()) { bigLast = ""; bigSay(NETWORK); btn.focus(); }
        });
      }
      var accept = button("Accept", "primary", function () { act("accept", accept); });
      var dropIt = button("Drop", "", function () { act("drop", dropIt); });
      var row = el("div", "acts");
      row.appendChild(accept);
      row.appendChild(dropIt);
      sayBox.appendChild(row);
      sayBox.hidden = false;
      acts.hidden = true;
      bigLast = "";
      show([]);
      head.focus();
    }
    function removeSendUs() {
      if (sendUs) sendUs.remove();
      sendUs = null;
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
        askTour(res, function () { announce(n > 0 ? "Done: " + plural(n, "change") + ", not yet published." : res.message); });
        return;
      }
      /* The question back has run out (it is kept 15 minutes): the next Send starts a new ask. */
      if (current && res.outcome === "refused" && ask.answering && !(res.problems && res.problems.length)) {
        ask.answering = false;
        lineLabel(null);
      }
      if (!open) {
        /* A say-back or write-up nobody is looking at is let go, so the server does not hold it. */
        if (res.outcome === "say-back" || res.outcome === "big") forget();
        return;
      }
      if (res.outcome === "say-back") { show([]); showSay(res); return; }
      if (res.outcome === "big") { show([]); showBig(res); return; }
      ask.spent = res.outcome === "no-credits";
      lineSpent(ask.spent);
      var focusOn = box;
      if (res.outcome === "question") {
        ask.answering = true;
        lineLabel("Your answer");
        lineClear();
        show([res.question || res.message]);
      } else if (res.outcome === "needs-us") {
        show(["That needs something Edit mode can't do yet.", res.reason || res.message]);
        sendUs = button("Send to Huston Logic", "sendus", function () {
          noteGo = function (note) {
            return api("POST", "/owner/edit/ask/send", note ? { note: note } : {}).then(function (r) {
              if (r.ok) { removeSendUs(); noteBack(); box.focus({ preventScroll: true }); }
              show([r.message || (r.ok ? "Sent." : "That could not be sent. Try again.")]);
              return !!r.ok;
            }).catch(function (err) {
              if (isSignin(err)) { closeSheet({ noFocus: true }); signedOut(); } else show([NETWORK]);
              return false;
            });
          };
          noteStepUi.open();
        });
        sendUs.setAttribute("aria-describedby", "hl-ask-status");
        /* Right under the reason it acts on, before Send. */
        status.parentNode.insertBefore(sendUs, status.nextSibling);
        focusOn = sendUs;
      } else if (res.outcome === "refused") {
        show([res.message], res.problems);
      } else {
        show([res.message || "That did not work. Try again."]);
      }
      focusOn.focus({ preventScroll: true });
    }
    function sendToUs() {
      var text = box.value.trim();
      if (busy) return;
      if (text.length < 1) { show(["Type what you need first."]); box.setAttribute("aria-invalid", "true"); box.focus({ preventScroll: true }); return; }
      noteGo = function (note) {
        busy = true;
        show(["Sending"]);
        return sendRequest(text.slice(0, 1000), sh.ctx ? whatOf(sh.ctx) : "", note).then(function (res) {
          busy = false;
          var ok = !!(res && res.ok);
          if (ok) { noteBack(); lineClear(); box.focus({ preventScroll: true }); }
          show([(res && (res.message || words(res.problems))) || "That could not be sent. Try again."]);
          return ok;
        }).catch(function (err) {
          busy = false;
          if (isSignin(err)) { closeSheet({ noFocus: true }); signedOut(); } else if (alive()) show([NETWORK]);
          return false;
        });
      };
      noteStepUi.open();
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
      removeSendUs();
      busy = true;
      var req = {};
      reqNow = req;
      sendOff(true);
      show(["Working on it"]);
      var chip = lineChipNow();
      var body = { page: pagePath, block: chip.block, ask: text, answering: ask.answering };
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
      nodes: [status, sayBox, noteStepUi.node, acts].concat(EXTRA.nodes()),
      focus: box,
      go: send,
      onLeave: function () {
        bigStop();
        if (sayUp) forget();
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

  /* Where an ask's changes are, in order, for the show-what-changed tour (build 10, A1): a plan names them; a small ask's words are on this page. */
  function askTargets(res) {
    var out = [];
    if (res.tour && res.tour.length) {
      res.tour.forEach(function (t) { out.push({ page: t.page, pointer: t.pointer, section: t.section, label: t.label }); });
    } else {
      (res.changed || []).forEach(function (c) { out.push({ page: c.page || pagePath, pointer: c.pointer, label: c.label }); });
      if (res.layout && res.layout.action === "add" && res.layout.id) out.push({ page: pagePath, section: res.layout.id, label: "A new section" });
    }
    /* A new page and its first section are one stop. */
    return out.filter(function (t, i) { return !(!t.pointer && !t.section && out[i + 1] && out[i + 1].page === t.page && out[i + 1].section); });
  }
  /* What an ask brought besides its changes: the part for Huston Logic, kept with the tour as data. */
  function askExtra(res) {
    return res.hustonPart ? { choices: "huston", events: !!res.addedEvents } : null;
  }
  tourChoicesFor = function (extra) {
    if (!extra || extra.choices !== "huston") return [];
    var list = [];
    if (extra.events) list.push({ label: "Add my events myself", run: function () { tourAddEvents(); } });
    list.push({ label: extra.events ? "Ask Huston Logic to connect my calendar" : "Ask Huston Logic to do the rest", run: function (tell) {
      tourSend(function (note) { return api("POST", "/owner/edit/ask/send", note ? { note: note } : {}); }, tell);
    } });
    list.push({ label: "Drop it", run: function () { tourUndo(); } });
    return list;
  };
  /* The ask's changes shown one by one: scroll to the first and outline it, change, then the note. */
  function askTour(res, then) {
    var targets = askTargets(res);
    if (targets.length === 0) { askRefresh(then); return; }
    tourPlay(targets, function () { return new Promise(function (resolve) { askRefresh(resolve); }); }, askExtra(res)).then(function () { if (then) then(); });
  }

  /* After the AI changed the draft, or the last ask was dropped: read the draft again and paint the page. */
  /* The editor's own refresh: the words, and the sections an ask added, moved or removed. */
  function askRefresh(then) {
    if (showBefore) toggleBefore();
    loadPieces().then(refresh).then(function () { if (then) then(); }).catch(function (err) { failed(err); });
  }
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
      ui.heading.focus();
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

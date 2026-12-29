// Build it for me, in the owner's editor (docs/EDITING.md, "Build it for me"): the offer beside a "can't", the build's own part at the
// top of the Ask screen (where it is, the preview, Accept and Drop) and one quiet line in the bar. The route puts this after the ask box's
// code only while big builds are on (`AskService.big`), so with them off none of it is served. The demo has no build and no twin of this.
// Runs inside the editor's own function, as the other layers do. Plain ES2020, no backticks or dollar-brace, nodes only through
// createElement and textContent.
export const BIG_BUILD_SCRIPT = `
  /* ---------- Build it for me (build 13) ---------- */

  var BIG_WAIT = 30000;
  var BIG_NAME = "Build it for me";
  var BIG_BAR = { queued: "waiting to start", building: "building", checks: "checks running", ready: "ready to look at", failed: "couldn't finish", live: "on your site", accepted: "accepted" };
  /* now: the build as last heard; panel: its part of the open Ask screen; said: the words its status line holds. */
  var big = { now: null, panel: null, status: null, body: null, timer: 0, busy: false, said: "", none: false };

  /* What one costs, from the setting and the month's count. */
  function bigUses(a) {
    if (a.fewer) return a.left === 1 ? "This is the last build you can start this month, because some couldn't finish. It takes about 40 minutes." : "You can start " + a.left + " more builds this month, because some couldn't finish. Each takes about 40 minutes.";
    var many = a.left === a.perMonth ? "1 of your " + a.perMonth + " this month" : a.left === 1 ? "the last of your " + a.perMonth + " this month" : "1 of the " + a.left + " you have left this month";
    return "This uses " + (a.perMonth === 1 ? "your 1 build this month" : many) + " and takes about 40 minutes.";
  }
  function bigSpent(a) {
    if (a.stopped) return a.stopped;
    return a.perMonth === 1 ? "You have used this month's build. It renews on " + a.renews + "." : "You have used all " + a.perMonth + " of this month's builds. They renew on " + a.renews + ".";
  }
  function bigGoing() { return !!big.now && ["queued", "building", "checks", "ready"].indexOf(big.now.state) >= 0; }

  /*
   * The offer, for any "can't" that needs something new built: Build it for me and what it uses, then the way to a person and its line.
   * allowance: the answer's bigBuild; person: the button that sends it to a person; started: called once a build has begun.
   */
  BIGHOOK = function (allowance, person, started) {
    var box = el("div", "bigoffer");
    var going = bigGoing();
    var line1 = el("p", "help", going ? "You already have a build. Accept or drop it first." : allowance.left < 1 ? bigSpent(allowance) : bigUses(allowance));
    line1.id = "hl-big-uses";
    var err = el("p", "err");
    err.setAttribute("role", "alert");
    var go = button(BIG_NAME, "primary", function () {
      if (big.busy || go.getAttribute("aria-disabled") === "true") return;
      big.busy = true;
      go.setAttribute("aria-disabled", "true");
      err.textContent = "";
      var again = function (words1) {
        big.busy = false;
        go.removeAttribute("aria-disabled");
        err.textContent = words1;
        go.focus();
      };
      /* The site can build nothing right now: the offer goes, its reason stays, and the way to a person is what is left. */
      var gone = function (words1) {
        big.busy = false;
        go.remove();
        line1.remove();
        err.textContent = words1;
        if (person) { person.className = "primary"; person.focus(); }
      };
      api("POST", "/owner/edit/ask/big/start", {}).then(function (r) {
        if (r.gone) { gone(r.message); return; }
        if (!r.ok) { again(whyNot(r, "The build wasn't started")); return; }
        big.busy = false;
        bigHear(r);
        if (started) started();
        if (sh.open) bigShow();
      }).catch(function (e) {
        if (isSignin(e)) { big.busy = false; closeSheet({ noFocus: true }); signedOut(); } else again(lostWords(e));
      });
    });
    go.setAttribute("data-act", "big-build");
    go.setAttribute("aria-describedby", line1.id);
    if (going || allowance.left < 1) go.setAttribute("aria-disabled", "true");
    [go, line1, err].forEach(function (n) { box.appendChild(n); });
    if (person) {
      var line2 = el("p", "help", PERSON_LINE);
      line2.id = "hl-big-person";
      person.setAttribute("aria-describedby", line2.id);
      box.appendChild(person);
      box.appendChild(line2);
    }
    return box;
  };

  /* A full list: asked when its screen opens, because only the Worker knows whether a build could start. It costs no ask. Where none can, nothing is said and the other ways stand. Its room is kept while that is asked, so the sheet never grows under a finger. */
  function bigRoom(allowance) {
    var room = el("div", "");
    room.appendChild(el("p", "help", "A version of this part that holds more, with what is in it now."));
    room.appendChild(BIGHOOK(allowance, null, null));
    return room;
  }
  bigPlace = function (place, list) {
    /* Once told no, the next full list keeps no empty room. */
    if (!askOn() || big.none) return;
    var room = bigRoom({ left: 2, perMonth: 2, renews: "" });
    room.className = "waits";
    room.setAttribute("aria-hidden", "true");
    room.inert = true;
    place.appendChild(room);
    growSheet();
    api("POST", "/owner/edit/ask/offer", { page: pagePath, block: list.block, list: list.pointer, limit: mostOf(list) }).then(function (r) {
      if (r.ok && !r.bigBuild) big.none = true;
      if (!r.ok || !r.bigBuild || !place.isConnected) return;
      place.replaceChild(bigRoom(r.bigBuild), room);
    }).catch(function (e) { if (isSignin(e)) { closeSheet({ noFocus: true }); signedOut(); } });
  };

  /* An answer about the build: kept, painted in the bar and in the open panel. */
  function bigHear(r) {
    big.now = r.state && r.state !== "none" ? { state: r.state, message: r.message || "", previewUrl: r.previewUrl || "", head: r.head || "" } : null;
    bigBar();
  }
  function bigBar() {
    if (!ui.build) return;
    var on = !!big.now && !!BIG_BAR[big.now.state] && !dead;
    var text = on ? "Your build: " + BIG_BAR[big.now.state] : "";
    if (ui.build.textContent !== text) ui.build.textContent = text;
    if (ui.build.hidden === !on) return;
    ui.build.hidden = !on;
    fitBody();
  }
  /* The Ask screen, with the build at its top and the keyboard on it. */
  function bigShow() {
    askScreen(sh.ctx || lineCtx());
    bigUp();
  }
  function bigUp() {
    if (!big.panel) return;
    sh.body.scrollTop = 0;
    big.panel.querySelector(".part").focus({ preventScroll: true });
  }
  function bigOpen() {
    var open = function () {
      var ctx = lineCtx();
      ctx.node = ui.build;
      openSheet(ctx, "ask");
      bigUp();
    };
    lineLeave(open);
  }

  function bigAlive(panel) { return big.panel === panel && panel.isConnected && sh.open; }
  function bigStop() { window.clearTimeout(big.timer); big.timer = 0; }
  /* The status line is the one live region here, and it speaks only when its words change. */
  function bigSay(text) {
    if (text === big.said) return;
    big.said = text;
    big.status.textContent = text;
  }
  function bigPanel() {
    bigStop();
    var panel = el("div", "bigpanel");
    panel.setAttribute("role", "group");
    panel.setAttribute("aria-labelledby", "hl-big-h");
    var head = el("h3", "part", "Your build");
    head.id = "hl-big-h";
    head.setAttribute("tabindex", "-1");
    big.status = el("p", "");
    big.status.setAttribute("role", "status");
    big.body = el("div", "");
    [head, big.status, big.body].forEach(function (n) { panel.appendChild(n); });
    big.panel = panel;
    big.said = "";
    bigDraw(panel, big.now);
    return panel;
  }
  /* The buttons and the link for where the build is. */
  function bigDraw(panel, b) {
    clear(big.body);
    panel.setAttribute("data-state", b.state);
    /* The commit Accept below is for. */
    panel.setAttribute("data-head", b.head || "");
    bigSay(b.message);
    var acts = el("div", "acts");
    if (b.state === "ready" && /^https:\\/\\//.test(b.previewUrl)) {
      var link = el("a", "", "Open the preview (opens in a new tab)");
      link.href = b.previewUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      var p = el("p", "");
      p.appendChild(link);
      big.body.appendChild(p);
      var yes = button("Accept", "primary", function () { bigAct(panel, "accept", yes, b.head); });
      acts.appendChild(yes);
    }
    if (bigGoing()) {
      if (b.state !== "ready") big.body.appendChild(el("p", "help", "It takes about 40 minutes. You can close this and carry on; the bar shows where it is."));
      var drop = button("Drop", "", function () { bigAskDrop(panel, b); });
      drop.setAttribute("data-act", "big-drop");
      acts.appendChild(drop);
    } else {
      acts.appendChild(button("Done", "primary", function () {
        /* Puts the line away for good; were that not to reach the site, it would only show once more. */
        api("POST", "/owner/edit/ask/big/drop", {}).catch(function () {});
        bigHear({});
        bigStop();
        panel.remove();
        big.panel = null;
        line.box.focus({ preventScroll: true });
      }));
    }
    big.body.appendChild(acts);
  }
  /* A build cannot be brought back, so Drop asks once, in place. */
  function bigAskDrop(panel, b) {
    clear(big.body);
    var words1 = el("p", "", "Drop this build? It still counts as one of this month's.");
    words1.id = "hl-big-drop";
    big.body.appendChild(words1);
    var acts = el("div", "acts");
    var yes = button("Drop it", "", function () { bigAct(panel, "drop", yes); });
    yes.setAttribute("aria-describedby", words1.id);
    var keep = button("Keep it", "", function () {
      bigDraw(panel, big.now || b);
      big.body.querySelector("button").focus({ preventScroll: true });
    });
    acts.appendChild(yes);
    acts.appendChild(keep);
    big.body.appendChild(acts);
    keep.focus({ preventScroll: true });
  }
  /* head: the commit of the preview this screen drew. Accept is for that one only. */
  function bigAct(panel, which, btn, head) {
    if (big.busy) return;
    big.busy = true;
    btn.setAttribute("aria-disabled", "true");
    var back = function (words1) {
      big.busy = false;
      if (!bigAlive(panel)) return;
      btn.removeAttribute("aria-disabled");
      big.said = "";
      bigSay(words1);
      btn.focus({ preventScroll: true });
    };
    api("POST", "/owner/edit/ask/big/" + which, head ? { head: head } : {}).then(function (r) {
      /* Not what the owner looked at: it is being checked again. */
      if (!r.ok && !r.state) { back(whyNot(r, "That wasn't done")); return; }
      big.busy = false;
      bigHear(r.ok ? {} : r);
      if (!bigAlive(panel)) return;
      bigDraw(panel, r.ok ? { state: "ended", message: r.message } : big.now);
      panel.querySelector(".part").focus({ preventScroll: true });
      if (r.ok) bigStop();
      else bigLater(panel);
    }).catch(function (e) {
      if (isSignin(e)) { big.busy = false; closeSheet({ noFocus: true }); signedOut(); } else back(lostWords(e));
    });
  }

  /* Looks now, then every 30 seconds, and only while this screen is open. */
  function bigLater(panel) {
    bigStop();
    big.timer = window.setTimeout(function () { if (bigAlive(panel)) bigLook(panel); }, BIG_WAIT);
  }
  function bigLook(panel) {
    api("GET", "/owner/edit/ask/big/status").then(function (r) {
      if (!bigAlive(panel)) { if (r.ok) bigHear(r); return; }
      /* The owner is in the middle of an answer: nothing moves under the finger. */
      if (big.busy || panel.querySelector("#hl-big-drop")) { bigLater(panel); return; }
      if (!r.ok) { bigSay(r.message || NETWORK); bigLater(panel); return; }
      var was = panel.getAttribute("data-state");
      bigHear(r);
      if (!big.now) { panel.remove(); big.panel = null; return; }
      if (was !== big.now.state || panel.getAttribute("data-head") !== (big.now.head || "")) {
        var on = ui.root.activeElement;
        var held = big.body.contains(on);
        var onDrop = held && on.getAttribute("data-act") === "big-drop";
        bigDraw(panel, big.now);
        /* Drop means the same as before, so the keyboard stays on it. Anything else, Accept above all, goes to the heading: a new preview is looked at first. */
        if (held) ((onDrop && big.body.querySelector("[data-act=big-drop]")) || panel.querySelector(".part")).focus({ preventScroll: true });
      } else bigSay(big.now.message);
      if (bigGoing()) bigLater(panel);
    }).catch(function (e) {
      if (isSignin(e)) { closeSheet({ noFocus: true }); signedOut(); } else if (bigAlive(panel)) { bigSay(lostWords(e)); bigLater(panel); }
    });
  }

  var bigBaseAsk = askScreen;
  askScreen = function (ctx) {
    bigBaseAsk(ctx);
    if (!big.now) return;
    var panel = bigPanel();
    sh.body.insertBefore(panel, sh.body.firstChild);
    if (bigGoing()) bigLook(panel);
  };
  var bigBaseIngest = ingest;
  ingest = function (res) {
    bigBaseIngest(res);
    if (res.ask && res.ask.build !== undefined && !big.busy) bigHear(res.ask.build || {});
  };
  var bigBaseUpdate = update;
  update = function () {
    bigBaseUpdate();
    bigBar();
  };
  var bigBaseBuildUi = buildUi;
  buildUi = function () {
    bigBaseBuildUi();
    ui.build = button("", "linkbtn", bigOpen);
    ui.build.setAttribute("data-act", "big-open");
    ui.build.setAttribute("aria-haspopup", "dialog");
    ui.build.hidden = true;
    ui.row.insertBefore(ui.build, ui.row.firstChild);
  };
  var bigBaseCss = css;
  css = function () {
    return bigBaseCss() + "\\n" + [
      ".bar .linkbtn[data-act=big-open]{flex:1 1 100%;text-align:left}",
      ".bigoffer button{display:block;width:100%;margin:12px 0 4px}",
      ".bigoffer p{margin:0}",
      ".bigpanel{margin:0 0 16px;padding:12px;border:1px solid " + C.edge + ";border-radius:12px}",
      ".bigpanel .part{margin:0 0 4px}",
      ".bigpanel p{margin:0 0 8px}",
      ".bigpanel a{display:inline-flex;align-items:center;min-height:44px}"
    ].join("\\n");
  };
`;

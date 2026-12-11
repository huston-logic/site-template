// The ask box's browser code (docs/superpowers/specs/2026-12-10-edit-mode-build-2-design.md, A12). Spliced into build 1's
// script at ASK_MARKER (contract.ts) only while the ask box is on; with it off the marker is removed and nothing ships.
// It runs inside build 1's function, so it sees `ui`, `st`, `api`, `el`, `button`, `say`, `ingest`, `dialog` and the rest, and
// plugs in by wrapping ingest, update, css, buildUi and noEdit (function declarations, which can be reassigned).
// Same rules as script.ts: plain ES2020, no backticks or dollar-brace, every node built with createElement and textContent.

export const ASK_SCRIPT = String.raw`  /* ---------- the ask box ---------- */

  var ASK = BOOT.ask || null;
  var ask = { aim: null, credits: null, last: null, answering: false, ctl: null, spent: false, dropping: false };
  var askBaseCss = css;
  css = function () {
    return askBaseCss() + "\n" + [
      ".slot{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px}",
      "select{width:100%;min-height:44px;font:inherit;padding:8px;border:1px solid " + C.ink2 + ";border-radius:8px;background:" + C.white + ";color:" + C.ink + "}",
      "select:focus-visible{outline:3px solid " + C.rust + ";outline-offset:2px}",
      "label.fld{display:block;font-weight:600;margin:12px 0 4px}",
      ".askstatus{margin:12px 0 0}",
      ".askstatus p{margin:0 0 6px}",
      ".askstatus ul{margin:0 0 6px;padding-left:1.25rem}",
      "button[aria-disabled=true]{opacity:.6;cursor:not-allowed}",
      ".sendus{margin:4px 0 8px}"
    ].join("\n");
  };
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
    askBaseUpdate();
    if (ASK) askRender();
  };
  var askBaseNoEdit = noEdit;
  noEdit = function () {
    askBaseNoEdit();
    if (ASK) ui.slot.hidden = true;
  };

  function askBuildUi() {
    ui.ask = button("Ask", "", openAsk);
    ui.ask.setAttribute("aria-haspopup", "dialog");
    ui.askLeft = el("span", "note");
    ui.drop = button("Drop last ask", "", dropLast);
    ui.drop.hidden = true;
    ui.slot.appendChild(ui.ask);
    ui.slot.appendChild(ui.askLeft);
    ui.slot.appendChild(ui.drop);
    document.addEventListener("click", askAim, true);
  }
  /* A tap anywhere in a section, a text in it included, aims the next ask at that section. */
  function askAim(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var wrap = t.closest("[data-hl-b]");
    var n = wrap ? parseInt(wrap.getAttribute("data-hl-b"), 10) : NaN;
    if (!isNaN(n)) ask.aim = n;
  }
  function askLeftText() {
    var c = ask.credits;
    if (!c) return "";
    if (c.left > 0 && c.dailyLeft === 0) return "No asks left today";
    return plural(c.left, "ask") + " left this month";
  }
  function askRender() {
    if (!ui.ask) return;
    ui.askLeft.textContent = askLeftText();
    ui.drop.hidden = !ask.last;
    fitBody();
  }
  function plainType(type) {
    var s = String(type).replace(/[-_]+/g, " ").trim();
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  function blockLabel(b) {
    var text = "";
    for (var i = 0; i < b.fields.length && !text; i++) {
      var f = b.fields[i];
      if (f.kind === "text" && typeof f.value === "string") text = f.value.split("**").join("").replace(/\s+/g, " ").trim();
    }
    if (text.length > 30) text = text.slice(0, 30).trimEnd() + "\u2026";
    return (b.index + 1) + ". " + plainType(b.type) + (text ? ": " + text : "");
  }

  function openAsk() {
    /* close() hands focus back at once but fires its close event later, so a quick Enter can come before that event. */
    if (ask.ctl && ask.ctl.dlg.open) return;
    ask.answering = false;
    ask.spent = false;
    Array.prototype.forEach.call(document.querySelectorAll("[data-hl-aim]"), function (node) { node.removeAttribute("data-hl-aim"); });
    if (!st || !st.page) { say("The page is still loading. Try again in a moment."); return; }
    if (session) {
      finishEdit(true);
      if (session) { say("Finish the text you are editing first, then ask."); return; }
    }
    say("");
    var max = ASK && ASK.maxAskChars ? ASK.maxAskChars : 500;
    var which = el("select", "");
    which.id = "hl-ask-which";
    var whichLabel = el("label", "fld", "Which part");
    whichLabel.setAttribute("for", which.id);
    var whole = el("option", "", "Whole page");
    whole.value = "";
    which.appendChild(whole);
    st.page.blocks.forEach(function (b) {
      /* A section added in this draft has no place in the page file yet, so the ask box cannot aim at it. */
      if (!b.fields.length || typeof b.index !== "number") return;
      var o = el("option", "", blockLabel(b));
      o.value = String(b.index);
      which.appendChild(o);
    });
    if (ask.aim !== null) which.value = String(ask.aim);
    if (which.selectedIndex < 0) which.selectedIndex = 0;

    var box = el("textarea", "");
    box.id = "hl-ask-text";
    box.setAttribute("maxlength", String(max));
    box.setAttribute("rows", "4");
    /* The result area describes the box, so a question back or a problem is read with the field it is about. */
    box.setAttribute("aria-describedby", "hl-ask-status hl-ask-hint");
    var boxLabel = el("label", "fld", "What would you like to change?");
    boxLabel.setAttribute("for", box.id);
    var hint = el("p", "help", "You can type or use your phone's microphone key.");
    hint.id = "hl-ask-hint";
    var count = el("p", "help");
    var live = el("div", "sr");
    live.setAttribute("aria-live", "polite");
    var status = el("div", "askstatus");
    status.id = "hl-ask-status";
    status.setAttribute("role", "status");
    var level = 0;
    var aimed = null;
    var sendUs = null;
    var sendBtn = null;
    var busy = false;
    /* A busy or spent Send keeps focus and says why (aria-disabled), instead of dropping focus as a disabled button does. */
    function sendOff(off) {
      if (off) { sendBtn.setAttribute("aria-disabled", "true"); sendBtn.setAttribute("aria-describedby", "hl-ask-status"); }
      else { sendBtn.removeAttribute("aria-disabled"); sendBtn.removeAttribute("aria-describedby"); }
    }

    var style = el("style", "");
    style.id = "hl-ask-style";
    style.textContent = "[data-hl-aim]{outline:4px solid " + C.green + ";outline-offset:-4px}";
    document.head.appendChild(style);
    function aimAt() {
      if (aimed) aimed.removeAttribute("data-hl-aim");
      aimed = null;
      if (which.value === "") return;
      var wrap = pageEl.querySelector('[data-hl-b="' + which.value + '"]');
      if (wrap) { wrap.setAttribute("data-hl-aim", ""); aimed = wrap; }
    }
    which.addEventListener("change", aimAt);
    aimAt();

    function show(lines, problems) {
      clear(status);
      lines.forEach(function (line) { if (line) status.appendChild(el("p", "", line)); });
      if (problems && problems.length) {
        var ul = el("ul", "");
        problems.forEach(function (p) { ul.appendChild(el("li", "", p)); });
        status.appendChild(ul);
      }
    }
    function updateCount() {
      var n = box.value.length;
      count.textContent = n >= max * 0.8 ? n + " of " + max : "";
      var now = n >= max ? 2 : n >= max * 0.8 ? 1 : 0;
      if (now > level) {
        live.textContent = "";
        live.textContent = now === 2 ? "That's the most you can ask at once." : n + " of " + max + " characters.";
      }
      level = now;
    }
    box.addEventListener("input", function () { box.removeAttribute("aria-invalid"); updateCount(); });

    function removeSendUs() {
      if (sendUs) sendUs.remove();
      sendUs = null;
    }
    function onAnswer(res, ctl) {
      if (res.credits) { ask.credits = res.credits; askRender(); }
      var open = ctl.dlg.open;
      if (res.outcome === "done") {
        var n = res.changed ? res.changed.length : 0;
        ask.answering = false;
        if (n > 0) ask.last = { count: n };
        askRender();
        if (open) ctl.close();
        askRefresh(function () { announce(n > 0 ? "Done: " + plural(n, "change") + ", not yet published." : res.message); });
        return;
      }
      /* The question back has run out (it is kept 15 minutes): the next Send starts a new ask. */
      if (res.outcome === "refused" && ask.answering && !(res.problems && res.problems.length)) {
        ask.answering = false;
        boxLabel.textContent = "What would you like to change?";
      }
      if (!open) return;
      ask.spent = res.outcome === "no-credits";
      sendOff(ask.spent);
      var focusOn = box;
      if (res.outcome === "question") {
        ask.answering = true;
        boxLabel.textContent = "Your answer";
        box.value = "";
        updateCount();
        show([res.question || res.message]);
      } else if (res.outcome === "needs-us") {
        show(["That needs something Edit mode can't do yet.", res.reason || res.message]);
        var sending = false;
        sendUs = button("Send to Huston Logic", "sendus", function () {
          if (sending) return;
          sending = true;
          sendUs.setAttribute("aria-disabled", "true");
          api("POST", "/owner/edit/ask/send", {}).then(function (r) {
            sending = false;
            if (r.ok) { box.focus(); removeSendUs(); } else sendUs.removeAttribute("aria-disabled");
            show([r.message || (r.ok ? "Sent." : "That could not be sent. Try again.")]);
          }).catch(function (err) {
            sending = false;
            if (sendUs) sendUs.removeAttribute("aria-disabled");
            if (isSignin(err)) { ctl.close(); signedOut(); } else show([NETWORK]);
          });
        });
        sendUs.setAttribute("aria-describedby", "hl-ask-status");
        /* Right under the reason it acts on, before Send and Close. */
        status.parentNode.insertBefore(sendUs, status.nextSibling);
        focusOn = sendUs;
      } else if (res.outcome === "refused") {
        show([res.message], res.problems);
      } else {
        show([res.message || "That did not work. Try again."]);
      }
      focusOn.focus();
    }
    function send(ctl) {
      var text = box.value.trim();
      if (busy || ask.spent) return;
      if (text.length < 2) { show(["Type what you would like to change first."]); box.setAttribute("aria-invalid", "true"); box.focus(); return; }
      removeSendUs();
      busy = true;
      sendOff(true);
      show(["Working on it"]);
      var body = { page: pagePath, block: which.value === "" ? null : parseInt(which.value, 10), ask: text, answering: ask.answering };
      api("POST", "/owner/edit/ask", body).then(function (res) {
        busy = false;
        sendOff(false);
        onAnswer(res, ctl);
      }).catch(function (err) {
        busy = false;
        sendOff(false);
        if (isSignin(err)) { ctl.close(); signedOut(); } else if (ctl.dlg.open) { show([NETWORK]); box.focus(); }
      });
    }

    var ctl = dialog("Ask for a change", [whichLabel, which, boxLabel, box, hint, count, live, status], [
      { label: "Send", cls: "primary", run: send },
      { label: "Close", cls: "", run: function (c) { c.close(); } }
    ]);
    sendBtn = ctl.buttons[0];
    ask.ctl = ctl;
    ctl.dlg.addEventListener("close", function () {
      style.remove();
      if (ask.ctl !== ctl) return;
      if (aimed) aimed.removeAttribute("data-hl-aim");
      ask.ctl = null;
      ask.answering = false;
      ask.spent = false;
      ui.ask.focus();
    });
    box.focus();
  }

  /* After the AI changed the draft, or the last ask was dropped: read the draft again and paint the page. */
  function askRefresh(then) {
    api("GET", "/owner/edit/state?path=" + encodeURIComponent(pagePath)).then(function (res) {
      if (!res.ok) { say(res.message); return; }
      if (!res.page) res.page = st.page;
      ingest(res);
      if (showBefore) toggleBefore();
      paintAll();
      update();
      if (then) then();
    }).catch(function (err) { failed(err); });
  }
  function dropLast() {
    if (ask.dropping) return;
    say("");
    ask.dropping = true;
    ui.drop.setAttribute("aria-disabled", "true");
    api("POST", "/owner/edit/ask/drop", {}).then(function (res) {
      ask.dropping = false;
      ui.drop.removeAttribute("aria-disabled");
      if (!res.ok) { say(res.message); return; }
      ui.ask.focus();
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

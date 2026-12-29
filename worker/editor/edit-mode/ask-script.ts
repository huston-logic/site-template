// The ask box's browser code (docs/superpowers/specs/2026-12-10-edit-mode-build-2-design.md, A12; build 5, P6). Spliced into build 1's
// script at ASK_MARKER (contract.ts) only while the ask box is on; with it off the marker is removed and nothing ships.
// It runs inside build 1's function, so it sees `ui`, `st`, `api`, `el`, `button`, `say`, `ingest`, `sh`, `showView` and the rest, and
// The screens themselves are in layers/ask-answers.ts, which this script starts with and the demo shares.
// plugs in by wrapping ingest, update, buildUi and noEdit (function declarations, which can be reassigned) and by filling ASKHOOK,
// which the sheet reads (whether asking is on, the credits left, the calls with a button of their own), and CHATHOOK, through which
// the conversation (layers/chat.ts) sends its messages. The box they are typed in is in script.ts.
// Same rules as script.ts: plain ES2020, no backticks or dollar-brace, every node built with createElement and textContent.

import { ASK_ANSWERS_SCRIPT } from "./layers/ask-answers.ts";

export const ASK_SCRIPT = ASK_ANSWERS_SCRIPT + String.raw`  /* ---------- the ask box ---------- */

  var ASK = BOOT.ask || null;
  var ask = { credits: null, last: null, dropping: false };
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
      suggest: askSuggest
    };
    CHATHOOK = {
      ask: function (body) { return api("POST", "/owner/edit/ask", body); },
      act: function (turn, answer) { var body = answer ? { answer: answer } : {}; if (turn.held) body.held = turn.held; return api("POST", "/owner/edit/ask/do", body); },
      build: function (turn, reach) { return api("POST", "/owner/edit/ask/build", { held: turn.held, reach: reach }); },
      cancel: function (turn) { return api("POST", "/owner/edit/ask/cancel", turn.held ? { held: turn.held } : {}); },
      clear: function () { return api("POST", "/owner/edit/ask/clear", {}); },
      note: function (turn) { api("POST", "/owner/edit/ask/note", { id: turn.id, page: turn.page, ask: turn.ask, said: turn.said }).catch(function () {}); },
      offer: function (body) { return api("POST", "/owner/edit/ask/offer", body); },
      /* What is held with the ask (what the AI said was missing) goes along with the words. */
      person: function (words1) { return api("POST", "/owner/edit/ask/send", { words: words1, page: pagePath, what: sh.ctx ? whatOf(sh.ctx) : "", at: sh.ctx ? atOf(sh.ctx) : "" }); },
      heard: askHeard
    };
  }

  /* The bar keeps only Take back the AI's last change; asking itself is in the sheet. */
  function askBuildUi() {
    ui.drop = button("Take back the AI's last change", "act", dropLast);
    ui.drop.hidden = true;
    ui.slot.appendChild(ui.drop);
  }
  /* Every answer brings the asks that are left, and whether there is something for Take back the AI's last change. */
  function askHeard(res) {
    if (!res) return;
    if (res.credits) ask.credits = res.credits;
    if (chatLanded(res)) ask.last = { count: res.count || 1 };
    askRender();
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
      if (!res.ok) { say(whyNot(res, "That wasn't done")); return; }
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

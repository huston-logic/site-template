// The conversation layer of the owner's editor (docs/EDITING.md, "One conversation"; design 2026-12-29, sections 3 and 10), put in at
// /*HL_CHAT*/: the messages and their answers, oldest first, with the box under them (the box itself is in script.ts). What an answer asks
// for is drawn inside the newest reply only, by the screens' parts in ask-answers.ts; older replies keep their words. A change that landed
// is shown on the page: on a phone the sheet closes and a line over the bar has Undo and See chat, beside a side panel the chat stays.
// The Worker keeps the conversation (ask/thread.ts) and its copy wins; this tab keeps its own beside it, so a message on its way is asked
// for again, by the same id, after a change of page. With no ask box it holds the free commands only.
// Who answers is CHATHOOK: the ask box (ask-script.ts), or the demo. Same rules as script.ts: plain ES2020, no backticks or
// dollar-brace, nodes only through createElement and textContent.
export const CHAT_SCRIPT = String.raw`
  /* ---------- the conversation (build 13) ---------- */

  var CHAT_KEY = "hl-ask-chat";
  /* A message to send on the page it is about: Open that page and do it there. */
  var CHAT_LATER = "hl-ask-later";
  var CHAT_KEPT = 30;
  var CHAT_WAIT = 5000;
  /* Asked for again this often before it counts as lost: a Build may take two minutes. */
  var CHAT_TRIES = 48;
  var CHAT_ASKING = "Asking the AI…";
  var CHAT_HELLO = "Say what you want to change, in your own words. Nothing is live until you publish.";
  var CHAT_LOST = "That didn't go through.";
  var CHAT_GONE = "The page changed before the answer came.";
  var CHAT_KEPT_ON = "Starting over didn't go through, so the conversation is still here. Try again.";
  var CHAT_LATE = "That waited too long, so the page may have changed.";
  var CHAT_READY = "Your ask is ready. It waits for your yes.";
  /*
   * { ask(body, turn), act(turn, answer), build(turn, reach), cancel(turn), clear(), note(turn), offer(body), person(words, ctx), heard(res) }.
   * Each request answers a promise of what the Worker's route answers; heard is told every answer.
   */
  var CHATHOOK = null;
  /* Draws the offer to build something new; set by the layer big-build.ts, which is served only while such builds are on. */
  var BIGHOOK = null;
  var CHAT_UNREAD = "The change is made, but the page could not be read again. Reload it to see the change.";
  /* Several answers' states, by what came back (ask/thread.ts has the same table). */
  var CHAT_STATE = { done: "done", question: "question", nothing: "nothing", "say-back": "say-back", big: "big", partial: "partial", unusable: "refused", refused: "refused", "no-credits": "failed", "too-fast": "failed", unavailable: "failed" };
  /* turns: oldest first. box, foot: the open chat's thread and what stands under it. head: the newest reply's heading. */
  var chat = { turns: [], box: null, foot: null, head: null, shows: null, ready: false, loaded: false, keepAim: false, here: false, over: {} };

  function chatOpen() { return sh.open && sh.view === "ask" && !!chat.box && chat.box.isConnected; }
  function chatNewest() {
    for (var i = chat.turns.length - 1; i >= 0; i--) if (!chat.turns[i].free) return chat.turns[i];
    return null;
  }
  function chatSending() { return chat.turns.some(function (t) { return t.state === "sending" || !!t.busy; }); }
  /* The newest question that waits for words, which the box then answers. A photo's description has a box of its own. */
  function chatQuestion() {
    var t = chatNewest();
    return t && t.waiting && t.state === "question" && !(t.answer && t.answer.photoWords) ? t : null;
  }
  /* See chat, in the bar while there is a conversation, unless a line over the bar has it. With nothing in the box there is nothing to send, so it stands in Send's place;
     the first letter or photo brings Send back beside it. While a change is being shown the bar stays as it is: the note that is coming has See chat. */
  function chatWay() {
    /* A sheet that closed keeps its last screen, out of sight. */
    var elsewhere = Array.prototype.some.call(ui.root.querySelectorAll("[data-act=see-chat]"), function (n) { return n.getClientRects().length > 0; });
    var coming = !!tour && (!tour.note || tour.note.hidden);
    var on = chat.turns.length > 0 && !dead && !!st && !coming && line.wrap.parentNode === ui.bar && !elsewhere;
    var bare = on && line.box.value.trim() === "" && line.photos.length === 0 && !line.listening;
    var held = ui.root.activeElement;
    line.wrap.classList.toggle("talk", on);
    line.see.hidden = !on;
    line.send.hidden = bare;
    if (bare && held === line.send) line.see.focus({ preventScroll: true });
    else if (!on && held === line.see) line.box.focus({ preventScroll: true });
  }
  function chatPaintBox() {
    chatWay();
    lineAnswers(!!chatQuestion());
    if (!line.sendAfter) lineBusy(chatSending());
  }

  /* ---------- kept in this tab, beside the Worker's own ---------- */

  function chatSave() {
    chatWay();
    try {
      if (chat.turns.length === 0) { window.sessionStorage.removeItem(CHAT_KEY); return; }
      window.sessionStorage.setItem(CHAT_KEY, JSON.stringify(chat.turns.slice(-CHAT_KEPT).map(function (t) {
        var out = Object.assign({}, t);
        out.photos = (t.photos || []).map(function (p) { return { id: p.id, name: p.name }; });
        delete out.busy;
        delete out.flying;
        return out;
      })));
    } catch (e) { /* no storage: the Worker has its own */ }
  }
  function chatLoad() {
    var kept = null;
    try { kept = JSON.parse(window.sessionStorage.getItem(CHAT_KEY) || "null"); } catch (e) { kept = null; }
    return (Array.isArray(kept) ? kept : []).filter(function (t) { return t && typeof t.id === "string" && typeof t.ask === "string" && typeof t.said === "string" && Array.isArray(t.photos) && Array.isArray(t.did); });
  }
  /* The Worker's conversation takes the place of this tab's. What it cannot know yet stays, where it stood: a message on its way, one that never got there, and one answered this very minute. */
  function chatIngest(list, running) {
    var mine = {};
    var known = {};
    chat.turns.forEach(function (t) { mine[t.id] = t; });
    var now = Date.now();
    var fresh = function (t) { return !!t.touched && now - t.touched < 60000; };
    /* Read before Start over reached the Worker: those messages are gone. */
    var out = list.filter(function (t) { return !chat.over[t.id]; }).map(function (t) {
      known[t.id] = true;
      var own = mine[t.id];
      /* What was taken back here says so; the Worker keeps only what was answered. */
      if (own && own.undone) return own;
      if (own && (own.busy || own.flying || (fresh(own) && t.waiting && !own.waiting))) return own;
      var view = Object.assign({}, t);
      if (own) {
        view.step = t.step || own.step;
        view.landed = own.landed;
        if (own.typed) view.typed = own.typed;
        if (own.trouble && t.waiting) view.trouble = own.trouble;
        view.unseen = own.unseen || own.state === "sending";
        view.photos = t.photos.map(function (p) { return own.photos.filter(function (x) { return x.id === p.id; })[0] || p; });
        /* The same object, so a press or an answer on its way still finds its message. */
        Object.keys(own).forEach(function (k) { delete own[k]; });
        return Object.assign(own, view);
      }
      return view;
    });
    chat.turns.forEach(function (t, i) {
      if (known[t.id] || !(t.state === "sending" || t.state === "failed" || fresh(t))) return;
      var after = chat.turns.slice(i + 1).filter(function (x) { return known[x.id]; })[0];
      var at = after ? out.findIndex(function (x) { return x.id === after.id; }) : -1;
      if (at < 0) out.push(t); else out.splice(at, 0, t);
    });
    chat.turns = out;
    if (running && !chat.over[running.id] && !known[running.id] && !mine[running.id]) {
      chat.turns.push(chatTurnOf(running.ask, running.photos.map(function (id) { return { id: id, name: "Photo" }; }), { id: running.id, page: running.page }));
    }
    chatSave();
  }
  function chatTurnOf(ask, photos, more) {
    return Object.assign({ id: requestId(), at: new Date().toISOString(), page: pagePath, block: null, ask: ask, photos: photos || [], tapped: null, state: "sending", said: "", did: [], held: null, waiting: false }, more || {});
  }

  /* ---------- sending ---------- */

  /* One message of the owner's. more: what goes with it in place of what the box is aimed at. fromBox: it is what was in the box, which is empty after it; any other leaves the box as it is. */
  function chatSay(text, photos, more, fromBox) {
    var asked = chatQuestion();
    /* The note about an earlier change has been read: the newest message is what the owner waits for now. */
    if (tour) tourEnd();
    var t = chatTurnOf(text, photos, { block: line.chip.on ? line.chip.block : null, tapped: line.chip.tapped, tappedNow: line.tappedNow });
    if (asked) { t.answering = true; t.held = asked.held; t.answers = asked.id; }
    Object.assign(t, more || {});
    /* Something tapped since the message was written is still newly tapped for the next one. */
    if (!(fromBox && more)) line.tappedNow = false;
    /* Whatever waited is over: the newest message is the one that counts. The Worker says the same. */
    chat.turns.forEach(function (x) { x.waiting = false; });
    chat.turns.push(t);
    chatSave();
    if (fromBox) {
      line.photos = [];
      linePhotosDraw();
      lineClear();
    }
    chatPaintBox();
    if (!t.silent) {
      chatGo(true);
      chatSpeak(CHAT_ASKING);
    }
    return chatPost(t);
  }
  /* Said once: a line that has just taken the keyboard is read by that. */
  function chatSpeak(text) {
    if (!(chatOpen() && chat.head && chat.head === ui.root.activeElement)) announce(text);
  }
  /* The chat, on the screen: opened over whatever is there, and drawn again where it is. */
  function chatGo(toNewest) {
    if (session) return;
    if (chatOpen()) { chatDraw(toNewest); return; }
    if (sh.open) { askScreen(sh.ctx); return; }
    var ctx = line.ctx && line.ctx.kind !== "page" ? line.ctx : lineCtx();
    if (ctx.bare) ctx.node = ui.more;
    chat.keepAim = true;
    openSheet(ctx, "ask");
    chat.keepAim = false;
  }
  function chatPost(t) {
    var body = { id: t.id, page: t.page, block: t.block, ask: t.ask };
    if (t.tapped) body.tapped = t.tapped;
    /* Tapped since the last message, or only named again: the Worker tells the two apart. */
    body.tappedNow = !!t.tappedNow;
    if (t.photos.length > 0) body.photos = t.photos.map(function (p) { return p.id; });
    if (t.answering) body.answering = true;
    if (t.answering && t.held) body.held = t.held;
    t.flying = true;
    return CHATHOOK.ask(body, t).then(function (res) { chatHear(t, res); }, function (err) { chatDrop(t, err); });
  }
  /* No answer came. The same message is asked for again by its id, so it is never made or charged twice; after that the owner is told. */
  function chatDrop(t, err) {
    if (chat.turns.indexOf(t) < 0) return;
    if (isSignin(err)) { closeSheet({ noFocus: true }); signedOut(); return; }
    t.tries = (t.tries || 0) + 1;
    if (t.tries < 3) { window.setTimeout(function () { if (chat.turns.indexOf(t) >= 0) chatPost(t); }, AGAIN_MS * t.tries); return; }
    chatFail(t, lostWords(err));
  }
  function chatFail(t, why) {
    t.state = "failed";
    t.said = why;
    t.answer = null;
    chatDone(t);
    chatArrive(t);
  }
  function chatDone(t) {
    t.busy = "";
    t.flying = false;
    t.touched = Date.now();
    chatSave();
    chatPaintBox();
  }
  /* The words of an answer, as the Worker keeps them (saidIn, ask/thread.ts): for a reply that is not the newest any more. */
  function chatSaid(a) {
    if (a.outcome === "question") return [a.question || a.message].concat(a.choices && a.choices.length ? [a.choices.join(" / ")] : [], a.chips && a.chips.length ? [a.chips.map(function (c) { return c.label; }).join(" / ")] : []).join("\n");
    return [a.message].concat(a.lines || [], a.understood || [], a.blank ? [a.blank.question] : [], (a.left || []).map(function (p) { return p.what; }), a.problems || []).filter(function (s) { return !!s; }).join("\n");
  }
  function chatHear(t, res) {
    if (chat.turns.indexOf(t) < 0) return;
    if (res && res.outcome === "running") {
      t.waits = (t.waits || 0) + 1;
      if (t.waits > CHAT_TRIES) { chatFail(t, NETWORK); return; }
      window.setTimeout(function () { if (chat.turns.indexOf(t) >= 0) chatPost(t); }, CHAT_WAIT);
      return;
    }
    CHATHOOK.heard(res);
    chatTake(t, res);
  }
  /* An answer becomes the reply of its message, and what it changed is shown. */
  function chatTake(t, res) {
    var a = res && res.outcome ? res : { ok: false, outcome: "unavailable", message: whyNot(res, "That wasn't done") };
    t.answer = a;
    delete t.typed;
    t.state = CHAT_STATE[a.outcome] || "failed";
    t.said = t.state === "failed" ? whyNot(a, "That wasn't done") : chatSaid(a);
    t.did = a.did || [];
    /* A message that did not get through is sent again as it was, with the question it answers. */
    if (t.state !== "failed") t.held = a.held || null;
    t.waiting = a.outcome === "say-back" || a.outcome === "question";
    t.trouble = "";
    chatDone(t);
    if (chatLanded(a)) chatLand(t, a);
    else chatArrive(t);
  }

  /* ---------- after a change lands ---------- */

  function chatLanded(a) {
    if (["done", "partial", "say-back"].indexOf(a.outcome) < 0) return false;
    return !!((a.changed && a.changed.length) || (a.tour && a.tour.length) || (a.did && a.did.length) || a.layout);
  }
  /* Whether the reply has something for the owner to press, so the chat stays in front of them. */
  function chatAsks(t) {
    if (t.waiting) return true;
    return t.state === "partial" || t.state === "nothing" || t.state === "refused" || t.state === "big" || t.state === "failed";
  }
  function chatLand(t, a) {
    var targets = askTargets(a);
    var stood = targets.length > 0 ? stoodOf(targets[0]) : [];
    /* The step is the answer's own; in the demo it is the newest. The Worker may have written it down as a message of its own (an answer to a question). */
    var drawn = function () {
      var last = chatNewest();
      [t, last && last !== t ? last : t].forEach(function (x) { x.step = a.step || tourStep(); x.landed = true; });
      chatSave();
      if (chatOpen()) chatDraw(false);
    };
    /* It was made, and only the page could not be read again: the reply is still the owner's to read. */
    var lost = function () { t.trouble = CHAT_UNREAD; chatSave(); chatArrive(t); };
    var more = tourChoicesFor(askExtra(a)).length > 0;
    if (session || (sh.open && !chatOpen())) { askRefresh(function () { drawn(); chatArrive(t); }, lost); return; }
    if (chatOpen() && (chatAsks(t) || (panelMode() && !more))) {
      /* Beside the panel the first change is brought into sight before it is made, so the owner sees it happen. */
      (chatShow(targets) ? tourWait(reduced() ? 400 : 700) : Promise.resolve()).then(function () {
        askRefresh(function () {
          drawn();
          chatArrive(t);
          var gone = goneOf(stood);
          if (gone) { clearTarget(); showPlace(gone); } else chatShow(targets);
        }, lost);
      });
      return;
    }
    /* Closed meanwhile, with a part left: the line says so, and its See chat leads there. */
    if (!chatOpen() && chatAsks(t)) { askRefresh(function () { drawn(); chatArrive(t); }, lost); return; }
    /* The next message is being typed: the keyboard stays with it. */
    var typing = ui.root.activeElement === line.box && lineHolds();
    if (sh.open) closeSheet({ noFocus: typing });
    if (typing) line.box.focus({ preventScroll: true });
    chatLine(null);
    askTour(a, function () { if (!tour) chatLine(t); }, drawn, lost);
  }
  /* Beside the panel: the first thing that changed, brought into view and marked. */
  function chatShow(targets) {
    var here = targets.map(function (x) { return tourNode(x); }).filter(function (n) { return !!n && isShowable(n); })[0];
    if (!here || !panelMode()) return false;
    setTarget(here);
    bringIntoView(here);
    pop(here);
    return true;
  }
  /* The changes one by one, on the page. */
  function chatTour(t) {
    var targets = askTargets(t.answer || {});
    closeSheet({});
    if (targets.length > 0) tourPlay(targets, function () { return Promise.resolve(); }, askExtra(t.answer));
  }
  /* A free command that ran is part of the conversation, so the next message can lean on it. */
  function chatFree(asked, said, step) {
    var t = chatTurnOf(asked, [], { state: "done", said: said, free: true, step: step, landed: step !== "", touched: Date.now() });
    chat.turns.push(t);
    chatSave();
    if (CHATHOOK && !noAskHere) CHATHOOK.note(t);
    return t;
  }

  /* ---------- the line over the bar, while the chat is closed ---------- */

  function chatFirst(t) { return String(t.said || "").split("\n")[0]; }
  /* What could not be done is never left out of the line. */
  function chatPart(t) {
    var left = t.state === "partial" && t.answer && t.answer.left ? t.answer.left.length : 0;
    return left ? " I couldn't do " + (left === 1 ? "1 part." : left + " parts.") : "";
  }
  /* t: the message it is about, or null to take the line away. */
  function chatLine(t) {
    if (!ui.chat) return;
    /* A button of this line that had the keyboard hands it to the new line's See chat, or to the bar. */
    var held = ui.chat.contains(ui.root.activeElement);
    clear(ui.chat);
    chat.shows = null;
    if (!t || dead) { if (held) toBar(); fitBody(); return; }
    var sending = t.state === "sending" || !!t.busy;
    var trouble = sending ? "" : t.trouble || "";
    chat.shows = t;
    t.unseen = false;
    ui.chat.className = "ol chatline" + (sending || trouble || chatAsks(t) ? " stays" : "");
    /* What went wrong is what an ask that still waits has to say. */
    if (!trouble || !t.waiting) ui.chat.appendChild(el("p", "", sending ? t.busy || CHAT_ASKING : t.state === "failed" ? CHAT_LOST : t.state === "say-back" ? CHAT_READY : chatFirst(t) + chatPart(t)));
    if (trouble) ui.chat.appendChild(el("p", "", trouble));
    if (chatCanUndo(t) && !chatAsks(t)) {
      ui.chat.appendChild(button("Undo", "", function () {
        chatLine(null);
        stepInTurn("undo", t.step);
      }));
    }
    var see = button("See chat", "", chatSee);
    see.setAttribute("data-act", "see-chat");
    ui.chat.appendChild(see);
    if (held) see.focus({ preventScroll: true });
    say("");
    ui.saved.textContent = "";
    fitBody();
  }
  function chatSee() {
    /* What was tapped is still what the next message is about, though its words are put away. */
    var about = line.ctx;
    var now = line.tappedNow;
    lineLeave(function () {
      if (about) { lineAim(about); line.tappedNow = now; }
      chatGo(true);
    });
  }
  /* Nothing is open any more, with a message on its way, one that waits, or an answer nobody has seen: the bar says so. */
  function chatLeft() {
    if (sh.open || session || dead || tour || openDialogs > 0) return;
    var t = chat.turns[chat.turns.length - 1];
    if (t && (t.state === "sending" || t.busy || t.waiting || t.unseen)) chatLine(t);
  }

  /* ---------- the screen ---------- */

  function askScreen(ctx) {
    sh.base = "ask";
    sh.keepFocus = "";
    var body = el("div", "chat");
    var turns = el("div", "turns");
    var foot = el("div", "chatfoot");
    body.appendChild(turns);
    body.appendChild(foot);
    var err = el("p", "err");
    err.setAttribute("role", "alert");
    /* On a touch screen the box is not focused for the owner: the keyboard would cover the messages. */
    var held = line.wrap.contains(ui.root.activeElement);
    showView({ id: "ask", title: "Ask", nodes: [body, err], focus: held || !useCard() ? line.box : sh.shut, onLeave: function () {
      sh.dlg.classList.remove("chatting");
      ["tabindex", "role", "aria-label"].forEach(function (a) { sh.body.removeAttribute(a); });
      sh.over.hidden = true;
      chat.box = null;
      chat.foot = null;
      barBeside();
      window.setTimeout(chatWay, 0);
    } });
    /* Only now: opened from itself (a build that starts), the screen before this one has just let go of its own. */
    chat.box = turns;
    chat.foot = foot;
    barBeside();
    sh.err = err;
    sh.dlg.classList.add("chatting");
    /* What scrolls can have the keyboard itself: older messages hold nothing to press. */
    sh.body.tabIndex = 0;
    sh.body.setAttribute("role", "group");
    sh.body.setAttribute("aria-label", "Your conversation");
    if (sh.alone && sh.quickChild !== "ask") sh.back.hidden = true;
    lineChipShow();
    chatDraw(true);
  }
  /* Draws the whole conversation again. down: the newest message comes into view. */
  function chatDraw(down) {
    if (!chatOpen()) return;
    var on = ui.root.activeElement;
    var held = chat.box.contains(on);
    clear(chat.box);
    chat.head = null;
    var newest = chatNewest();
    chat.turns.forEach(function (t, i) {
      t.unseen = false;
      chat.box.appendChild(chatTurn(t, t === newest, i === chat.turns.length - 1));
    });
    if (chat.turns.length === 0) chat.box.appendChild(el("p", "chathello", EXTRA.hello || CHAT_HELLO));
    chatFoot();
    sh.over.hidden = chat.turns.length === 0;
    chatPaintBox();
    if (held && chat.head) chat.head.focus({ preventScroll: true });
    if (down !== false) chatDown();
    grabState();
  }
  /* Under the messages: the demo's sample asks, and when asks are used up, the day they are back. */
  function chatFoot() {
    clear(chat.foot);
    if (SAMPLES && !chatSending()) {
      var samples = SAMPLES(line.ctx, chat.turns.length > 0);
      if (samples) chat.foot.appendChild(samples);
    }
    creditNote(chat.foot);
  }
  /* The newest message stands right above the box; a reply too tall for the screen is read from its top. */
  function chatDown() {
    var b = sh.body;
    if (chat.turns.length === 0) { b.scrollTop = 0; return; }
    b.scrollTop = b.scrollHeight;
    var last = chat.box.lastElementChild;
    var reply = last ? last.querySelector(".them") : null;
    if (!reply) return;
    var above = b.getBoundingClientRect().top - reply.getBoundingClientRect().top;
    if (above > -8) b.scrollTop -= above + 8;
    chat.at = b.scrollTop;
  }
  function chatPhoto(p) {
    var src = p.url || previewUrl("upload:" + p.id);
    var img = el("img", "chatpic");
    img.setAttribute("alt", p.name || "Photo");
    img.setAttribute("src", src);
    /* It has no height until it is there: a chat nobody has scrolled since stays at its end. */
    img.addEventListener("load", function () { if (chatOpen() && Math.abs(sh.body.scrollTop - chat.at) < 2) chatDown(); });
    /* A photo taken out of the files since has no picture any more: its name stands there. */
    img.addEventListener("error", function () { if (img.parentNode) img.parentNode.replaceChild(el("span", "chatname", p.name || "Photo"), img); });
    return img;
  }
  function chatTurn(t, newest, last) {
    var wrap = el("div", "turn");
    wrap.setAttribute("data-turn", t.state);
    var me = el("div", "me");
    me.appendChild(el("span", "sr", "You: "));
    if (t.photos.length > 0) {
      var pics = el("div", "chatpics");
      t.photos.forEach(function (p) { pics.appendChild(chatPhoto(p)); });
      me.appendChild(pics);
    }
    if (t.ask) me.appendChild(el("p", "", t.ask));
    if (t.sample) me.appendChild(el("span", "sampletag", "Sample"));
    wrap.appendChild(me);
    var them = el("div", "them");
    them.appendChild(el("span", "sr", "Answer: "));
    chatReply(them, t, newest, last);
    wrap.appendChild(them);
    return wrap;
  }
  /* A first line that takes the focus when something was pressed in the reply it stands in for. */
  function chatSaysLine(host, text) {
    var p = el("p", "sayfirst", text);
    p.setAttribute("tabindex", "-1");
    host.appendChild(p);
    return p;
  }
  function chatReply(host, t, newest, last) {
    var a = t.answer;
    if (t.state === "sending" || t.busy) {
      var wait = chatSaysLine(host, t.busy || CHAT_ASKING);
      wait.className = "sayfirst asking";
      chat.head = wait;
      return;
    }
    if (!newest) {
      var first = chatOld(host, t);
      if (last) { chat.head = first; chatUndo(host, t); }
      return;
    }
    if (t.state === "failed") { chatFailed(host, t); return; }
    /* The answer is kept after a Cancel too: then only what was said since counts. */
    var whole = a && CHAT_STATE[a.outcome] === t.state ? a : null;
    if (whole && !t.waiting && (t.state === "say-back" || (t.state === "question" && (whole.held || whole.choices || whole.chips)))) { chatLate(host, t); return; }
    if (!whole) { chat.head = chatOld(host, t); chatUndo(host, t); return; }
    var box = el("div", "sayback");
    host.appendChild(box);
    if (whole.outcome === "say-back" && whole.lines) chatHeld(box, t, whole);
    else if (whole.outcome === "say-back") chatPlan(box, t, whole);
    else if (whole.outcome === "question") chatQuestionDraw(box, t, whole);
    else if (whole.outcome === "big") chatBig(box, t, whole);
    else if ((whole.outcome === "partial" || whole.outcome === "nothing") && whole.left) chatRest(box, t, whole);
    else if (t.state === "refused") chatRefused(box, t, whole);
    else {
      chat.head = chatSaysLine(box, whole.message);
      if (whole.problems || whole.notDone) askList(box, whole.problems || whole.notDone);
      chatDid(box, whole.did, whole.message);
      if (whole.note) box.appendChild(el("p", "help", whole.note));
      if (whole.button) chatButtons(box, t, whole, [whole.button]);
      if (whole.job && quickJob(whole.job)) {
        var does = el("div", "acts");
        var act = button(quickJob(whole.job).words, "primary", function () { quickChoose(quickJob(whole.job)); });
        act.setAttribute("data-act", "own-job");
        does.appendChild(act);
        box.appendChild(does);
      }
    }
    if (t.trouble) {
      var err = el("p", "err", t.trouble);
      box.appendChild(err);
    }
    chatUndo(box, t);
  }
  /* An older reply, or one whose moment has gone: its words, and no buttons. */
  function chatOld(host, t) {
    var lines = String(t.said || "").split("\n").filter(function (s) { return s !== ""; });
    var last = t.undone && lines.length > 1 ? lines.pop() : "";
    var first = chatSaysLine(host, lines[0] || "");
    lines.slice(1, 5).forEach(function (s) { host.appendChild(el("p", "", s)); });
    if (lines.length > 5) host.appendChild(el("p", "help", "And " + (lines.length - 5) + " more."));
    if (last) host.appendChild(el("p", "", last));
    chatDid(host, t.did, t.said);
    return first;
  }
  /* What was done, one line each. A single change that the reply's own words tell ("Changed: ...") is not said again under them. */
  function chatDid(host, did, said) {
    var words = String(said || "");
    var list = HLSteps.sameAsOne((did || []).filter(function (s) { return words.indexOf(s) < 0; }));
    if (list.length === 0 || (list.length === 1 && words.indexOf("Changed: ") >= 0)) return;
    askListOf(host, list.slice(0, 3));
    if (list.length > 3) host.appendChild(el("p", "help", "And " + (list.length - 3) + " more."));
  }
  function askListOf(host, lines) {
    var ul = el("ul", "");
    lines.forEach(function (s) { ul.appendChild(el("li", "", s)); });
    host.appendChild(ul);
  }
  /* Undo stands under a change for as long as the bar's Undo would take back that very change. */
  function chatCanUndo(t) { return !!t.landed && !!t.step && t.step === tourStep(); }
  function chatUndo(host, t) {
    if (!chatCanUndo(t)) return;
    var row = el("div", "lesser");
    var back = button("Undo", "linkbtn", function () {
      if (session) { announce(BUSY_WORDS); return; }
      back.setAttribute("aria-disabled", "true");
      stepInTurn("undo", t.step).then(function (r) {
        if (!r.ok) { back.removeAttribute("aria-disabled"); if (r.message) { t.trouble = r.message; chatDraw(false); announce(r.message); } return; }
        /* Under a phone's sheet the bar's own line cannot be heard. */
        if (sh.open && !panelMode()) chatSpeak(r.text);
      });
    });
    back.setAttribute("data-act", "chat-undo");
    row.appendChild(back);
    var targets = t.answer ? askTargets(t.answer) : [];
    if (targets.length > 1 || (targets[0] && targets[0].page !== pagePath)) row.appendChild(button("See what changed", "linkbtn", function () { chatTour(t); }));
    host.appendChild(row);
  }

  /* ---------- what a reply asks for ---------- */

  function chatFailed(host, t) {
    chat.head = chatSaysLine(host, CHAT_LOST);
    if (t.said) {
      host.appendChild(el("p", "", t.said)).id = "hl-chat-why";
      chat.head.setAttribute("aria-describedby", "hl-chat-why");
    }
    var row = el("div", "acts");
    row.appendChild(button("Try again", "primary", function () {
      /* The same message: with no answer yet, it is the same id, so nothing is made or charged twice. */
      t.state = "sending";
      t.tries = 0;
      t.waits = 0;
      chatSave();
      chatPaintBox();
      chatDraw(true);
      announce(CHAT_ASKING);
      chatPost(t);
    }));
    host.appendChild(row);
    askLesser(host, [["Change my ask", function () { chatChange(t); }]]);
  }
  function chatLate(host, t) {
    chat.head = chatOld(host, t);
    host.appendChild(el("p", "", CHAT_LATE));
    var row = el("div", "acts");
    row.appendChild(button("Ask again", "primary", function () { chatSay(chatWords(t), t.photos); }));
    host.appendChild(row);
  }
  /* The whole ask: an answer to a question joins the words it answered. */
  function chatWhole(t) {
    var asked = t.answers ? chat.turns.filter(function (x) { return x.id === t.answers; })[0] : null;
    return ((asked ? chatWhole(asked) + " " : "") + t.ask).trim();
  }
  /* As much of it as one ask holds. */
  function chatWords(t) { return chatWhole(t).slice(0, line.max); }
  /* What was typed or added meanwhile stays, after the words of the ask. */
  function chatChange(t) {
    var words1 = chatWords(t);
    var typed = line.box.value.trim();
    var whole = typed.indexOf(words1) === 0 ? typed : typed ? words1 + "\n" + typed : words1;
    if (whole.length > line.max || line.photos.length + t.photos.filter(lineNew).length > LINE_PHOTOS) lineSay("There isn't room for both. Send what is in the box first, or clear it.");
    else linePut(whole, t.photos);
    line.box.focus({ preventScroll: true });
  }
  function chatCancel(t) {
    if (t.busy) return;
    CHATHOOK.cancel(t).then(function (res) {
      if (chat.turns.indexOf(t) < 0) return;
      /* A Build that is going on can't be stopped: the reply stays as it is, with the reason. */
      if (res && res.ok === false) { chatTrouble(t, whyNot(res, "That wasn't cancelled")); return; }
      t.state = t.did.length > 0 ? "done" : "nothing";
      t.said = (res && res.message) || "Cancelled. Nothing was changed.";
      t.waiting = false;
      chatDone(t);
      chatTell(t);
    }).catch(function (err) { chatTrouble(t, err); });
  }
  function chatTrouble(t, err) {
    if (isSignin(err)) { closeSheet({ noFocus: true }); signedOut(); return; }
    t.busy = "";
    t.trouble = typeof err === "string" ? err : lostWords(err);
    chatPaintBox();
    chatSave();
    /* With the chat closed, the line over the bar says it, in place of what was being made. */
    if (!chatOpen() && !session && !sh.open) { chatLine(t); return; }
    if (!chatOpen()) t.unseen = true;
    chatDraw(true);
    announce(t.trouble);
  }
  /* Do it, Build, a time or a photo's words: the reply says it is being made, and then what came of it. */
  function chatMake(t, words1, request) {
    if (t.busy) return;
    t.busy = words1;
    t.trouble = "";
    chatPaintBox();
    chatDraw(true);
    chatSpeak(words1);
    var had = t.answer;
    request().then(function (res) {
      if (chat.turns.indexOf(t) < 0) return;
      CHATHOOK.heard(res);
      t.busy = "";
      /* Still held, or nothing was tried: the question stays up, with the reason. */
      if (!res || (res.outcome === "refused" && res.held) || (res.ok === false && ["unusable", "refused"].indexOf(res.outcome) < 0)) { chatTrouble(t, whyNot(res, "That wasn't done") + (res && res.problems ? " " + res.problems.join(" ") : "")); return; }
      /* What could not be done was said with the question; it is still so. */
      if ((res.outcome === "done" || res.outcome === "partial") && !(res.left && res.left.length) && had && had.left && had.left.length) {
        res.left = had.left;
        res.outcome = "partial";
        res.bigBuild = res.bigBuild || had.bigBuild;
      }
      chatTake(t, res);
    }).catch(function (err) {
      if (chat.turns.indexOf(t) < 0) return;
      chatTrouble(t, err);
      /* It may have been made all the same, so the page is read again; a second press gets the first one's answer. */
      if (!isSignin(err)) loadPieces().then(refresh).catch(function () {});
    });
  }
  function chatHeld(box, t, a) {
    var done = a.did && a.did.length ? el("div", "") : null;
    if (done) {
      done.id = "hl-chat-done";
      done.appendChild(el("p", "", a.message));
      chatDid(done, a.did, a.message);
      box.appendChild(done);
    }
    var asked = el("div", "");
    box.appendChild(asked);
    chat.head = askHeldDraw(asked, a, {
      act: function (answer) { chatMake(t, "Making your changes…", function () { return CHATHOOK.act(t, answer); }); },
      typed: chatTyped(t),
      change: function () { chatChange(t); },
      cancel: function () { chatCancel(t); }
    });
    if (done) chat.head.setAttribute("aria-describedby", done.id + " " + chat.head.getAttribute("aria-describedby"));
  }
  /* A time or a photo's words typed in a reply outlive the reply being drawn again, until they are used. */
  function chatTyped(t) {
    return function (value) {
      if (value !== undefined) { t.typed = value; chatSave(); }
      return t.typed || "";
    };
  }
  /* A medium ask: said back with its price; nothing more is spent until Build. */
  function chatPlan(box, t, a) {
    chat.head = askHead(box, "Here is what I think you want:", ("hl-ask-lines " + (a.hustonPart ? "hl-ask-part " : "") + "hl-ask-cost").trim());
    askList(box, a.understood, "hl-ask-lines");
    if (a.hustonPart) box.appendChild(el("p", "", "I can build the rest now. " + String(a.hustonPart).replace(/[.\s]+$/, "") + " needs a one-time setup with Huston Logic.")).id = "hl-ask-part";
    var reach = t.reach || (a.reach === "site" ? "site" : "page");
    var cost = a.cost || 5;
    var more = cost - 1;
    var c = a.credits || askCredits();
    var left = c ? Math.min(c.left, c.dailyLeft) : more;
    var row = el("div", "acts");
    var go = button("Build", "primary", function () {
      if (go.getAttribute("aria-disabled") === "true") return;
      chatMake(t, "Building your changes…", function () { return CHATHOOK.build(t, reach); });
    });
    row.appendChild(go);
    box.appendChild(row);
    box.appendChild(el("p", "help", "This uses " + cost + " of your asks. Build it?")).id = "hl-ask-cost";
    if (left < more) {
      box.appendChild(el("p", "help", "Build needs " + more + " more asks, and you have " + left + " left.")).id = "hl-ask-short";
      go.setAttribute("aria-disabled", "true");
      go.setAttribute("aria-describedby", "hl-ask-short");
    }
    var says = el("p", "help", "");
    says.setAttribute("aria-live", "polite");
    var other = button("", "linkbtn", function () {
      reach = t.reach = reach === "site" ? "page" : "site";
      paint();
    });
    var paint = function () {
      says.textContent = (reach === "site" ? "Reach: the whole site" : "Reach: this page") + (reach === "site" && a.siteNote ? ". " + a.siteNote : "");
      other.textContent = reach === "site" ? "Switch to this page" : "Switch to the whole site";
    };
    paint();
    box.appendChild(says);
    var row2 = askLesser(box, [["Change my ask", function () { chatChange(t); }], ["Cancel", function () { chatCancel(t); }]]);
    row2.insertBefore(other, row2.firstChild);
  }
  function chatQuestionDraw(box, t, a) {
    if (a.photoWords) {
      chat.head = askWordsDraw(box, a.question, {
        act: function (words1) { chatMake(t, "Making your changes…", function () { return CHATHOOK.act(t, words1); }); },
        typed: chatTyped(t),
        change: function () { chatChange(t); },
        cancel: function () { chatCancel(t); }
      });
      return;
    }
    var chips = (a.choices || []).map(function (words1) { return { label: words1, ask: words1 }; }).concat((a.chips || []).map(function (c) { return { label: c.label, ask: c.ask, photos: t.photos, place: c.place }; }));
    chat.head = askChoicesDraw(box, a.question || a.message, chips.map(function (c) { return c.label; }), function (label) {
      var c = chips.filter(function (x) { return x.label === label; })[0];
      chatSay(c.ask, c.photos || [], c.place ? { place: c.place } : null);
    });
    if (a.button) chatButtons(box, t, a, [a.button]);
  }
  function chatRefused(box, t, a) {
    chat.head = chatSaysLine(box, a.message);
    if (a.problems && a.problems.length) {
      askListOf(box, a.problems);
      box.lastChild.id = "hl-chat-why";
      chat.head.setAttribute("aria-describedby", "hl-chat-why");
    }
    var row = el("div", "acts");
    /* The AI did answer, so these words are a new message. */
    if (a.again) row.appendChild(button("Ask again", "primary", function () { chatSay(a.again, t.photos); }));
    else if (a.outcome === "unusable") row.appendChild(button("Try again", "primary", function () { chatSay(chatWords(t), t.photos); }));
    if (row.firstChild) box.appendChild(row);
    askLesser(box, [["Change my ask", function () { chatChange(t); }]]);
  }
  function chatPerson(words1) { sendView(sh.ctx || lineCtx(), "", words1, function (words2, what) { return CHATHOOK.person(words2, what); }); }
  /* The parts no step could do, and what did change: never a bare "can't". */
  function chatRest(box, t, a) {
    var parts = a.left.filter(function (p) { return !!p.button; }).map(function (p) { return p.button; });
    chat.head = askLeftDraw(box, a, {
      said: a.outcome === "partial" ? a.message : "",
      note: a.note,
      offer: BIGHOOK,
      started: function () {},
      /* What the owner asked for, in their words, never the answer's. Where some of it was done, only what is left, by its name. */
      send: function (words1) { chatPerson(a.outcome === "partial" ? words1 : a.words || chatWhole(t) || words1); },
      buttons: parts.length > 0 ? function (host) { chatButtons(host, t, a, parts); } : null
    });
  }
  /* A big ask, or one for Huston Logic: said back, then sent as a write-up, or built as a preview where that can be done. */
  function chatBig(box, t, a) {
    chat.head = askHead(box, a.understood && a.understood.length ? "Here is what I think you want:" : a.message, "hl-ask-lines");
    askList(box, a.understood, "hl-ask-lines");
    if (a.needs) box.appendChild(el("p", "", a.needs));
    if (a.understood && a.understood.length) box.appendChild(el("p", "", a.message || "This needs Huston Logic to build."));
    var send = personButton("primary", function () { chatPerson(a.words || chatWhole(t)); });
    if (a.bigBuild && BIGHOOK) {
      send.className = "";
      box.appendChild(BIGHOOK(a.bigBuild, send, function () {}));
    } else {
      var row = el("div", "acts");
      row.appendChild(send);
      box.appendChild(row);
      box.appendChild(el("p", "help", PERSON_LINE));
    }
    askLesser(box, [["Change my ask", function () { chatChange(t); }]]);
  }
  /* The one thing to press about a part that was not done: each goes to the editor's own screen, or asks there. */
  function chatButtons(host, t, a, list) {
    var row = el("div", "acts");
    list.forEach(function (b, i) {
      var btn = button(b.label, i === 0 ? "primary" : "", function () { chatPress(t, b, btn); });
      btn.setAttribute("data-act", "chat-" + b.go);
      if (!b.says) { row.appendChild(btn); return; }
      /* An offer stands above its own button. */
      var says = el("p", "", b.says);
      says.id = "hl-ask-offer-" + i;
      btn.setAttribute("aria-describedby", says.id);
      host.appendChild(says);
      var own = el("div", "acts");
      own.appendChild(btn);
      host.appendChild(own);
    });
    if (row.firstChild) host.appendChild(row);
  }
  function chatPress(t, b, btn) {
    if (b.go === "add-photo") { linePick(); return; }
    if (b.go === "ask") { chatSay(b.ask, t.photos); return; }
    if (b.go === "changes") { closeSheet({ noFocus: true }); openChanges(); return; }
    if (b.go === "publish") { closeSheet({ noFocus: true }); reviewDraft(); return; }
    if (b.go === "open-page") { chatThere(b.page, { ask: b.ask || t.ask, photos: t.photos.map(function (p) { return { id: p.id, name: p.name }; }) }); return; }
    if (b.go === "new-page") { if (st && st.layout) newPageView(); else newView(sh.ctx || lineCtx()); return; }
    var e = b.section ? entryByKey(String(b.section)) : null;
    if ((b.page && b.page !== pagePath) || !e) { chatTrouble(t, "Open that page first, then ask again there."); return; }
    if (b.go === "duplicate") { duplicateSection(e); return; }
    btn.setAttribute("aria-disabled", "true");
    var full = listsOf(String(b.section)).filter(function (l) { return l.pointer === b.list; })[0];
    CHATHOOK.offer({ page: pagePath, block: full ? full.block : b.section, list: b.list, limit: full ? mostOf(full) : 0 }).then(function (r) {
      if (!r.ok || !r.bigBuild) { chatTrouble(t, whyNot(r, "That can't be built right now")); return; }
      chatTake(t, Object.assign({ outcome: "big" }, r));
    }).catch(function (err) { chatTrouble(t, err); });
  }
  /* Another page, and the message sent there as soon as it is open. */
  function chatThere(page, message) {
    try { window.sessionStorage.setItem(CHAT_LATER, JSON.stringify(Object.assign({ page: page, at: Date.now() }, message))); } catch (e) { /* no storage: the page opens, and the words are in the chat */ }
    chatSave();
    var made = lay.inPlace && ((st && st.newPages) || []).some(function (p) { return p.path === page; });
    if (made) Promise.resolve(gotoNewPage(page)).then(chatLater);
    else leaveTo(pageHref(page));
  }
  function chatLater() {
    if (sh.open || session || dead || tour || openDialogs > 0) return false;
    var kept = null;
    try { kept = JSON.parse(window.sessionStorage.getItem(CHAT_LATER) || "null"); } catch (e) { kept = null; }
    if (!kept) return false;
    /* The page being left may look here too: it leaves the message for the page it is for. One that never got there in time is let go. */
    var late = !chat.here && !(Date.now() - kept.at < 60000);
    if (kept.page !== pagePath && !late) return false;
    try { window.sessionStorage.removeItem(CHAT_LATER); } catch (e) { /* no storage */ }
    if (late || typeof kept.ask !== "string") return false;
    lineAim(null);
    chatSay(kept.ask, Array.isArray(kept.photos) ? kept.photos : [], { answering: false, held: null, answers: undefined });
    return true;
  }

  /* This page is the one a message was brought to: it waits for whatever is open, however long. */
  function chatHere() {
    var kept = null;
    try { kept = JSON.parse(window.sessionStorage.getItem(CHAT_LATER) || "null"); } catch (e) { kept = null; }
    chat.here = !!kept && kept.page === pagePath && Date.now() - kept.at < 60000;
  }
  /* Nothing is open any more: a message brought to this page goes first. */
  function chatIdle() {
    if (!chatLater()) chatLeft();
  }
  /* The conversation out of this tab: its messages, one meant for another page, and what was still in the box. */
  function chatForget() {
    chat.turns = [];
    line.box.value = "";
    line.photos = [];
    try { [CHAT_KEY, CHAT_LATER, LINE_KEY].forEach(function (k) { window.sessionStorage.removeItem(k); }); } catch (e) { /* no storage */ }
  }
  var chatBaseExit = exitEdit;
  exitEdit = function () {
    chatForget();
    chatBaseExit();
  };

  /* ---------- an answer arrives: said once ---------- */

  /* Where the owner is: a reply that asks for something takes the keyboard to its heading, which reads it; any other is announced. Nobody who is typing is moved. */
  function chatArrive(t) {
    if (!chatOpen()) {
      if (!session && !sh.open) chatLine(t);
      else { t.unseen = true; chatSave(); announce(chatFirst(t)); }
      return;
    }
    chatTell(t);
  }
  function chatTell(t) {
    var on = ui.root.activeElement;
    var typing = on === line.box && line.box.value !== "";
    var trouble = t.trouble ? " " + t.trouble : "";
    chatDraw(true);
    if (chat.head && !typing && !chatQuestion() && (chatAsks(t) || !on || chat.box.contains(on))) { chat.head.focus({ preventScroll: true }); if (trouble) announce(t.trouble); return; }
    if (chat.head && !typing && chatQuestion() && t.answer && ((t.answer.choices || []).length || (t.answer.chips || []).length || t.answer.button)) { chat.head.focus({ preventScroll: true }); return; }
    announce(t.state === "failed" ? CHAT_LOST + " " + t.said : String(t.said).split("\n").join(" ") + trouble);
  }

  /* Undo and Redo anywhere in the editor: the reply of the message whose step it was says so too, so no reply claims what is not on the page. */
  var chatBaseStep = stepHistory;
  stepHistory = function (action) {
    var hist = (st && st.history) || {};
    var at = action === "undo" ? hist.undoAt : hist.redoAt;
    return chatBaseStep(action).then(function (r) {
      if (!at || !(r.ok || r.leaves)) return r;
      var hit = chat.turns.filter(function (t) { return t.step === at && (action === "undo" ? t.landed && !t.undone : t.undone); });
      hit.forEach(function (t) {
        if (action === "undo") {
          t.undone = { state: t.state, said: t.said, did: t.did, answer: t.answer };
          /* What was answered stays, and that it was taken back is one more line. */
          var words1 = String(t.said || "");
          var also = (t.did || []).filter(function (s) { return words1.indexOf(s) < 0; });
          Object.assign(t, { state: "done", said: [words1].concat(also, [r.text]).join("\n"), did: [], answer: null, landed: false, waiting: false, trouble: "" });
        } else {
          Object.assign(t, t.undone, { landed: true });
          delete t.undone;
        }
      });
      if (hit.length > 0) { chatSave(); chatDraw(false); }
      return r;
    });
  };

  function chatClear() {
    if (chatSending()) { lineSay(BUSY_WORDS); return; }
    var was = chat.turns;
    chat.turns = [];
    was.forEach(function (t) { chat.over[t.id] = true; });
    chatSave();
    lineSay("");
    chatPaintBox();
    chatDraw(true);
    line.box.focus({ preventScroll: true });
    (CHATHOOK ? CHATHOOK.clear() : Promise.resolve({ ok: true })).then(function (res) {
      if (!res || !res.ok) throw new Error("");
      /* A change that is still being drawn is not in the count yet. */
      var drawing = was.some(function (t) { return !!t.answer && !t.landed && chatLanded(t.answer); });
      lineSay("Started over." + (drawing || (st && st.draft.count > 0) ? " Your changes are still here." : ""), true);
    }).catch(function (err) {
      was.forEach(function (t) { delete chat.over[t.id]; });
      if (isSignin(err)) { closeSheet({ noFocus: true }); signedOut(); return; }
      /* The Worker still has the conversation, so it is still here too. */
      chat.turns = was.concat(chat.turns);
      chatSave();
      chatPaintBox();
      chatDraw(true);
      lineSay(CHAT_KEPT_ON);
    });
  }

  /* ---------- where it plugs in ---------- */

  var chatBaseSheet = buildSheet;
  buildSheet = function () {
    chatBaseSheet();
    sh.over = button("Start over", "linkbtn startover", chatClear);
    sh.over.setAttribute("data-act", "chat-over");
    sh.over.hidden = true;
    sh.shut.parentNode.insertBefore(sh.over, sh.shut);
  };
  var chatBaseUi = buildUi;
  buildUi = function () {
    chatBaseUi();
    ui.chat = el("div", "ol chatline");
    ui.chat.setAttribute("role", "status");
    ui.over.appendChild(ui.chat);
  };
  var chatBaseShow = showView;
  showView = function (spec) {
    chatLine(null);
    chatBaseShow(spec);
    lineChipShow();
  };
  var chatBaseClose = afterClose;
  afterClose = function () {
    chatBaseClose();
    window.setTimeout(chatIdle, 0);
  };
  var chatBaseTourEnd = tourEnd;
  tourEnd = function () {
    chatBaseTourEnd();
    window.setTimeout(chatLater, 0);
  };
  /* One line at a time over the bar: the chat's own says what was saved. */
  var chatBaseSaved = showSaved;
  showSaved = function () {
    if (chat.shows && !session && !sh.open) { ui.savedWaits = false; return; }
    chatBaseSaved();
  };
  /* What only tells goes at the next tap elsewhere; what waits, or is on its way, stays. */
  document.addEventListener("pointerdown", function (e) {
    if (chat.shows && !ui.chat.classList.contains("stays") && e.composedPath().indexOf(ui.bar) < 0) chatLine(null);
  }, true);
  var chatBaseBegin = begin;
  begin = function (res) {
    chatBaseBegin(res);
    lineTools();
    lineMax(ASKHOOK && BOOT.ask && BOOT.ask.maxAskChars ? BOOT.ask.maxAskChars : SEND_MAX);
    line.wrap.hidden = dead;
    if (!chat.ready) lineBack();
    lineAim(null);
    chat.ready = true;
    chat.turns.forEach(function (t) {
      if (t.state !== "sending" || t.flying) return;
      if (CHATHOOK && !CHATHOOK.once) { t.tries = 0; t.waits = 0; chatPost(t); } else { t.state = "failed"; t.said = CHATHOOK ? CHAT_GONE : NETWORK; }
    });
    chatPaintBox();
    chatHere();
    window.setTimeout(chatIdle, 300);
  };
  var chatBaseIngest = ingest;
  ingest = function (res) {
    chatBaseIngest(res);
    lineTools();
    if (!chat.loaded) { chat.turns = chatLoad(); chat.loaded = true; }
    if (res.ask && Array.isArray(res.ask.thread)) chatIngest(res.ask.thread, res.ask.running);
    /* A message another device is sending is asked for here too, by its id: that gets its answer and sends nothing twice. */
    if (chat.ready && CHATHOOK && !CHATHOOK.once) {
      var theirs = chat.turns.filter(function (t) { return t.state === "sending" && !t.flying; });
      theirs.forEach(function (t) { t.tries = 0; t.waits = 0; chatPost(t); });
      chatPaintBox();
      if (theirs.length > 0) window.setTimeout(chatIdle, 0);
    }
  };

  var chatBaseCss = css;
  css = function () {
    return chatBaseCss() + "\n" + [
      "@media not all and " + PANEL_QUERY + "{dialog.sheet.chatting{max-height:85vh;max-height:85dvh}}",
      /* A very short room (a page at 400%, a phone on its side or with its keyboard up): the chat takes all of it. The box gives way and scrolls, with its row of buttons in view, so a message shows too. */
      "dialog.sheet.chatting.short{height:100vh;height:100dvh;max-height:100vh;max-height:100dvh}",
      "dialog.sheet.short .shead{padding-block:0;min-height:44px}",
      "dialog.sheet.chatting.short .sbody{flex:1 0 64px;padding-block:4px}",
      "dialog.sheet.chatting.short .askline{flex:0 1 auto;min-height:62px;overflow-y:auto;overscroll-behavior:contain;padding-block:0}",
      ".short .askline textarea{max-height:68px}",
      ".short .linerow{position:sticky;bottom:0;padding-block:6px;background:" + C.white + "}",
      ".short .linephotos li,.short .linephotos li[data-state=bad]{width:52px;height:52px;min-height:0}",
      ".short .linephotos img,.short .lineblank{width:50px;height:50px}",
      ".sbody:focus-visible{outline:3px solid " + C.acc + ";outline-offset:-3px}",
      ".startover{margin-left:auto;white-space:nowrap}",
      ".startover:not([hidden])+.sclose{margin-left:0}",
      ".chat{display:flex;flex-direction:column;justify-content:flex-end;min-height:100%}",
      ".turns{display:flex;flex-direction:column;gap:14px}",
      ".turn{display:flex;flex-direction:column;gap:8px}",
      ".chathello{margin:4px 0;color:" + C.muted + "}",
      ".me{align-self:flex-end;max-width:86%;padding:8px 14px;border-radius:16px 16px 4px 16px;background:" + C.soft + ";color:" + C.ink + ";overflow-wrap:anywhere}",
      ".me p{margin:0;white-space:pre-wrap}",
      ".them{align-self:stretch;overflow-wrap:anywhere}",
      ".them p{margin:0 0 6px}",
      ".them ul{margin:0 0 6px;padding-left:1.25rem}",
      ".them .sayback{margin:0}",
      ".them .sayfirst{outline:none}",
      ".them .sayfirst:focus-visible{outline:3px solid " + C.acc + ";outline-offset:2px;border-radius:8px}",
      ".them .choices{margin-top:8px}",
      ".them .asking{color:" + C.muted + "}",
      ".them .acts{margin:8px 0 6px}",
      ".them .acts button.primary{flex:1 1 100%;min-height:48px}",
      ".them .help{margin:0 0 4px}",
      ".lesser{display:flex;flex-wrap:wrap;gap:0 14px}",
      ".lesser .linkbtn{padding:8px 2px;font-size:.9375rem}",
      ".chatpics{display:flex;flex-wrap:wrap;gap:6px;margin:2px 0 6px}",
      ".chatpic{display:block;width:124px;height:124px;object-fit:cover;border-radius:10px;background:" + C.white + "}",
      ".chatname{display:inline-block;padding:4px 10px;border:1px solid " + C.edge + ";border-radius:10px;font-size:.9375rem}",
      ".chatfoot:not(:empty){margin-top:8px}",
      ".chatfoot .linkbtn{padding-inline:2px}",
      ".me .sampletag{margin:4px 0 0}",
      "button.samplechip .sampletag{margin:2px 0 0 2px}",
      ".chatline:empty{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);border:0}",
      ".chatline p{flex:1 1 10rem;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}"
    ].join("\n");
  };
`;

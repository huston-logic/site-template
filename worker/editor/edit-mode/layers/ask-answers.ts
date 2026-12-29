// The screens of what comes back from an ask (build 13, pull request 5; docs/EDITING.md, "The ask box"): what will change, said
// back with Do it (or the one blank, a time, with its chips), a question with its answers on chips, and the parts no step could
// do, with the one way to a person. Also the show-what-changed tour of an ask. Not a marker layer: the ask box's script starts with
// it (../ask-script.ts), and the demo puts it in even with its ask off, for its sample answers (../try-it/editor-js.ts).
// Every node is built with textContent; the AI's words are never markup and never a button's name, apart from the answers to its
// own question, which are plain text on a chip.
// Same rules as script.ts: plain ES2020, no backticks or dollar-brace, nodes only through createElement and textContent.

export const ASK_ANSWERS_SCRIPT = String.raw`  /* ---------- what comes back from an ask (build 13) ---------- */

  /* A list of plain lines. A bulk price ask's last line (for 10 or more prices) stands out as a warning and is announced once. */
  function askList(host, lines, id) {
    var ul = el("ul", "");
    if (id) ul.id = id;
    var warning = null;
    (lines || []).forEach(function (text) {
      if (String(text).indexOf("That's a lot of prices.") === 0) warning = text;
      else ul.appendChild(el("li", "", text));
    });
    host.appendChild(ul);
    if (warning) {
      var warn = el("div", "warnbox");
      warn.appendChild(icon("warn"));
      warn.appendChild(el("p", "", warning));
      host.appendChild(warn);
      /* A live region inserted already holding text is skipped, so the warning is spoken once through the editor's own announcer. */
      setTimeout(function () { announce(warning); }, 0);
    }
    return ul;
  }
  /* Focus on an answer's heading, brought to the top of the sheet so what is asked under it is on the screen; with something said above it, that comes to the top. */
  function askFocus(head, top) {
    head.focus({ preventScroll: true });
    /* The sheet's own scroller, by hand: scrollIntoView would move the sheet too, and its title with it. The 10 px are the focus outline's. */
    sh.body.scrollTop += (top || head).getBoundingClientRect().top - sh.body.getBoundingClientRect().top - 10;
  }
  /* The heading of an answer: focus moves to it, and that is what says it. */
  function askHead(host, text, describedby) {
    var head = el("p", "sayhead", text);
    head.setAttribute("tabindex", "-1");
    if (describedby) head.setAttribute("aria-describedby", describedby);
    host.appendChild(head);
    return head;
  }
  /* The one missing detail, a time, asked where Do it would be: a chip does everything, or a time typed in the box. */
  function askBlank(host, blank, act) {
    var q = el("p", "blankq", blank.question);
    q.id = "hl-ask-blank";
    host.appendChild(q);
    var chips = el("div", "chips four");
    chips.setAttribute("role", "group");
    chips.setAttribute("aria-labelledby", q.id);
    (blank.choices || []).forEach(function (time) {
      var chip = button(HLSteps.chipTime(time), "chip", function () { act(time, chip); });
      chip.setAttribute("data-act", "time-" + time);
      chips.appendChild(chip);
    });
    host.appendChild(chips);
    var box = el("input", "");
    box.id = "hl-ask-time";
    box.setAttribute("type", "time");
    var lab = el("label", "fld", "Or type a time");
    lab.setAttribute("for", box.id);
    var err = errLine();
    var use = button("Use this time", "", function () {
      var none = !/^\d\d:\d\d/.test(box.value);
      boxErr(box, err, none ? "Pick a time first." : "");
      if (none) return;
      act(box.value.slice(0, 5), use);
    });
    box.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); use.click(); } });
    box.addEventListener("input", function () { if (err.textContent) boxErr(box, err, ""); });
    [lab, box, err, use].forEach(function (n) { host.appendChild(n); });
  }
  /* A held ask, said back. on: { act(answer or null, control), change(), cancel() }. */
  function askHeldDraw(host, res, on) {
    clear(host);
    var head = askHead(host, "Here is what will change:", res.blank ? "hl-ask-lines hl-ask-blank" : "hl-ask-lines");
    askList(host, res.lines, "hl-ask-lines");
    if (res.left && res.left.length) {
      var rest = HLSteps.leftView(res.left, false);
      rest.notes.forEach(function (note) { host.appendChild(el("p", "", note)); });
      if (rest.head) {
        host.appendChild(el("p", "", rest.head));
        askList(host, rest.parts);
      }
    }
    var row = el("div", "acts");
    if (res.blank) askBlank(host, res.blank, on.act);
    else {
      var go = button("Do it", "primary", function () { on.act(null, go); });
      go.setAttribute("data-act", "ask-do");
      row.appendChild(go);
    }
    row.appendChild(button("Change my ask", "", on.change));
    row.appendChild(button("Cancel", "", on.cancel));
    host.appendChild(row);
    return head;
  }
  /* A question back with answers to tap. */
  function askChoicesDraw(host, question, choices, pick) {
    clear(host);
    var head = askHead(host, question, "");
    head.id = "hl-ask-question";
    var group = el("div", "choices");
    group.setAttribute("role", "group");
    group.setAttribute("aria-labelledby", head.id);
    choices.forEach(function (words1) { group.appendChild(button(words1, "chip", function () { pick(words1); })); });
    host.appendChild(group);
    return head;
  }
  /* A photo that needs its description before anything is made: the question where Do it would be, with a box for the words.
     on: { act(words, control), change(), cancel() }. */
  function askWordsDraw(host, question, on) {
    clear(host);
    var head = askHead(host, question, "");
    head.id = "hl-ask-question";
    var box = el("textarea", "");
    box.id = "hl-ask-words";
    box.setAttribute("rows", "2");
    box.setAttribute("maxlength", "200");
    box.setAttribute("aria-describedby", head.id);
    var lab = el("label", "fld", "Your answer");
    lab.setAttribute("for", box.id);
    var err = errLine();
    var use = button("Use these words", "primary", function () {
      var none = box.value.trim() === "";
      boxErr(box, err, none ? "Say what the photo shows first." : "");
      if (none) return;
      on.act(box.value.trim(), use);
    });
    box.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); use.click(); } });
    box.addEventListener("input", function () { if (err.textContent) boxErr(box, err, ""); });
    var row = el("div", "acts");
    row.appendChild(use);
    row.appendChild(button("Change my ask", "", on.change));
    row.appendChild(button("Cancel", "", on.cancel));
    [lab, box, err, row].forEach(function (n) { host.appendChild(n); });
    return head;
  }
  /* The parts no step could do. on: { said: what did change, note, offer: the offer to build it (or null), started(), send(words), done() or null }.
     HLSteps.leftView decides the buttons: one way to a person, and the offer to build it before that where a part needs building. */
  function askLeftDraw(host, res, on) {
    clear(host);
    /* What did change is read out first, with the heading that focus goes to. */
    var first = on.said ? "hl-ask-said" : "";
    if (on.said) host.appendChild(el("p", "", on.said)).id = first;
    var left = res.left && res.left.length ? res.left : [{ what: res.message || "That could not be done", kind: "person" }];
    var view = HLSteps.leftView(left, !!(res.bigBuild && on.offer));
    /* What the owner does here is said as it comes; only what nobody here can do gets the heading and a button. */
    var head = view.head ? null : askHead(host, view.notes[0] || "", first);
    view.notes.slice(head ? 1 : 0).forEach(function (note) { host.appendChild(el("p", "", note)); });
    if (view.head) {
      head = askHead(host, view.head, (first + " hl-ask-left").trim());
      askList(host, view.parts, "hl-ask-left");
    }
    if (on.note) host.appendChild(el("p", "", on.note));
    if (view.person) {
      var person = personButton("primary", function () { on.send(view.words); });
      if (view.build) {
        person.className = "";
        host.appendChild(on.offer(res.bigBuild, person, on.started));
      } else {
        var box = el("div", "personbox");
        var help = el("p", "help", PERSON_LINE);
        help.id = "hl-ask-person";
        person.setAttribute("aria-describedby", help.id);
        box.appendChild(person);
        box.appendChild(help);
        host.appendChild(box);
      }
    }
    if (on.done) {
      var acts = el("div", "acts");
      acts.appendChild(button("Done", "", on.done));
      host.appendChild(acts);
    }
    return head;
  }

  /* Where an ask's changes are, in order, for the show-what-changed tour (build 10, A1): the answer names them; a small ask's words are on this page. */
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
  /* What an ask brought besides its changes: the part left for a person, kept with the tour as data. */
  function askExtra(res) {
    return res.hustonPart ? { choices: "huston", events: !!res.addedEvents, part: res.hustonPart } : null;
  }
  /* The ask's changes shown one by one: scroll to the first and outline it, change, then the note. */
  function askTour(res, then) {
    var targets = askTargets(res);
    if (targets.length === 0) { askRefresh(then); return; }
    /* An announcement that took another one's place says so on its own stop, or on the first where it has none. */
    var was = hrShowing();
    var replaced = function () {
      var line1 = HLSteps.replacedLine(was, hrShowing().text, hrToday());
      if (line1) (targets.filter(function (t) { return /^settings:notice\//.test(String(t.pointer)); })[0] || targets[0]).also = line1;
    };
    tourPlay(targets, function () { return new Promise(function (resolve) { askRefresh(function () { replaced(); resolve(); }); }); }, askExtra(res)).then(function () { if (then) then(); });
  }
  /* After the draft changed, or the last ask was dropped: read it again and paint the page, words and sections. */
  function askRefresh(then) {
    if (showBefore) toggleBefore();
    loadPieces().then(refresh).then(function () { if (then) then(); }).catch(function (err) { failed(err); });
  }

  var answersBaseCss = css;
  css = function () {
    return answersBaseCss() + "\n" + [
      ".sayback .blankq{font-weight:600}",
      ".sayback .chips,.sayback .choices{margin:0 0 8px}",
      ".sayback input[type=time],.sayback textarea{display:block;width:100%;margin:0 0 8px}",
      ".sampletag{display:inline-block;margin-left:8px;padding:0 8px;border:1px solid currentColor;border-radius:999px;font-size:.8125rem;line-height:1.5}",
      ".sayback .personbox button,.sayback>button{margin:0 0 8px}"
    ].join("\n");
  };

`;

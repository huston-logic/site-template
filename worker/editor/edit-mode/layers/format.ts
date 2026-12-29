// The Format layer of the owner's editor (build 13, pull request 3; design section 7), put in at /*HL_FORMAT*/: the words as they will
// look, the Format button and its one row (only what the tapped field allows), the row beside a selection made with a mouse, the
// shortcuts, and the model behind them. The page file keeps marks in plain words (src/lib/marks.ts, in the script as HLMarks); the
// typing areas show them as elements, and one reader turns those back. Every node is built here, never from HTML.
// Runs inside the editor's own function (script.ts); the demo has a twin in ../try-it/layers/.
// Same rules as script.ts: plain ES2020, no backticks or dollar-brace, nodes only through createElement and textContent.
export const FORMAT_SCRIPT = String.raw`
  /* ---------- the words as they will look ---------- */

  var FM_NAMES = { bold: "Bold", italic: "Italic", link: "Link", accent: "Accent", list: "List", newline: "New line" };
  var FM_LETTER = { bold: "b", italic: "i", accent: "a" };
  var FM_INLINE = ["bold", "italic", "link", "accent"];
  var FM_NONE = { bold: "Select the words you want to make bold.", italic: "Select the words you want in italic.", accent: "Select the words you want in the accent style.", link: "Select the words you want to link." };

  function marksOf(field) { return (field && field.format) || []; }
  function allows(slot, mark) { return !!slot && marksOf(slot.field).indexOf(mark) >= 0; }
  /* A node whose words may run over lines says so, so every drawing of it (the page, a measuring copy, a typing area) reads new lines and lists alike. */
  function formatBox(node, field) {
    if (marksOf(field).indexOf("newline") < 0) return;
    node.setAttribute("data-hl-long", "");
  }
  function longText(node) { return node.hasAttribute("data-hl-long"); }

  function fmToken(parent, t) {
    if (t.kind === "bold") parent.appendChild(el("strong", "", t.value));
    else if (t.kind === "italic") parent.appendChild(el("em", "", t.value));
    else if (t.kind === "accent") parent.appendChild(el("span", "hl-accent", t.value));
    else if (t.kind === "link") {
      /* The tokenizer makes a link only of a safe address. The address as written is kept beside it, to be read back. */
      var a = document.createElement("a");
      a.setAttribute("data-hl-href", t.href);
      if (t.href !== "@booking") a.setAttribute("href", t.href);
      if (/^https:/i.test(t.href)) { a.setAttribute("target", "_blank"); a.setAttribute("rel", "noopener noreferrer"); }
      a.style.textDecorationLine = "underline";
      t.children.forEach(function (child) { fmToken(a, child); });
      parent.appendChild(a);
    } else parent.appendChild(document.createTextNode(t.value));
  }
  function fmInline(parent, line) {
    HLMarks.tokenize(String(line), FM_INLINE).forEach(function (t) { fmToken(parent, t); });
  }
  function fmItem(line) { return line.indexOf("- ") === 0; }
  /* Paragraphs and lists side by side, as the site draws them. An empty line is the gap before the next one; an empty line being typed is a paragraph of its own. */
  function fmBlocks(node, lines) {
    var p = null;
    var list = null;
    var gap = false;
    var opened = function (tag) {
      var block = el(tag, tag === "ul" ? "hl-list" : "");
      if (gap) block.setAttribute("data-hl-gap", "");
      gap = false;
      node.appendChild(block);
      return block;
    };
    lines.forEach(function (line, i) {
      if (fmItem(line)) {
        if (!list || gap) list = opened("ul");
        p = null;
        var li = el("li", "");
        fmInline(li, line.slice(2));
        list.appendChild(li);
      } else if (line === "" && i > 0 && i < lines.length - 1 && !gap) {
        gap = true;
      } else {
        list = null;
        if (!p || gap) p = opened("p");
        else p.appendChild(document.createElement("br"));
        fmInline(p, line);
      }
    });
    /* An empty paragraph or item, or one ending in a new line, needs a last break for the caret to stand on. */
    Array.prototype.forEach.call(node.querySelectorAll("p,li"), function (block) {
      if (!block.lastChild || block.lastChild.nodeName === "BR") block.appendChild(document.createElement("br"));
    });
  }
  function renderText(node, raw) {
    clear(node);
    var text = String(raw);
    var rich = false;
    if (!longText(node)) fmInline(node, text);
    else {
      var lines = text.split("\n");
      rich = text.indexOf("\n\n") >= 0 || lines.some(fmItem);
      if (rich) fmBlocks(node, lines);
      else {
        lines.forEach(function (line, i) {
          if (i > 0) node.appendChild(document.createElement("br"));
          fmInline(node, line);
        });
        if (lines.length > 1 && lines[lines.length - 1] === "") node.appendChild(document.createElement("br"));
      }
    }
    if (node.hlRich === undefined) node.hlRich = node.classList.contains("hl-rich");
    if (node.classList.contains("hl-rich") !== rich) node.classList.toggle("hl-rich", rich);
  }
  var fmRestore = restoreText;
  restoreText = function (slot) {
    fmRestore(slot);
    if (slot.node.hlRich !== undefined && slot.node.classList.contains("hl-rich") !== slot.node.hlRich) slot.node.classList.toggle("hl-rich", slot.node.hlRich);
  };

  /* ---------- reading what was typed: lines of letters, each with its mark, its link and its place ---------- */

  function fmLastBreak(br) {
    for (var n = br.nextSibling; n; n = n.nextSibling) if (n.nodeType !== 3 || n.nodeValue !== "") return false;
    return true;
  }
  function fmRead(node) {
    var lines = [];
    var line = null;
    var started = false;
    var broke = false;
    var open = function (list, start) {
      line = { list: list, cells: [], start: start };
      lines.push(line);
    };
    open(false, [node, 0]);
    var walk = function (n, mark, href) {
      var i = 0;
      for (var c = n.firstChild; c; c = c.nextSibling, i++) {
        if (c.nodeType === 3) {
          var s = c.nodeValue;
          if (s === "") continue;
          if (broke) { open(false, [n, i]); broke = false; }
          started = true;
          for (var j = 0; j < s.length; j++) {
            var ch = s.charAt(j);
            line.cells.push({ ch: ch === "\u00a0" || ch === "\n" || ch === "\r" ? " " : ch, m: mark, h: href, before: [c, j], after: [c, j + 1] });
          }
          continue;
        }
        if (c.nodeType !== 1) continue;
        var tag = c.tagName;
        if (tag === "BR") {
          if (broke) { open(false, [n, i]); broke = false; }
          started = true;
          /* The last break of a box only holds the caret's place. */
          if (!fmLastBreak(c)) open(line.list, [n, i + 1]);
        } else if (tag === "UL" || tag === "OL") {
          if (c.hasAttribute("data-hl-gap") && started) open(false, [c, 0]);
          walk(c, mark, href);
          broke = true;
        } else if (/^(P|DIV|LI|H[1-6])$/.test(tag)) {
          if (c.hasAttribute("data-hl-gap") && started) open(false, [c, 0]);
          if (started) open(tag === "LI", [c, 0]);
          else { line.list = tag === "LI"; line.start = [c, 0]; }
          started = true;
          broke = false;
          walk(c, mark, href);
          broke = true;
        } else {
          var weight = c.style ? c.style.fontWeight : "";
          var m = mark;
          if (tag === "STRONG" || tag === "B" || weight === "bold" || /^[6-9]00$/.test(weight)) m = "b";
          else if (tag === "EM" || tag === "I" || (c.style && c.style.fontStyle === "italic")) m = "i";
          else if (c.classList.contains("hl-accent")) m = "a";
          var h = tag === "A" ? c.getAttribute("data-hl-href") || c.getAttribute("href") || href : href;
          walk(c, m, h);
        }
      }
    };
    walk(node, "", null);
    return lines;
  }
  function fmWrap(cells) {
    var out = "";
    var i = 0;
    while (i < cells.length) {
      var j = i;
      while (j < cells.length && cells[j].m === cells[i].m) j++;
      var run = cells.slice(i, j).map(function (c) { return c.ch; }).join("");
      var m = cells[i].m;
      if (!m || run.trim() === "") out += run;
      else if (m === "b") out += "**" + run + "**";
      else {
        /* A single star or == needs words right against it, so the spaces stand outside. */
        var lead = run.slice(0, run.length - run.trimStart().length);
        var tail = run.slice(run.trimEnd().length);
        var d = m === "i" ? "*" : "==";
        out += lead + d + run.trim() + d + tail;
      }
      i = j;
    }
    return out;
  }
  function fmLine(cells) {
    var out = "";
    var i = 0;
    while (i < cells.length) {
      var j = i;
      while (j < cells.length && cells[j].h === cells[i].h) j++;
      var part = cells.slice(i, j);
      var h = cells[i].h;
      if (!h) out += fmWrap(part);
      else {
        var words3 = fmWrap(part);
        out += words3.trim() === "" ? words3 : words3.slice(0, words3.length - words3.trimStart().length) + "[" + words3.trim() + "](" + h + ")" + words3.slice(words3.trimEnd().length);
      }
      i = j;
    }
    return out;
  }
  function fmRaw(lines, long) {
    if (!long) return lines.map(function (l) { return fmLine(l.cells); }).join(" ");
    return lines.map(function (l) { return (l.list ? "- " : "") + fmLine(l.cells); }).join("\n");
  }
  /* What a typing area holds, as the page file stores it. */
  function readRaw(node) {
    return fmRaw(fmRead(node), longText(node));
  }
  /* The words to keep: an item left empty at the end of a list goes, and so do new lines at the two ends. */
  function fmClean(raw) {
    return String(raw).split("\n").filter(function (l) { return !/^- *$/.test(l); }).join("\n").replace(/\n{3,}/g, "\n\n").replace(/^\n+|\n+$/g, "");
  }

  /* ---------- places in the words: offsets count the letters and the new lines, never the marks ---------- */

  function fmOffset(lines, container, offset) {
    var here = document.createRange();
    here.setStart(container, offset);
    here.collapse(true);
    var passed = function (p) { return here.comparePoint(p[0], p[1]) <= 0; };
    var count = 0;
    lines.forEach(function (l, i) {
      if (i > 0 && passed(l.start)) count += 1;
      l.cells.forEach(function (c) { if (passed(c.after)) count += 1; });
    });
    return count;
  }
  function offsets(node) {
    var r = selRange(node);
    if (!r) return null;
    var lines = fmRead(node);
    return { start: fmOffset(lines, r.startContainer, r.startOffset), end: fmOffset(lines, r.endContainer, r.endOffset) };
  }
  function fmPoint(lines, k) {
    var base = 0;
    for (var i = 0; i < lines.length; i++) {
      var cells = lines[i].cells;
      if (k <= base + cells.length || i === lines.length - 1) {
        var col = Math.max(0, Math.min(k - base, cells.length));
        /* After the letter before it, so typing at the end of bold words stays bold. */
        return col > 0 ? cells[col - 1].after : cells.length > 0 ? cells[0].before : lines[i].start;
      }
      base += cells.length + 1;
    }
    return null;
  }
  function setOffsets(node, start, end) {
    var sel = window.getSelection();
    if (!sel) return;
    var lines = fmRead(node);
    var a = fmPoint(lines, start);
    var b = fmPoint(lines, end);
    if (a && b) sel.setBaseAndExtent(a[0], a[1], b[0], b[1]);
  }
  function fmFlat(lines) {
    var flat = [];
    lines.forEach(function (l, i) {
      if (i > 0) flat.push({ ch: "\n", nl: true, line: i });
      l.cells.forEach(function (c) { c.line = i; flat.push(c); });
    });
    return flat;
  }
  /* The word at a place, without the full stop or comma after it. */
  function fmWord(flat, k) {
    var a = k;
    var b = k;
    while (a > 0 && !/\s/.test(flat[a - 1].ch)) a--;
    while (b < flat.length && !/\s/.test(flat[b].ch)) b++;
    var end = b;
    while (end > a && /[.,;:!?]/.test(flat[end - 1].ch)) end--;
    return { a: a, b: end > a ? end : b };
  }
  /* The words as one run of letters (a new line is one), with the chosen range: the selection, else the word at the caret. */
  function fmPick(node, sel) {
    var lines = fmRead(node);
    var flat = fmFlat(lines);
    var o = offsets(node) || sel || { start: flat.length, end: flat.length };
    var a = Math.min(o.start, o.end);
    var b = Math.max(o.start, o.end);
    var caret = a === b;
    if (caret) {
      var at = fmWord(flat, a);
      a = at.a;
      b = at.b;
    }
    return { lines: lines, flat: flat, a: a, b: b, caret: caret, at: o.start };
  }
  function fmSignature(lines) {
    return lines.map(function (l) {
      return (l.list ? "-" : "") + l.cells.map(function (c) { return c.ch + (/\s/.test(c.ch) ? "" : c.m + (c.h || "")); }).join("\u0001");
    }).join("\n");
  }
  /* The words these lines are written as, or null when the marks would not read back as meant (stars among the words, say). */
  function fmWritten(node, lines) {
    var raw = fmRaw(lines, longText(node));
    var box = el("div", "");
    if (longText(node)) box.setAttribute("data-hl-long", "");
    renderText(box, raw);
    return fmSignature(fmRead(box)) === fmSignature(lines) ? raw : null;
  }
  /* Why the words in a typing area would show their marks to a visitor (bold and italic with no space between, a star among bold words), or "".
     Stars typed as marks only make the words shorter, so they pass. */
  function fmLeak(node) {
    var lines = fmRead(node);
    var letters = lines.reduce(function (n, l) { return n + l.cells.length; }, lines.length - 1);
    if (HLMarks.plainText(fmRaw(lines, longText(node))).length <= letters) return "";
    var holds = function (test) { return lines.some(function (l) { return l.cells.some(test); }); };
    if (holds(function (c) { return c.h && /[\[\]]/.test(c.ch); })) return "Take the square brackets out of the linked words, then press Done.";
    if (holds(function (c) { return c.m === "a" && (c.h || c.ch === "="); })) return "Turn Accent off for the words with a link or an equals sign, then press Done.";
    return "Put a space between the bold and italic words, or take the star out of them, then press Done.";
  }
  function fmShow(node, raw, a, b) {
    renderText(node, raw);
    node.focus({ preventScroll: true });
    setOffsets(node, a, b);
  }

  /* ---------- on a touch screen: words are picked by tapping them ---------- */

  /* A finger cannot see where the caret stands, and dragging over words is hard. While Format is open, a tap in the box picks that word
     and a second tap picks everything from the first word to that one. s.pick: { a, b: what is picked (b is 0 for nothing), first: the
     word the run goes from, many: more than one word }. s.placed: the owner put the caret somewhere before that, by a tap, a key, typing or their phone's own cursor. */
  var FM_TAP = "Tap a word. For more than one, tap the first, then the last.";
  /* Said, not shown: a screen reader's reading keys and a phone keyboard's cursor put the caret in a word without a tap. */
  var FM_TAP_SAID = FM_TAP + " Or move the cursor into a word.";
  function fmPickLine(text, quiet) {
    var s = session;
    if (!s.pickLine) {
      s.pickLine = el("p", "snote pickline");
      s.lim.count.parentNode.insertBefore(s.pickLine, s.lim.count.nextSibling);
    }
    if (s.pickLine.textContent !== text) {
      s.pickLine.textContent = text;
      s.measure = true;
      cardPlace();
    }
    if (!quiet) announce(text === FM_TAP ? FM_TAP_SAID : text);
  }
  function fmPickedWords(node, a, b) {
    var said = fmFlat(fmRead(node)).slice(a, b).map(function (c) { return c.ch; }).join("").replace(/\s+/g, " ").trim();
    return "Picked: \u201c" + cutWords(said, 60) + "\u201d";
  }
  function fmPickStart() {
    var s = session;
    if (!s || !s.card) return;
    var o = offsets(wordsNode());
    s.pick = { a: 0, b: 0, first: null, many: false };
    if (o && o.start !== o.end) {
      s.pick.a = Math.min(o.start, o.end);
      s.pick.b = Math.max(o.start, o.end);
      fmPickLine(fmPickedWords(wordsNode(), s.pick.a, s.pick.b));
    } else fmPickLine(FM_TAP);
  }
  function fmPickEnd() {
    var s = session;
    if (!s || !s.pick) return;
    s.pick = null;
    if (s.pickLine) { s.pickLine.remove(); s.pickLine = null; s.measure = true; cardPlace(); }
  }
  /* Nothing is chosen and the caret is where the card put it: a mark would land on a word the owner never named. */
  function fmUnpicked() {
    var s = session;
    if (!s.card || s.placed) return false;
    var o = offsets(wordsNode()) || s.sel;
    return !o || o.start === o.end;
  }
  /* The letter under a finger, by where the letters are drawn; -1 where there is none. */
  function fmLetterAt(flat, x, y) {
    var r = document.createRange();
    var near = -1;
    var best = 24;
    flat.forEach(function (c, i) {
      if (c.nl) return;
      r.setStart(c.before[0], c.before[1]);
      r.setEnd(c.after[0], c.after[1]);
      Array.prototype.forEach.call(r.getClientRects(), function (box) {
        if (y < box.top - 4 || y > box.bottom + 4) return;
        var away = x < box.left ? box.left - x : x > box.right ? x - box.right : 0;
        if (away < best && !/\s/.test(c.ch)) { best = away; near = i; }
      });
    });
    return near;
  }
  function fmTap(e) {
    var s = session;
    if (!s || !s.card || s.saving) return;
    var node = wordsNode();
    if (!node.contains(e.target)) return;
    if (!s.pick) { s.placed = true; return; }
    var flat = fmFlat(fmRead(node));
    var k = fmLetterAt(flat, e.clientX, e.clientY);
    if (k < 0) {
      var o = offsets(node);
      k = o ? o.start : -1;
    }
    var w = k < 0 ? null : fmWord(flat, k);
    if (!w || w.a === w.b) return;
    var p = s.pick;
    var inside = w.a >= p.a && w.b <= p.b;
    var from = p.first && !(p.many && inside) ? p.first : w;
    p.first = from;
    p.a = Math.min(from.a, w.a);
    p.b = Math.max(from.b, w.b);
    p.many = from !== w && (p.a < from.a || p.b > from.b);
    s.err.textContent = "";
    node.focus({ preventScroll: true });
    setOffsets(node, p.a, p.b);
    s.sel = offsets(node) || s.sel;
    fmPickLine(fmPickedWords(node, p.a, p.b));
    fmPressed();
  }
  /* A caret put in a word with no tap and no key. The card itself puts it at the end, and a tap has its own answer (fmTap). */
  function fmMoved(o) {
    var s = session;
    if (!s.card || o.start !== o.end || Date.now() - (s.touched || 0) < 700) return;
    var node = wordsNode();
    if (!s.placed && (o.start === 0 || o.start >= fmFlat(fmRead(node)).length)) return;
    s.placed = true;
    if (!s.pick) return;
    var at = fmPick(node, o);
    s.pick = { a: at.a, b: at.b, first: null, many: false };
    var said = fmPickedWords(node, at.a, at.b);
    fmPickLine(at.b > at.a ? said : FM_TAP, true);
  }
  /* Typing, and moving with the keys, is the owner's own place in the words. */
  function fmPlaced(typed) {
    if (!session || !session.card) return;
    session.placed = true;
    if (typed) fmPickEnd();
  }
  function fmWatch(card) {
    if (card.hlPicks) return;
    card.hlPicks = true;
    card.addEventListener("pointerdown", function (e) { if (session && session.card === card && wordsNode().contains(e.target)) session.touched = Date.now(); });
    card.addEventListener("click", fmTap);
    card.addEventListener("input", function (e) { if (session && session.card === card && wordsNode().contains(e.target)) fmPlaced(true); });
    card.addEventListener("keydown", function (e) { if (/^(Arrow|Home$|End$|Page)/.test(String(e.key)) && session && session.card === card && wordsNode().contains(e.target)) fmPlaced(false); });
  }
  /* A selection made any other way (a long press, a drag, the keys) is what is picked. */
  function fmPickFollow(o) {
    var p = session.pick;
    if (!p || o.start === o.end) return;
    var a = Math.min(o.start, o.end);
    var b = Math.max(o.start, o.end);
    if (a === p.a && b === p.b) return;
    session.pick = { a: a, b: b, first: null, many: false };
    fmPickLine(fmPickedWords(wordsNode(), a, b), true);
  }

  /* ---------- the changes ---------- */

  function fmToggle(node, sel, kind) {
    var got = fmPick(node, sel);
    var m = FM_LETTER[kind];
    var cells = got.flat.slice(got.a, got.b).filter(function (c) { return !c.nl && !(kind === "accent" && c.h); });
    if (cells.length === 0 || cells.every(function (c) { return /\s/.test(c.ch); })) return { err: FM_NONE[kind] };
    var all = cells.every(function (c) { return c.m === m || /\s/.test(c.ch); });
    cells.forEach(function (c) { c.m = all ? "" : m; });
    var raw = fmWritten(node, got.lines);
    if (raw === null) return { err: FM_NAMES[kind] + " can't go on those words." };
    fmShow(node, raw, got.a, got.b);
    return { said: FM_NAMES[kind] + (all ? " off." : " on.") };
  }
  /* The lines the selection touches, or the caret's line. */
  function fmLines(got) {
    var at = function (k) { var n = 0; for (var i = 0; i < k; i++) if (got.flat[i].nl) n++; return n; };
    var from = at(got.caret ? got.at : got.a);
    var to = got.caret ? from : at(Math.max(got.a, got.b - 1));
    var touched = got.lines.slice(from, to + 1);
    var worded = touched.filter(function (l) { return l.cells.length > 0; });
    return worded.length > 0 ? worded : touched;
  }
  function fmList(node, sel) {
    var got = fmPick(node, sel);
    var o = offsets(node) || sel || { start: got.at, end: got.at };
    var lines = fmLines(got);
    var all = lines.every(function (l) { return l.list; });
    lines.forEach(function (l) { l.list = !all; });
    fmShow(node, fmRaw(got.lines, true), o.start, o.end);
    return { said: all ? "List off." : "List on." };
  }
  /* Puts text in place of the selection. A long text keeps its new lines; any other line takes them as spaces. */
  function fmInsert(node, sel, text) {
    var long = longText(node);
    var lines = fmRead(node);
    var o = offsets(node) || sel || { start: 1e9, end: 1e9 };
    var flat = [];
    lines.forEach(function (l, i) {
      if (i > 0) flat.push({ ch: "\n", nl: true, list: l.list });
      l.cells.forEach(function (c) { flat.push(c); });
    });
    var a = Math.max(0, Math.min(o.start, o.end, flat.length));
    var b = Math.max(a, Math.min(Math.max(o.start, o.end), flat.length));
    var list = lines.length > 0 && lines[0].list;
    for (var i = 0; i < a; i++) if (flat[i].nl) list = flat[i].list;
    var before = a > 0 && !flat[a - 1].nl ? flat[a - 1] : null;
    var after = b < flat.length && !flat[b].nl ? flat[b] : null;
    /* Typed inside a run it takes the run's mark; a link is only carried on inside its own words. */
    var mark = before ? before.m : "";
    var link = before && after && before.h === after.h ? before.h : null;
    var put = Array.from(String(text)).join("").split("").map(function (ch) {
      return ch === "\n" ? { ch: "\n", nl: true, list: list } : { ch: ch, m: mark, h: link };
    });
    var all = flat.slice(0, a).concat(put, flat.slice(b));
    var out = [{ list: lines.length > 0 && lines[0].list, cells: [] }];
    all.forEach(function (c) {
      if (c.nl) out.push({ list: c.list, cells: [] });
      else out[out.length - 1].cells.push(c);
    });
    fmShow(node, fmRaw(out, long), a + put.length, a + put.length);
  }
  function insertPlain(node, text) {
    var clean = String(text).replace(/\r\n?|[\u2028\u2029]/g, "\n");
    fmPlaced(true);
    clean = longText(node) ? clean.replace(/[^\S\n]+/g, " ") : clean.replace(/\s+/g, " ");
    fmInsert(node, session && session.sel, clean.slice(0, PASTE_MAX));
  }
  /* Enter: a new line, or the next item of a list; on an empty item the list ends. */
  function fmBreak(node, sel) {
    var got = fmPick(node, sel);
    var row = 0;
    for (var i = 0; i < got.at && i < got.flat.length; i++) if (got.flat[i].nl) row++;
    var o = offsets(node) || sel || { start: got.at, end: got.at };
    if (o.start === o.end && got.lines[row].list && got.lines[row].cells.length === 0) {
      got.lines[row].list = false;
      fmShow(node, fmRaw(got.lines, true), o.start, o.start);
    } else fmInsert(node, sel, "\n");
    return { said: "New line." };
  }

  /* ---------- a link in words: the address comes from Where it goes ---------- */

  /* The one way from words to the Where it goes screen (layers/buttons.ts, whereView): o is { now, sub, save(dest, tell, control), off(tell, control) }. */
  function askWhere(ctx, o) {
    openSheet(Object.assign({}, ctx, { words: o }), "goes");
  }
  /* The words are saved first, as for a button; then the address is picked, and the words saved again with it. */
  function fmLink() {
    var s = session;
    var node = wordsNode();
    var got = fmPick(node, s.sel);
    var a = got.a;
    var b = got.b;
    var at = a < got.flat.length ? got.flat[a].h : null;
    /* The caret in a link means the whole link. */
    if (got.caret && at) {
      while (a > 0 && got.flat[a - 1].h === at) a--;
      while (b < got.flat.length && got.flat[b].h === at) b++;
    }
    var picked = got.flat.slice(a, b).map(function (c) { return c.ch; }).join("");
    var tell = function (text) { if (s.card) s.err.textContent = text; else toolbarError(text); };
    if (picked.indexOf("\n") >= 0) { tell("Pick words on one line to link."); return; }
    var words4 = picked.trim().replace(/ {2,}/g, " ");
    if (words4 === "") { tell(FM_NONE.link); return; }
    var whole = got.flat.map(function (c) { return c.ch; }).join("");
    var nth = whole.slice(0, a).replace(/ {2,}/g, " ").split(words4).length - 1;
    var now = got.flat.slice(a, b).every(function (c) { return c.h === at; }) ? at || "" : "";
    var slot = s.slot;
    var ctx = s.ctx || ctxFor(slot.node);
    var next = function () {
      if (!ctx) return;
      askWhere(ctx, {
        now: now,
        sub: "\u201c" + cutWords(words4, 48) + "\u201d",
        save: function (dest, tell2, control) { fmPickAddress(slot, words4, nth, dest, tell2, control); },
        off: function (tell2, control) { fmPickAddress(slot, words4, nth, null, tell2, control); }
      });
    };
    if (s.card) cardDone(next);
    else finishEdit(true, next);
  }
  /* dest is a place from Where it goes, or null to take the link off. A section has no address of its own until the Worker gives it one,
     so the words carry a stand-in for it (src/edit-mode/spots.ts) and come back with the real one. */
  function fmPickAddress(slot, words4, nth, dest, tell2, control) {
    if (control && control.getAttribute("aria-disabled") === "true") return;
    var href = dest === null ? "" : dest.spot ? dest.spot.page + "#" + HLSpots.NEW_SPOT : dest.href;
    var box = el("div", "");
    formatBox(box, slot.field);
    renderText(box, visible(slot, shown(slot)));
    var lines = fmRead(box);
    var found = null;
    var seen = 0;
    lines.some(function (l) {
      var text = l.cells.map(function (c) { return c.ch; }).join("");
      for (var k = text.indexOf(words4); k >= 0; k = text.indexOf(words4, k + words4.length)) {
        if (seen++ === nth) { found = l.cells.slice(k, k + words4.length); return true; }
      }
      return false;
    });
    var fail = function (message) { if (control) control.removeAttribute("aria-disabled"); tell2(message); };
    if (!found) { fail("Those words have changed. Close this and pick them again."); return; }
    found.forEach(function (c) {
      c.h = href || null;
      if (href && c.m === "a") c.m = "";
    });
    var raw = fmWritten(box, lines);
    if (raw === null) { fail("A link can't go on those words with that address."); return; }
    if (control) control.setAttribute("aria-disabled", "true");
    commitText(slot, postedFor(slot, raw), dest && dest.spot ? { spot: dest.spot } : null).then(function (r) {
      if (!r.ok) { fail(r.message); return; }
      closeSheet({ noFocus: true });
      paintAll();
      update();
      stopOf(slot.node).focus({ preventScroll: true });
      pop(slot.node);
      announce(href ? "Link on." : "Link off.");
    }).catch(function (e) {
      if (isSignin(e)) { closeSheet({ noFocus: true }); signedOut(); } else fail(lostWords(e));
    });
  }

  /* ---------- Format: one button, one row of what this field allows ---------- */

  function formatDo(kind) {
    var s = session;
    if (!s || !allows(s.slot, kind) || (kind === "link" && s.slot.pending)) return;
    /* A list and a new line are for the line the caret is in; a mark and a link are for words, and only for words that were named. */
    if (kind !== "list" && kind !== "newline" && fmUnpicked()) {
      s.err.textContent = "";
      if (!s.pick) fmPickStart(); else fmPickLine(FM_TAP);
      return;
    }
    if (kind === "link") { fmLink(); return; }
    var node = wordsNode();
    if (kind === "newline") fmPlaced(true);
    var r = kind === "list" ? fmList(node, s.sel) : kind === "newline" ? fmBreak(node, s.sel) : fmToggle(node, s.sel, kind);
    if (r.err) { if (s.card) s.err.textContent = r.err; else toolbarError(r.err); return; }
    if (s.card) { s.err.textContent = ""; cardPaint(); cardPlace(); } else { toolbarError(""); updateCounter(); }
    s.sel = offsets(node) || s.sel;
    /* These words are done: the next tap starts at another word. */
    if (s.pick && kind !== "list") {
      s.pick = { a: Math.min(s.sel.start, s.sel.end), b: Math.max(s.sel.start, s.sel.end), first: null, many: false };
      fmPickLine(fmPickedWords(node, s.pick.a, s.pick.b), true);
    }
    announce(r.said);
    fmPressed();
  }
  function fmButton(kind) {
    var b = button(FM_NAMES[kind], "", function () { formatDo(kind); });
    b.setAttribute("data-act", kind);
    if (kind !== "link" && kind !== "newline") b.setAttribute("aria-pressed", "false");
    return b;
  }
  /* The marks this field offers. A new item's words are saved nowhere yet, so a link waits until they are. */
  function fmOffered(slot) {
    return marksOf(slot.field).filter(function (m) { return !(m === "link" && slot.pending); });
  }
  /* Puts Format (or the one thing on offer) beside Done; answers with the row, which goes after Cancel, or null. */
  function formatActs(host, slot) {
    var marks = fmOffered(slot);
    if (marks.length === 0) return null;
    if (session && session.card) fmWatch(session.card);
    if (marks.length === 1) { host.appendChild(fmButton(marks[0])); return null; }
    var row = el("div", "fmt");
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", "Format");
    row.hidden = true;
    marks.forEach(function (m) { row.appendChild(fmButton(m)); });
    var open = button("Format", "", function () {
      row.hidden = !row.hidden;
      open.setAttribute("aria-expanded", String(!row.hidden));
      if (session && session.card) {
        session.measure = true;
        cardPlace();
        if (row.hidden) fmPickEnd(); else fmPickStart();
      } else placeToolbar();
      fmPressed();
    });
    open.setAttribute("data-act", "format");
    open.setAttribute("aria-expanded", "false");
    host.appendChild(open);
    return row;
  }
  /* Each toggle says whether the words at the selection (or the caret) already have it. */
  function fmPressed() {
    if (!session || !ui.root) return;
    var buttons = ui.root.querySelectorAll("button[aria-pressed][data-act]");
    var toggles = Array.prototype.filter.call(buttons, function (b) { return /^(bold|italic|accent|list)$/.test(b.getAttribute("data-act")); });
    if (toggles.length === 0 || !offsets(wordsNode())) return;
    var got = fmPick(wordsNode(), session.sel);
    var cells = got.flat.slice(got.a, got.b).filter(function (c) { return !c.nl && !/\s/.test(c.ch); });
    var lines = fmLines(got);
    toggles.forEach(function (b) {
      var kind = b.getAttribute("data-act");
      var on = kind === "list" ? lines.every(function (l) { return l.list; }) : cells.length > 0 && cells.every(function (c) { return c.m === FM_LETTER[kind]; });
      b.setAttribute("aria-pressed", String(on));
    });
  }
  /* Cmd or Ctrl with B, I and K; underline has no place on the site. */
  function formatKey(e) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return false;
    var key = String(e.key).toLowerCase();
    if (key !== "b" && key !== "i" && key !== "u" && key !== "k") return false;
    e.preventDefault();
    var mark = { b: "bold", i: "italic", k: "link" }[key];
    if (mark) formatDo(mark);
    return true;
  }
  /* Enter in a long text is a new line. With Cmd or Ctrl, or anywhere else, it is still Done. */
  function formatEnter(e) {
    if (!session || !allows(session.slot, "newline") || e.ctrlKey || e.metaKey) return false;
    e.preventDefault();
    formatDo("newline");
    return true;
  }
  /* The browser's own ways in (a phone's keyboard, its menus) go the same way as the buttons. */
  function formatInput(e) {
    var type = e.inputType || "";
    if (type === "insertParagraph" || type === "insertLineBreak") { e.preventDefault(); formatDo("newline"); }
    else if (type.indexOf("format") === 0) {
      e.preventDefault();
      if (type === "formatBold") formatDo("bold");
      else if (type === "formatItalic") formatDo("italic");
    }
  }

  /* ---------- with a mouse: the same buttons beside the words picked ---------- */

  var fmBeside = null;
  function fmBesideGone() {
    if (fmBeside) fmBeside.remove();
    fmBeside = null;
  }
  function fmBesidePaint() {
    var s = session;
    var r = s && !s.card && !s.saving ? selRange(s.slot.node) : null;
    var marks = r && !r.collapsed ? fmOffered(s.slot) : [];
    if (marks.length === 0) { fmBesideGone(); return; }
    if (!fmBeside || fmBeside.hlSession !== s) {
      fmBesideGone();
      fmBeside = el("div", "selrow");
      fmBeside.hlSession = s;
      fmBeside.setAttribute("role", "region");
      fmBeside.setAttribute("aria-label", "Selected words");
      marks.forEach(function (m) { fmBeside.appendChild(fmButton(m)); });
      fmBeside.addEventListener("mousedown", function (e) { e.preventDefault(); });
      fmBeside.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.preventDefault(); finishEdit(false); } });
      ui.root.appendChild(fmBeside);
    }
    /* Above the words picked; below them where there is no room, or where the toolbar stands. Never over them. */
    var rect = r.getBoundingClientRect();
    var origin = ui.host.getBoundingClientRect();
    var tall = fmBeside.offsetHeight;
    var bar = ui.tb ? ui.tb.getBoundingClientRect() : null;
    var clear1 = function (top) { return top >= 0 && (!bar || top + tall <= bar.top || top >= bar.bottom); };
    var above = rect.top - tall - 8;
    var top = clear1(above) || !clear1(rect.bottom + 8) ? above : rect.bottom + 8;
    if (top < 0) top = rect.bottom + 8;
    fmBeside.style.top = top - origin.top + "px";
    fmBeside.style.left = Math.max(8, Math.min(rect.left - origin.left, window.innerWidth - fmBeside.offsetWidth - 8)) + "px";
  }
  document.addEventListener("selectionchange", function () {
    if (!session || !session.slot || session.slot.field.kind !== "text") { fmBesideGone(); return; }
    var o = offsets(wordsNode());
    if (o) session.sel = o;
    if (o && session.pick) fmPickFollow(o);
    if (o) fmMoved(o);
    fmBesidePaint();
    fmPressed();
  });
  var fmCloseToolbar = closeToolbar;
  closeToolbar = function () {
    fmCloseToolbar();
    fmBesideGone();
  };
`;

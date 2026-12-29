// The post layer of the owner's editor (Edit mode build 12, section 7.4), put in at /*HL_POST*/: one screen for a whole post, its title,
// summary, photo and body, for a new post, one added in this draft and one already on the site.
// Runs inside the editor's own function (script.ts), after the ask box; the demo has a twin in ../try-it/layers/.
// Same rules as script.ts: plain ES2020, no backticks or dollar-brace, nodes only through createElement and textContent.
// How a body is stored, and what is wrong with one, is src/edit-mode/post-body.ts (HLPost).
export const POST_SCRIPT = String.raw`  /* ---------- a whole post, on one screen (build 12) ---------- */

  var BODY_MARK = '[data-hl-doc^="item:posts/"] [data-hl-f="/body"]';
  var POST_TITLE_MAX = 90;
  var POST_SUMMARY_MAX = 170;
  /* What was typed and not saved, by post, for as long as the page is open: closing the screen by mistake loses nothing, the notes a tidy replaced and a photo still on its way included. */
  var postKept = {};
  /* The posts whose Save is on its way. */
  var postSending = {};
  /* The post screen open now: its post, and what its boxes hold. */
  var postOpen = null;

  var postBaseCss = css;
  css = function () {
    return postBaseCss() + "\n" + [
      ".ptools{position:sticky;top:-6px;z-index:2;display:flex;flex-wrap:wrap;gap:6px;margin:0 -16px;padding:6px 16px;background:" + C.white + "}",
      ".ptools button{flex:1 1 auto;padding:8px 10px;white-space:nowrap}",
      ".ptools button.mic{flex:none;width:44px;padding:0}",
      ".pbody{padding:4px 12px;border:1px solid " + C.edge + ";border-radius:12px;background:" + C.white + "}",
      ".pbox{min-height:44px;padding:6px 0;overflow-wrap:anywhere;outline:none}",
      ".pbody>.pbox:only-child{min-height:9rem}",
      ".pbox:focus-visible{outline:3px solid " + C.acc + ";outline-offset:3px;border-radius:6px}",
      ".pbox>*:first-child{margin-top:0}",
      ".pbox p,.pbox div{margin:0 0 .75em}",
      ".pbox h3,.pbox h4{margin:.9em 0 .35em;font-size:1.1875rem;line-height:1.3;font-weight:700}",
      ".pbox h4{font-size:1.0625rem}",
      ".pbox ul,.pbox ol{margin:0 0 .75em;padding-left:1.5rem}",
      ".pbox li{margin:0 0 .25em}",
      ".pbox a{display:inline;min-height:0;padding:0;font-weight:inherit;text-decoration:underline}",
      ".prow{margin:6px 0;padding:8px 12px;border-radius:12px;background:" + C.line + ";color:" + C.ink + "}",
      ".prow p{margin:0;overflow-wrap:anywhere}",
      ".prow .cl{color:" + C.ink + "}",
      ".prow .row{margin-top:6px}",
      ".prow button{white-space:nowrap}",
      ".pphoto{display:flex;align-items:center;gap:12px}",
      ".pphoto img{flex:none;width:96px;height:64px;object-fit:cover;border-radius:8px;background:" + C.soft + "}",
      ".tidy{margin:12px 0 0}"
    ].join("\n");
  };

  /* ---------- the box: words as they will look, read back as the body's lines ---------- */

  function postBlank(node) { return node.textContent.replace(/[\s\u200b]/g, "") === ""; }
  function postLine() {
    var p = el("p", "");
    p.appendChild(el("br", ""));
    return p;
  }
  function postRuns(parent, runs) {
    runs.forEach(function (run) {
      var inner = document.createTextNode(run.text);
      if (run.bold) { var b = el("strong", ""); b.appendChild(inner); inner = b; }
      if (run.href) { var a = el("a", ""); a.setAttribute("href", run.href); a.appendChild(inner); inner = a; }
      parent.appendChild(inner);
    });
    if (!parent.firstChild) parent.appendChild(el("br", ""));
  }
  function postBlock(node) {
    if (node.kind === "ul" || node.kind === "ol") {
      var list = el(node.kind, "");
      (node.runs.length ? node.runs : [[]]).forEach(function (runs) { var li = el("li", ""); postRuns(li, runs); list.appendChild(li); });
      return list;
    }
    var block = el(node.kind === "p" ? "p" : node.level === 3 ? "h4" : "h3", "");
    postRuns(block, node.runs[0] || []);
    return block;
  }
  function postIsBlock(n) { return n.nodeType === 1 && /^(P|DIV|H[1-6]|UL|OL|LI|BLOCKQUOTE|PRE)$/.test(n.tagName); }
  /* The words of one block as runs, a line for each line break in it. */
  function postRead(node) {
    var lines = [[]];
    var walk = function (n, bold, href) {
      for (var c = n.firstChild; c; c = c.nextSibling) {
        if (c.nodeType === 3) {
          var text = c.nodeValue.replace(/[\u00a0\r\n\t]+/g, " ").replace(/\u200b/g, "");
          if (text !== "") lines[lines.length - 1].push(Object.assign({ text: text }, bold ? { bold: true } : {}, href ? { href: href } : {}));
        } else if (c.nodeType === 1) {
          if (c.tagName === "BR") { if (c.nextSibling) lines.push([]); continue; }
          var weight = c.style ? c.style.fontWeight : "";
          walk(c, bold || c.tagName === "STRONG" || c.tagName === "B" || weight === "bold" || /^[6-9]00$/.test(weight), c.tagName === "A" ? c.getAttribute("href") || href : href);
        }
      }
    };
    walk(node, false, "");
    return lines.map(function (runs) {
      if (runs.length > 0) {
        runs[0].text = runs[0].text.replace(/^\s+/, "");
        runs[runs.length - 1].text = runs[runs.length - 1].text.replace(/\s+$/, "");
      }
      return runs;
    });
  }
  function postReadBox(box) {
    var out = [];
    var loose = null;
    var flush = function () { if (loose) { out.push({ kind: "p", runs: postRead(loose) }); loose = null; } };
    var take = function (parent) {
      for (var c = parent.firstChild; c; c = c.nextSibling) {
        if (!postIsBlock(c)) { if (!loose) loose = el("p", ""); loose.appendChild(c.cloneNode(true)); continue; }
        flush();
        if (/^H/.test(c.tagName)) {
          var words1 = [];
          postRead(c).forEach(function (runs, i) { if (i > 0) words1.push({ text: " " }); words1 = words1.concat(runs); });
          out.push(c.tagName === "H4" ? { kind: "h", level: 3, runs: [words1] } : { kind: "h", runs: [words1] });
        } else if (c.tagName === "UL" || c.tagName === "OL") {
          var items = [];
          Array.prototype.forEach.call(c.querySelectorAll("li"), function (li) { items = items.concat(postRead(li)); });
          out.push({ kind: c.tagName === "UL" ? "ul" : "ol", runs: items });
        } else if (Array.prototype.some.call(c.childNodes, postIsBlock)) { take(c); flush(); }
        else out.push({ kind: "p", runs: postRead(c) });
      }
    };
    take(box);
    flush();
    return out;
  }

  /*
   * The body on the screen: typing boxes with a grey row between them for each part that is only moved or taken out here (a quote, a photo).
   * Answers what the screen needs of it: read(), fill(nodes), focus(), the four buttons' work and what changed (changed is called after every change).
   */
  function postBody(changed) {
    var wrap = el("div", "pbody");
    wrap.setAttribute("role", "group");
    wrap.setAttribute("aria-label", "Your post");
    var at = { box: null, range: null };
    var boxes = function () { return Array.prototype.filter.call(wrap.children, function (n) { return n.classList.contains("pbox"); }); };
    var tell = function () { changed(); };

    var hold = function () {
      var box = ui.root.activeElement;
      if (!box || !box.classList || !box.classList.contains("pbox") || !wrap.contains(box)) return;
      var r = selRange(box);
      if (!r) return;
      at.box = box;
      at.range = document.createRange();
      at.range.setStart(r.startContainer, r.startOffset);
      at.range.setEnd(r.endContainer, r.endOffset);
      marks();
    };
    var put = function (r) {
      var sel = window.getSelection();
      if (sel) sel.setBaseAndExtent(r.startContainer, r.startOffset, r.endContainer, r.endOffset);
    };
    /* The place the four buttons work on: the words selected or the caret, now or when the box was last left; else the end of the post. */
    var place = function () {
      hold();
      if (at.box && at.box.isConnected && at.range && at.box.contains(at.range.startContainer) && at.box.contains(at.range.endContainer)) return at.range;
      at.box = boxes().pop();
      tidyBox(at.box);
      at.range = document.createRange();
      at.range.selectNodeContents(at.box.lastElementChild);
      at.range.collapse(false);
      return at.range;
    };
    var back = function () {
      if (!at.box) return;
      at.box.focus({ preventScroll: true });
      if (at.range) put(at.range);
      hold();
    };
    /* Moves nodes about and leaves the selection on the same words. */
    var keeping = function (run) {
      var r = place();
      var was = [r.startContainer, r.startOffset, r.endContainer, r.endOffset];
      run();
      var now = document.createRange();
      if (at.box.contains(was[0]) && at.box.contains(was[2])) {
        now.setStart(was[0], Math.min(was[1], was[0].nodeType === 3 ? was[0].nodeValue.length : was[0].childNodes.length));
        now.setEnd(was[2], Math.min(was[3], was[2].nodeType === 3 ? was[2].nodeValue.length : was[2].childNodes.length));
      } else { now.selectNodeContents(at.box); now.collapse(false); }
      at.range = now;
      back();
      tell();
    };
    /* Every word in a box stands in a block: loose words the browser leaves behind get a paragraph of their own. */
    var tidyBox = function (box) {
      var loose = null;
      Array.prototype.slice.call(box.childNodes).forEach(function (n) {
        if (postIsBlock(n)) { loose = null; return; }
        if (!loose) { loose = el("p", ""); box.insertBefore(loose, n); }
        loose.appendChild(n);
      });
      if (!box.firstElementChild) box.appendChild(postLine());
    };
    var picked = function () {
      var r = place();
      tidyBox(at.box);
      var all = Array.prototype.slice.call(at.box.children);
      var hit = all.filter(function (n) { return n.contains(r.startContainer) || n.contains(r.endContainer) || r.intersectsNode(n); });
      /* A selection that only reaches the start of the next block does not mean that block. */
      if (hit.length > 1 && !r.collapsed && r.endOffset === 0 && !hit[hit.length - 1].contains(r.startContainer)) hit.pop();
      return hit.length ? hit : [all[all.length - 1]];
    };
    var swap = function (node, tag) {
      var n = el(tag, "");
      while (node.firstChild) n.appendChild(node.firstChild);
      node.parentNode.replaceChild(n, node);
      return n;
    };
    /* The lines of a block, each as a block of the tag. */
    var spread = function (node, tag) {
      if (!/^[UO]L$/.test(node.tagName)) return [swap(node, tag)];
      var made = Array.prototype.map.call(node.querySelectorAll("li"), function (li) {
        var n = el(tag, "");
        while (li.firstChild) n.appendChild(li.firstChild);
        node.parentNode.insertBefore(n, node);
        return n;
      });
      node.remove();
      return made;
    };
    var bare = function (node, what) {
      Array.prototype.slice.call(node.querySelectorAll(what)).forEach(function (n) {
        while (n.firstChild) n.parentNode.insertBefore(n.firstChild, n);
        n.remove();
      });
    };
    var heading = function () {
      var said = "";
      keeping(function () {
        var blocks = picked();
        var off = blocks.every(function (n) { return /^H/.test(n.tagName); });
        blocks.forEach(function (n) {
          /* A heading is bold by itself, and the site shows no link in one. */
          spread(n, off ? "p" : "h3").forEach(function (h) { if (!off) bare(h, "strong,b,a"); });
        });
        said = off ? "Plain words" : "Heading";
      });
      announce(said);
    };
    /* Dots, then numbers, then plain words again. */
    var list = function () {
      var said = "";
      keeping(function () {
        var blocks = picked();
        if (blocks.every(function (n) { return n.tagName === "UL"; })) { blocks.forEach(function (n) { swap(n, "ol"); }); said = "Numbered list"; return; }
        if (blocks.every(function (n) { return n.tagName === "OL"; })) { blocks.forEach(function (n) { spread(n, "p"); }); said = "Plain words"; return; }
        var made = el("ul", "");
        blocks[0].parentNode.insertBefore(made, blocks[0]);
        blocks.forEach(function (n) { spread(n, "li").forEach(function (li) { made.appendChild(li); }); });
        said = "List with dots. Press List again for numbers";
      });
      announce(said);
    };
    /* The words at the caret when nothing is selected. */
    var widen = function (r) {
      var n = r.startContainer;
      if (!r.collapsed || n.nodeType !== 3) return r;
      var a = r.startOffset;
      var b = a;
      while (a > 0 && !/\s/.test(n.nodeValue.charAt(a - 1))) a--;
      while (b < n.nodeValue.length && !/\s/.test(n.nodeValue.charAt(b))) b++;
      r.setStart(n, a);
      r.setEnd(n, b);
      return r;
    };
    /* The pieces of text inside the selection, each cut to a node of its own. */
    var pieces = function (r) {
      var out = [];
      var walker = document.createTreeWalker(at.box, NodeFilter.SHOW_TEXT);
      var nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      var from = [r.startContainer, r.startOffset];
      var to = [r.endContainer, r.endOffset];
      nodes.forEach(function (n) {
        var whole = document.createRange();
        whole.selectNode(n);
        if (!r.intersectsNode(n)) return;
        var start = n === from[0] ? from[1] : 0;
        var end = n === to[0] ? to[1] : n.nodeValue.length;
        if (end <= start) return;
        out.push([n, start, end]);
      });
      return out.map(function (x) {
        var n = x[0];
        if (x[2] < n.nodeValue.length) n.splitText(x[2]);
        return x[1] > 0 ? n.splitText(x[1]) : n;
      });
    };
    /* Takes a piece of text out of every element of the kind around it; what stood beside it stays in one. */
    var free = function (n, what) {
      for (var up = n.parentElement.closest(what); up && at.box.contains(up); up = n.parentElement.closest(what)) {
        var after = up.cloneNode(false);
        var top = n;
        while (top.parentNode !== up) {
          var half = top.parentNode.cloneNode(false);
          while (top.nextSibling) half.appendChild(top.nextSibling);
          if (half.firstChild) after.appendChild(half);
          top = top.parentNode;
        }
        while (top.nextSibling) after.appendChild(top.nextSibling);
        up.parentNode.insertBefore(top, up.nextSibling);
        if (after.firstChild) top.parentNode.insertBefore(after, top.nextSibling);
        if (!up.firstChild || up.textContent === "") up.remove();
      }
    };
    var around = function (nodes, make) {
      nodes.forEach(function (n) {
        var e = make();
        n.parentNode.insertBefore(e, n);
        e.appendChild(n);
      });
    };
    var choose = function (nodes) {
      var r = document.createRange();
      r.setStart(nodes[0], 0);
      r.setEnd(nodes[nodes.length - 1], nodes[nodes.length - 1].nodeValue.length);
      at.range = r;
      back();
    };
    var bold = function () {
      var r = widen(place());
      var nodes = pieces(r).filter(function (n) { return !n.parentElement.closest("h3,h4"); });
      if (nodes.length === 0) {
        back();
        return picked().some(function (n) { return /^H/.test(n.tagName); }) ? "A heading is bold already." : "Select the words you want to make bold.";
      }
      var off = nodes.every(function (n) { return n.parentElement.closest("strong,b"); });
      if (off) nodes.forEach(function (n) { free(n, "strong,b"); });
      else around(nodes.filter(function (n) { return !n.parentElement.closest("strong,b"); }), function () { return el("strong", ""); });
      choose(nodes);
      tell();
      announce(off ? "Not bold" : "Bold");
      return "";
    };
    /* What a link would be put on: the words selected, the link the caret is in, the word at the caret, or nothing yet. A sentence when it cannot be. */
    var linkAt = function () {
      if (picked().some(function (n) { return /^H/.test(n.tagName); })) return { err: "A heading can't be a link. Put the link in the words under it." };
      var r = at.range;
      var n = r.startContainer;
      var a = (n.nodeType === 1 ? n : n.parentElement).closest("a");
      if (a && at.box.contains(a) && r.collapsed) r.selectNodeContents(a);
      else widen(r);
      return { href: a && at.box.contains(a) ? a.getAttribute("href") : "", words: r.toString().trim() };
    };
    /* name: the words the link gets when none were there. */
    var link = function (href, name) {
      var nodes = pieces(at.range);
      if (nodes.length === 0 && href) {
        var text = document.createTextNode(name);
        var block = picked()[0];
        if (postBlank(block)) clear(/^[UO]L$/.test(block.tagName) ? block.querySelector("li") : block);
        if (at.range.startContainer.isConnected && at.box.contains(at.range.startContainer)) at.range.insertNode(text);
        else (/^[UO]L$/.test(block.tagName) ? block.querySelector("li") : block).appendChild(text);
        nodes = [text];
      }
      if (nodes.length === 0) { back(); return; }
      nodes.forEach(function (n) { free(n, "a"); });
      if (href) around(nodes, function () { var a = el("a", ""); a.setAttribute("href", href); return a; });
      choose(nodes);
      /* What is typed next is not part of the link. */
      if (href) {
        var last = nodes[nodes.length - 1].parentElement;
        var gap = last.nextSibling && last.nextSibling.nodeType === 3 ? last.nextSibling : last.parentNode.insertBefore(document.createTextNode("\u200b"), last.nextSibling);
        at.range = document.createRange();
        at.range.setStart(gap, Math.min(1, gap.nodeValue.length));
        at.range.collapse(true);
        back();
      }
      tell();
      announce(href ? "Link added" : "Link taken out");
    };
    /* Plain words at the caret, a paragraph for each line of them. */
    var insert = function (text) {
      if (!at.box) place();
      back();
      String(text).replace(/\r\n?/g, "\n").split(/\n+/).forEach(function (line1, i) {
        if (i > 0) document.execCommand("insertParagraph");
        var words1 = line1.replace(/\s+/g, " ");
        if (words1 !== "") document.execCommand("insertText", false, words1);
      });
      hold();
      tell();
    };

    /* Dictated words go in where the caret was last, and never take the focus from where the owner is. */
    var speak = function (text) {
      if (locked) return;
      if (at.box && ui.root.activeElement === at.box) { insert(text); return; }
      var r = place();
      var node = document.createTextNode(text);
      var from = r.endContainer;
      if (from.nodeType === 3) {
        from.insertData(r.endOffset, text);
        at.range = document.createRange();
        at.range.setStart(from, r.endOffset + text.length);
      } else {
        var block = from === at.box ? at.box.lastElementChild : from;
        if (/^[UO]L$/.test(block.tagName)) block = block.lastElementChild;
        if (postBlank(block)) clear(block);
        block.appendChild(node);
        at.range = document.createRange();
        at.range.setStart(node, text.length);
      }
      at.range.collapse(true);
      tell();
    };
    /* While the assistant reads the notes nothing in them changes. */
    var locked = false;
    var lock = function (on) {
      locked = on;
      boxes().forEach(function (box) { box.setAttribute("contenteditable", String(!on)); box.setAttribute("aria-readonly", String(on)); });
      Array.prototype.forEach.call(wrap.querySelectorAll(".prow button"), function (b) { busyOf(b)(on); });
      if (!on) rowsNow();
    };
    var tools = {};
    var marks = function () {
      if (!tools.heading || !at.box || !at.range) return;
      var n = at.range.startContainer;
      var e = n.nodeType === 1 ? n : n.parentElement;
      var inside = function (what) { var f = e && e.closest(what); return String(!!f && at.box.contains(f)); };
      tools.heading.setAttribute("aria-pressed", inside("h3,h4"));
      tools.bold.setAttribute("aria-pressed", inside("strong,b"));
      tools.list.setAttribute("aria-pressed", inside("ul,ol"));
    };

    var newBox = function () {
      var box = el("div", "pbox");
      box.setAttribute("contenteditable", "true");
      box.setAttribute("role", "textbox");
      box.setAttribute("aria-multiline", "true");
      box.addEventListener("focus", function () {
        try { document.execCommand("defaultParagraphSeparator", false, "p"); } catch (e) { /* the reader takes any block */ }
        window.setTimeout(hold, 0);
      });
      /* A tap while the sheet is still settling can give the box the focus and leave the caret elsewhere: what is typed then would be lost. */
      box.addEventListener("keydown", function () {
        if (ui.root.activeElement !== box || selRange(box)) return;
        tidyBox(box);
        var end = document.createRange();
        end.selectNodeContents(box.lastElementChild);
        end.collapse(false);
        put(end);
      });
      box.addEventListener("keyup", hold);
      box.addEventListener("pointerup", function () { window.setTimeout(hold, 0); });
      box.addEventListener("input", function (e) {
        /* A new line starts plain, whatever the line before ended in. */
        if (e.inputType === "insertParagraph") {
          hold();
          var line2 = at.range && at.range.startContainer;
          line2 = line2 && (line2.nodeType === 1 ? line2 : line2.parentElement).closest("li,p,div:not(.pbox),h3,h4");
          if (line2 && box.contains(line2) && postBlank(line2) && line2.querySelector("strong,b,a")) {
            clear(line2);
            line2.appendChild(el("br", ""));
            at.range = document.createRange();
            at.range.setStart(line2, 0);
            put(at.range);
          }
        }
        if (Array.prototype.some.call(box.childNodes, function (n) { return !postIsBlock(n); }) || !box.firstElementChild) keeping(function () { tidyBox(box); });
        hold();
        tell();
      });
      box.addEventListener("beforeinput", function (e) {
        /* Only what the four buttons make: no italics or underline from a keyboard. */
        if (/^format/.test(e.inputType || "")) { e.preventDefault(); if (e.inputType === "formatBold") bold(); }
        if (e.inputType === "insertFromDrop") e.preventDefault();
      });
      box.addEventListener("paste", function (e) {
        e.preventDefault();
        hold();
        insert(e.clipboardData ? e.clipboardData.getData("text/plain") : "");
      });
      /* A link in the words is changed here, never followed. */
      box.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("a")) e.preventDefault(); });
      return box;
    };
    var rowsNow = function () {
      var all = boxes();
      all.forEach(function (box, i) { box.setAttribute("aria-label", i === 0 ? "Your post" : "Your post, part " + (i + 1)); });
      var rows = Array.prototype.slice.call(wrap.querySelectorAll(".prow"));
      rows.forEach(function (row) {
        /* Two of a kind are told apart by their place among them. */
        var kin = rows.filter(function (r) { return r.hlNode.label === row.hlNode.label; });
        var name = row.hlNode.label.toLowerCase();
        if (kin.length > 1) name = name.replace(/^an? /, "") + " " + (kin.indexOf(row) + 1) + " of " + kin.length;
        Array.prototype.forEach.call(row.querySelectorAll("button"), function (b) { b.setAttribute("aria-label", b.hlAct + ": " + name); });
        var full = function (box) { return !Array.prototype.every.call(box.children, postBlank); };
        busyOf(row.hlUp)(!full(row.previousSibling) && !row.previousSibling.previousSibling);
        busyOf(row.hlDown)(!full(row.nextSibling) && !row.nextSibling.nextSibling);
      });
    };
    var moveRow = function (row, up) {
      var near = up ? row.previousSibling : row.nextSibling;
      var far = up ? row.nextSibling : row.previousSibling;
      Array.prototype.slice.call(near.children).forEach(function (n) { if (postBlank(n)) n.remove(); });
      var block = up ? near.lastElementChild : near.firstElementChild;
      if (block) {
        Array.prototype.slice.call(far.children).forEach(function (n) { if (postBlank(n)) n.remove(); });
        if (up) far.insertBefore(block, far.firstChild);
        else far.appendChild(block);
      } else {
        /* Nothing but another row there: the two change places. */
        var other = up ? near.previousSibling : near.nextSibling;
        if (other) {
          var hold1 = el("div", "");
          wrap.replaceChild(hold1, other);
          wrap.replaceChild(other, row);
          wrap.replaceChild(row, hold1);
        }
      }
      boxes().forEach(tidyBox);
      rowsNow();
      tell();
      (up ? row.hlUp : row.hlDown).focus({ preventScroll: true });
      if (row.scrollIntoView) row.scrollIntoView({ block: "nearest" });
      announce("Moved " + row.hlNode.label.toLowerCase() + (up ? " up" : " down"));
    };
    var rowFor = function (node) {
      var row = el("div", "prow");
      row.hlNode = node;
      row.appendChild(el("p", "cl", node.label));
      var words1 = node.part.type === "quote" ? node.part.text : (node.part.image && node.part.image.alt) || "";
      if (words1) row.appendChild(el("p", "", "\u201c" + cutWords(words1, 90) + "\u201d"));
      var acts = el("div", "row");
      var act = function (label, run) {
        var b = button(label, "", function () { if (b.getAttribute("aria-disabled") !== "true") run(); });
        b.hlAct = label;
        acts.appendChild(b);
        return b;
      };
      row.hlUp = act("Move up", function () { moveRow(row, true); });
      row.hlDown = act("Move down", function () { moveRow(row, false); });
      act("Remove", function () {
        var before = row.previousSibling;
        var after = row.nextSibling;
        Array.prototype.slice.call(after.children).forEach(function (n) { if (!postBlank(n)) before.appendChild(n); });
        after.remove();
        row.remove();
        tidyBox(before);
        rowsNow();
        tell();
        announce("Removed " + node.label.toLowerCase());
        at.box = null;
        before.focus({ preventScroll: true });
      });
      row.appendChild(acts);
      return row;
    };
    var fill = function (nodes) {
      clear(wrap);
      at.box = null;
      at.range = null;
      var box = wrap.appendChild(newBox());
      nodes.forEach(function (node) {
        if (node.kind === "fixed") { wrap.appendChild(rowFor(node)); box = wrap.appendChild(newBox()); }
        else box.appendChild(postBlock(node));
      });
      boxes().forEach(tidyBox);
      rowsNow();
    };
    var read = function () {
      var out = [];
      Array.prototype.forEach.call(wrap.children, function (n) { if (n.hlNode) out.push(n.hlNode); else out = out.concat(postReadBox(n)); });
      return out;
    };
    return {
      node: wrap, tools: tools, fill: fill, read: read, heading: heading, list: list, bold: bold, linkAt: linkAt, link: link, insert: insert, back: back, place: place, rows: rowsNow, speak: speak, lock: lock, hold: hold, boxes: boxes,
      focus: function () { boxes()[0].focus({ preventScroll: true }); }
    };
  }

  /* ---------- what the screen opens with ---------- */

  function postDoc(key) {
    var found = null;
    ((st && st.docs) || []).forEach(function (d) { if (d.key === key && d.body) found = d; });
    return found;
  }
  /* A post's line as the draft has it. */
  function postNow(doc, pointer) {
    var e = edits[doc.key + pointer] || pubs[doc.key + pointer];
    if (e) return e.value;
    if (pointer === "/body") return doc.body.value;
    var found = null;
    doc.fields.forEach(function (f) { if (f.pointer === pointer) found = f.value; });
    return found;
  }
  /* The body's own first sentence or two, as the summary until the owner writes one; a list's lines when there is nothing else. */
  function postSummary(nodes) {
    var plain = nodes.filter(function (n) { return n.kind === "p" && n.runs.some(function (line1) { return line1.length > 0; }); });
    var words1 = (plain.length > 0 ? plain : nodes.filter(function (n) { return n.kind === "ul" || n.kind === "ol"; })).map(function (n) { return n.runs.map(function (line1) { return line1.map(function (r) { return r.text; }).join(""); }).join(" "); }).join(" ").replace(/\s+/g, " ").trim();
    var out = "";
    (words1.match(/[^.!?]+(?:[.!?]+(?=\s|$)|$|[.!?]+)/g) || []).some(function (s, i) {
      if (i > 1 || (out + s).trim().length > POST_SUMMARY_MAX) return true;
      out += s;
      return false;
    });
    return out.trim() || cutWords(words1, POST_SUMMARY_MAX);
  }
  /* The post as plain notes for the assistant: a line for each line, a list's with a dash, a web address beside its words. */
  function postNotes(nodes) {
    return nodes.filter(function (n) { return n.kind !== "fixed"; }).map(function (n) {
      return n.runs.map(function (line1) {
        return (n.kind === "ul" || n.kind === "ol" ? "- " : "") + line1.map(function (r) { return r.text + (/^https:/.test(r.href || "") && r.text !== r.href ? " (" + r.href + ")" : ""); }).join("");
      }).join("\n");
    }).join("\n").trim();
  }

  /* ---------- the screen ---------- */

  /* How wide a post's own photo is on each screen (src/components/hl/PostArticle.tsx). */
  var POST_SIZES = "(min-width: 1024px) 700px, 100vw";

  /* Whether Tidy it up is there, and what stands under it. The demo has its own. It reads the owner's notes, not the page, so it works on a post's own page too. */
  function postAskOk() {
    var c = ASKHOOK ? ASKHOOK.credits() : null;
    return !!c && c.left > 0 && c.dailyLeft > 0;
  }
  function postAskSend(title, notes) { return ASKHOOK.tidy(title, notes); }
  function postAskNote() { return "Turns your notes into a post in your site's voice. " + askCost(2); }

  /* The line for a post left unsaved. It is said when the sheet closes, whatever has or has not come back by then, and goes before
     everything else above the bar: the saved line, the offers, the hint over Publish and the site's question wait for it. */
  var POST_UNSAVED = "Your post isn't saved yet. Open it again to finish it.";
  /* The post whose screen was left with something kept, until the line has been said. */
  var postLeft = "";
  function postUnsaidUp() { return (ui.good.textContent + ui.alert.textContent).indexOf(POST_UNSAVED) >= 0; }
  /* why: what went wrong meanwhile, said first. */
  function postUnsaid(why) {
    if (!why && postUnsaidUp()) return;
    if (ui.also) dropAlso();
    if (LG.label) { lgUnlabel(); LG.labelWaits = true; }
    ui.savedWaits = false;
    say((why ? why + " " : "") + POST_UNSAVED, !why);
    /* The next tap clears the line; what waited behind it has its turn once that tap is over. */
    document.addEventListener("pointerdown", function () { window.setTimeout(function () { showSaved(); showAlso(); }, 400); }, { capture: true, once: true });
  }
  function postUnsaidDone() { postLeft = ""; if (postUnsaidUp()) say(""); }
  var postBaseAfter = afterClose;
  afterClose = function () {
    var id = postLeft;
    postLeft = "";
    /* A save on its way says itself how it went. */
    if (id && postKept[id] && !postSending[id]) postUnsaid("");
    postBaseAfter();
  };
  var postBaseSaved = showSaved;
  showSaved = function () {
    if (postUnsaidUp()) { ui.savedWaits = false; return; }
    postBaseSaved();
  };
  var postBaseAlso = showAlso;
  showAlso = function () { if (!postUnsaidUp()) postBaseAlso(); };

  /* o: item (a post added in this draft), doc (one on the site); neither for a new one. */
  function postView(o) {
    var live = !!o.doc;
    var id = live ? o.doc.key : o.item ? o.item.key : "new";
    var had = { title: "", summary: "", photo: null, nodes: [] };
    postUnsaidDone();
    if (o.item) {
      var made = o.item.post || {};
      had = { title: o.item.values.title || "", summary: o.item.values.description || "", photo: made.image || null, nodes: HLPost.nodesFromBody(Array.isArray(made.body) ? made.body : []) };
    } else if (live) had = { title: postNow(o.doc, "/title") || "", summary: postNow(o.doc, "/description") || "", photo: postNow(o.doc, "/image"), nodes: HLPost.nodesFromBody(postNow(o.doc, "/body") || []) };
    var kept = postKept[id];
    var from = kept || had;
    var photo = from.photo ? Object.assign({}, from.photo) : null;
    /* A new post's summary is its own first words until the owner types one. */
    var auto = kept ? kept.auto : !live && had.summary === "";
    var before = kept ? kept.before : null;
    var saved = false;
    var sending = false;
    var tidying = false;
    /* This screen's post was dropped by the owner, so leaving keeps nothing of it. */
    var gone = false;
    /* Whether this very screen is the one open now (a closed sheet keeps its last screen's nodes). */
    var live1 = null;
    var onShow = function () { return sh.open && postOpen === live1; };
    /* A photo chosen and not in the post yet: why Save waits. */
    var photoWait = "";

    var err = el("p", "err");
    err.setAttribute("role", "alert");
    err.id = "hl-post-err";
    var form = el("div", "");
    if (kept) {
      var waits = el("div", "");
      waits.appendChild(el("p", "snote", "This is what you typed before. It isn't saved yet."));
      waits.appendChild(button("Start over", "", function () {
        if (sending || tidying || postSending[id]) return;
        gone = true;
        delete postKept[id];
        postView(o);
      }));
      form.appendChild(waits);
    }
    var line1 = function (tag, idName, label, value, max) {
      var lab = el("label", "fld", label);
      var box = el(tag, "");
      box.id = idName;
      if (tag === "input") box.setAttribute("type", "text");
      box.setAttribute("maxlength", String(max));
      box.setAttribute("autocomplete", "off");
      box.value = value;
      lab.setAttribute("for", idName);
      form.appendChild(lab);
      form.appendChild(box);
      return box;
    };
    var title = line1("input", "hl-post-title", "Title", from.title, POST_TITLE_MAX);
    title.addEventListener("input", function () { wrong("", null); });
    /* The words come first, then the photo, then the summary. */
    var bodyPart = el("div", "");
    form.appendChild(bodyPart);

    /* A post on the site has a place for a photo only when it has one: the page is drawn with it. */
    var alt = null;
    if (!live || had.photo) {
      var part = el("div", "");
      part.setAttribute("role", "group");
      var plab = el("p", "fld", live ? "Photo" : "Photo (optional)");
      plab.style.margin = "12px 0 4px";
      plab.style.fontWeight = "600";
      plab.id = "hl-post-photo";
      part.setAttribute("aria-labelledby", plab.id);
      var row = el("div", "pphoto");
      var thumb1 = el("img", "");
      thumb1.setAttribute("alt", "");
      var choose = button("Choose a photo", "", null);
      choose.setAttribute("data-act", "choose");
      var out = button("Leave it out", "", function () { photo = null; alt.value = ""; draw(); choose.focus({ preventScroll: true }); });
      row.appendChild(thumb1);
      var side = el("div", "row");
      side.appendChild(choose);
      if (!live) side.appendChild(out);
      row.appendChild(side);
      var note = el("p", "help");
      var says = el("div", "");
      var lab2 = el("label", "fld", "What does this photo show?");
      alt = el("textarea", "");
      alt.id = "hl-post-alt";
      alt.setAttribute("maxlength", String(BOOT.altMax || 200));
      alt.setAttribute("rows", "2");
      alt.value = photo ? photo.alt || "" : "";
      lab2.setAttribute("for", alt.id);
      alt.addEventListener("input", function () { if (photo) photo.alt = alt.value; wrong("", null); });
      says.appendChild(lab2);
      says.appendChild(alt);
      var draw = function () {
        thumb1.hidden = !photo;
        says.hidden = !photo;
        out.hidden = !photo;
        choose.textContent = photo ? "Choose another" : "Choose a photo";
        if (photo) { thumb1.setAttribute("src", previewUrl(photo.src)); thumb1.style.objectPosition = photo.focus || "center"; }
      };
      if (!BOOT.uploadsOn) {
        var off = el("p", "why", NO_UPLOADS);
        off.id = "hl-post-nophoto";
        choose.setAttribute("aria-disabled", "true");
        choose.setAttribute("aria-describedby", off.id);
        part.appendChild(off);
      } else choose.addEventListener("click", function () {
        if (choose.getAttribute("aria-disabled") === "true") return;
        var here = function () { return onShow(); };
        var tell = function (text) { if (here()) err.textContent = text || ""; else if (text) late(text); };
        var busy = function (on) { busyOf(choose)(on); photoWait = on ? "Your photo is still going in." : ""; canSave(); };
        chooseFile("image/*", function (picked) {
          readyPhoto(picked, "3:2", null, { place: photoPlace(null, "3:2", POST_SIZES), note: note, choose: choose, tell: tell, busy: busy, here: here, later: true,
            asked: function (on) { photoWait = on ? "Choose another photo, or use this one anyway." : ""; canSave(); },
            show: function (url, focus) { if (url) { thumb1.hidden = false; thumb1.setAttribute("src", url); thumb1.style.objectPosition = focus; } } }, function (input) {
            upload(input, {
              error: tell,
              busy: busy,
              close: function () { if (here()) closeSheet({}); },
              done: function (rec) {
                if (!here()) { lateKept({ photo: photoValue(rec.id, alt.value, input.focus) }); return; }
                note.textContent = "";
                photo = photoValue(rec.id, alt.value, input.focus);
                draw();
                alt.focus();
              }
            }, thumb1, note, { id: null });
          });
        });
      });
      form.appendChild(plab);
      part.appendChild(row);
      part.appendChild(note);
      part.appendChild(says);
      form.appendChild(part);
      draw();
    }

    var body = postBody(function () {
      if (auto) { summary.value = postSummary(body.read()); helps(); }
      if (err.textContent) wrong("", null);
    });
    var blab = el("p", "fld", "Your post");
    blab.style.margin = "12px 0 0";
    blab.style.fontWeight = "600";
    bodyPart.appendChild(blab);
    var tools = el("div", "ptools");
    tools.setAttribute("role", "toolbar");
    tools.setAttribute("aria-label", "How the words look");
    var tool = function (label, key, run) {
      var b = button(label, "", function () { if (!tidying) run(); });
      b.setAttribute("data-act", "post-" + key);
      if (key !== "link") b.setAttribute("aria-pressed", "false");
      /* The words stay selected while a button is pressed. */
      b.addEventListener("pointerdown", function (e) { e.preventDefault(); });
      b.addEventListener("mousedown", function (e) { e.preventDefault(); });
      tools.appendChild(b);
      return b;
    };
    var hint = function (text) { err.textContent = text || ""; if (text) err.scrollIntoView({ block: "nearest" }); };
    body.tools.heading = tool("Heading", "heading", function () { hint(""); body.heading(); });
    body.tools.bold = tool("Bold", "bold", function () { hint(body.bold()); });
    body.tools.list = tool("List", "list", function () { hint(""); body.list(); });
    tool("Link", "link", function () {
      var found = body.linkAt();
      hint(found.err || "");
      if (found.err) body.back(); else askWhere(found);
    });
    var mic = tool("", "mic", function () { postMic(mic, body, hint); });
    mic.className = "mic";
    mic.appendChild(icon("mic"));
    mic.setAttribute("aria-label", "Speak your post");
    bodyPart.appendChild(tools);
    bodyPart.appendChild(body.node);
    body.fill(from.nodes);

    var summary = line1("textarea", "hl-post-summary", "Summary", from.summary, POST_SUMMARY_MAX);
    summary.setAttribute("rows", "2");
    var filled = el("p", "help", "Filled in from your post. Change it if you like.");
    filled.id = "hl-post-summary-f";
    var help = el("p", "help", "Shown in the list of posts and in search results.");
    help.id = "hl-post-summary-h";
    form.insertBefore(filled, summary);
    form.insertBefore(help, summary);
    var helps = function () {
      var own = auto && summary.value.trim() !== "";
      filled.hidden = !own;
      freeError(summary);
      summary.setAttribute("aria-describedby", (own ? filled.id + " " : "") + help.id);
    };
    helps();
    summary.addEventListener("input", function () { auto = !live && summary.value.trim() === ""; helps(); wrong("", null); });

    /* ---------- tidy it up ---------- */
    if (postAskOk() || before) {
      var tidy = el("div", "tidy");
      var go = button("Tidy it up", "act askrow", function () { clean(); });
      go.setAttribute("data-act", "tidy");
      var cost = el("p", "help", postAskNote());
      cost.id = "hl-tidy-cost";
      go.setAttribute("aria-describedby", cost.id);
      var undo = button("Put my notes back", "act mid", function () {
        title.value = before.title;
        summary.value = before.summary;
        auto = before.auto;
        helps();
        body.fill(before.nodes);
        before = null;
        shown1();
        said.textContent = "";
        go.focus({ preventScroll: true });
        announce("Your notes are back.");
      });
      undo.setAttribute("data-act", "notes-back");
      var said = el("p", "help");
      said.setAttribute("role", "status");
      /* Once it is tidied, what happened and the way back stand at the top, where the owner starts to read. */
      var shown1 = function () {
        go.hidden = !!before || !postAskOk();
        cost.hidden = go.hidden;
        undo.hidden = !before;
        if (before) form.insertBefore(tidy, form.firstChild);
        else bodyPart.appendChild(tidy);
        cost.textContent = postAskNote();
      };
      [go, cost, said, undo].forEach(function (n) { tidy.appendChild(n); });
      shown1();
      var clean = function () {
        if (tidying || sending || !postAskOk()) return;
        postHush();
        var nodes = body.read();
        var notes = postNotes(nodes);
        wrong("", null);
        if (notes === "") { err.textContent = "Type your notes first, then tidy them up."; body.focus(); return; }
        /* What the notes were when they were sent: the reply takes their place, so nothing in them changes meanwhile. */
        var was = { title: title.value, summary: summary.value, auto: auto, nodes: nodes };
        tidying = true;
        hold(true);
        said.textContent = "Tidying your notes. This can take a minute. You can type again when it is done.";
        postAskSend(title.value.trim(), notes).then(function (res) {
          var fixed = nodes.filter(function (n) { return n.kind === "fixed"; });
          if (!onShow()) {
            /* The screen was left: what the asks paid for is there when it is opened again. */
            if (res.ok && res.post) lateKept({ title: res.post.title, summary: res.post.summary, auto: false, nodes: HLPost.nodesFromBody(res.post.body).concat(fixed), before: was });
            else late(res.message || "That could not be done.");
            return;
          }
          if (!res.ok || !res.post) { said.textContent = ""; err.textContent = res.message || "That could not be done."; return; }
          before = was;
          title.value = res.post.title;
          summary.value = res.post.summary;
          auto = false;
          helps();
          /* A quote or a photo the post already had stays, after the words. */
          body.fill(HLPost.nodesFromBody(res.post.body).concat(fixed));
          shown1();
          said.textContent = res.message || "";
          announce(res.message || "");
          sh.body.scrollTop = 0;
          title.focus({ preventScroll: true });
        }).catch(function (e) {
          if (isSignin(e)) { if (onShow()) closeSheet({ noFocus: true }); signedOut(); } else if (onShow()) { said.textContent = ""; err.textContent = lostWords(e); } else late(lostWords(e));
        }).then(function () { tidying = false; hold(false); cost.textContent = postAskNote(); });
        function hold(on) {
          [title, summary].forEach(function (n) { n.readOnly = on; });
          Array.prototype.forEach.call(tools.querySelectorAll("button"), function (b) { busyOf(b)(on); });
          body.lock(on);
          busyOf(go)(on);
          canSave();
        }
      };
    }

    /* ---------- where a link goes: the form steps aside, with everything in it kept ---------- */
    var ask = el("div", "");
    ask.hidden = true;
    var askWhere = function (found) {
      postHush();
      clear(ask);
      var top = sh.body.scrollTop;
      var wasBack = true;
      var close = function () {
        sh.back.hidden = wasBack;
        ask.hidden = true;
        form.hidden = false;
        stick.hidden = false;
        err.textContent = "";
        sh.body.scrollTop = top;
      };
      var use = function (href, name) { close(); body.link(href, name); };
      var head = el("h3", "part", "Where should it go?");
      head.id = "hl-post-where";
      ask.appendChild(head);
      if (found.words) ask.appendChild(el("p", "partsub", "\u201c" + cutWords(found.words, 60) + "\u201d"));
      var wrong1 = el("p", "err");
      wrong1.setAttribute("role", "alert");
      wrong1.id = "hl-post-url-err";
      ((st && st.pages) || []).forEach(function (p) {
        var b = button(p.name, "act", function () { use(p.path, p.name); });
        b.setAttribute("aria-pressed", String(p.path === found.href));
        ask.appendChild(b);
      });
      var lab = el("label", "fld", "Web address");
      var url = el("input", "");
      url.id = "hl-post-url";
      url.setAttribute("type", "url");
      url.setAttribute("maxlength", "300");
      url.setAttribute("placeholder", "https://");
      url.setAttribute("autocomplete", "off");
      if (/^https:/.test(found.href)) url.value = found.href;
      lab.setAttribute("for", url.id);
      lab.id = "hl-post-url-lab";
      url.setAttribute("aria-labelledby", head.id + " " + lab.id);
      ask.appendChild(lab);
      ask.appendChild(url);
      ask.appendChild(wrong1);
      var acts = el("div", "acts");
      var send = function () {
        /* An address typed without its https:// just works, as in the other address boxes. */
        var v = HLAddress.tidyAddress(url.value);
        var parsed = null;
        try { parsed = new URL(v); } catch (e) { parsed = null; }
        if (!parsed || parsed.protocol !== "https:" || /\s/.test(v) || v.length > 300) {
          wrong1.textContent = "Type a web address that starts with https:// and is at most 300 characters.";
          tieError(url, wrong1.id);
          url.focus({ preventScroll: true });
          return;
        }
        use(v, parsed.host);
      };
      url.addEventListener("input", function () { freeError(url); wrong1.textContent = ""; });
      url.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); send(); } });
      acts.appendChild(button("Use this address", "primary", send));
      if (found.href) acts.appendChild(button("Take the link out", "", function () { use("", ""); }));
      acts.appendChild(button("Back", "", function () { close(); body.back(); }));
      ask.appendChild(acts);
      ask.onkeydown = function (e) {
        if (e.key !== "Escape") return;
        e.preventDefault();
        e.stopPropagation();
        close();
        body.back();
      };
      form.hidden = true;
      stick.hidden = true;
      ask.hidden = false;
      sh.body.scrollTop = 0;
      /* One way back at a time: this question's own. */
      wasBack = sh.back.hidden;
      sh.back.hidden = true;
      url.focus({ preventScroll: true });
      showNear(url);
    };

    /* ---------- save ---------- */
    function wrong(text, box) {
      err.textContent = text;
      [title, summary, alt].concat(body.boxes()).forEach(function (n) { if (n && n.getAttribute("aria-invalid")) freeError(n); });
      if (!box) return;
      tieError(box === body ? body.boxes()[0] : box, err.id);
      box.focus();
    }
    var values = function () {
      return { title: title.value.trim(), summary: summary.value.replace(/[\r\n]+/g, " ").trim(), body: HLPost.bodyFromNodes(body.read()), photo: photo };
    };
    var typed = function () {
      var v = values();
      return v.title !== had.title || v.summary !== had.summary || !HLPost.sameBody(v.body, HLPost.bodyFromNodes(had.nodes)) || !same(photo || null, had.photo || null);
    };
    /* Which box a refusal from the Worker is about. */
    var atFault = function (text) {
      if (/title/i.test(text)) return title;
      if (/summary/i.test(text)) return summary;
      return alt && photo && /photo/i.test(text) ? alt : body;
    };
    /* What the screen holds that is not saved, for the next time it is opened. */
    var holding = function () { return { title: title.value, summary: summary.value, auto: auto, photo: photo, nodes: body.read(), before: before }; };
    /* Something came back after the screen was left (a photo, a tidied post): it joins what was kept, or the same post's screen when that is open again. */
    var lateKept = function (more) {
      if (gone || saved) return;
      if (postOpen && postOpen.id === id) {
        var at = postOpen;
        /* Notes typed since then are what Put my notes back gives. */
        if (more.before) more.before = at.holding();
        postKept[id] = Object.assign(at.holding(), more);
        at.gone();
        postView(o);
        return;
      }
      postKept[id] = Object.assign(postKept[id] || lastHeld || holding(), more);
      postUnsaid("");
    };
    var lastHeld = null;
    /* Something that failed after the screen was left never takes the place of the line that the post is not saved. */
    var late = function (text) { if (postKept[id] && !postOpen) postUnsaid(text); else say(text); };
    /* Saved. Its own screen closes; one opened since stays, unless it is this same post with nothing new in it. True when the owner was still here. */
    var finish = function (next, node, sent) {
      saved = true;
      var mine = onShow();
      postUnsaidDone();
      if (!mine && postOpen && postOpen.id === id && sent && same(postOpen.values(), sent)) { postOpen.gone(); mine = true; }
      var k = postKept[id];
      if (k && (mine || !sent || same({ title: k.title.trim(), summary: k.summary.replace(/[\r\n]+/g, " ").trim(), body: HLPost.bodyFromNodes(k.nodes), photo: k.photo }, sent))) delete postKept[id];
      if (mine) closeSheet({ noFocus: true });
      if (next && mine) { next(); return false; }
      if (node && mine) pop(node);
      return mine;
    };
    var lastSent = null;
    /* A refusal is said on the box it is about, or in the bar once the screen is closed. */
    var refuse = function (text) {
      if (!text) return;
      if (onShow()) wrong(text, atFault(text));
      else late(text);
    };
    /* Save waits for a photo on its way, and says why. */
    function canSave() {
      var why1 = photoWait || (tidying ? "Your notes are being tidied." : "");
      off1.textContent = why1;
      off1.hidden = why1 === "";
      busyOf(save)(!!why1 || sending);
      if (why1) save.setAttribute("aria-describedby", off1.id);
      else save.removeAttribute("aria-describedby");
    }
    var send = function (next) {
      if (sending || tidying) return;
      if (photoWait) { if (next) err.textContent = photoWait; else announce(photoWait); return; }
      if (postSending[id]) { err.textContent = "The last save is still on its way. Try again in a moment."; return; }
      var v = values();
      wrong("", null);
      if (v.title === "") { wrong('Fill in "Title".', title); return; }
      var bad = HLPost.bodyProblems(v.body);
      if (bad.length > 0) { wrong(bad.join(" "), body); return; }
      if (v.summary === "") { wrong('Fill in "Summary".', summary); return; }
      if (photo && alt && alt.value.trim() === "") { wrong("Describe the photo so people who can't see it know what it shows.", alt); return; }
      if (!typed()) { finish(next, null); if (!next) focusBack(); return; }
      if (photo) photo.alt = alt.value.replace(/[\r\n]+/g, " ").trim();
      sending = true;
      postSending[id] = true;
      lastSent = values();
      canSave();
      var over = function () { sending = false; delete postSending[id]; canSave(); };
      if (live) {
        var post = { title: v.title, description: v.summary };
        if (photo) post.image = photo;
        api("POST", "/owner/edit/draft", { page: o.doc.key, pointer: "/body", value: v.body, post: post }).then(function (res) {
          if (!res.ok) { over(); refuse(words(res.problems, res.message || "That could not be saved.")); return null; }
          return refresh().then(function () {
            var node = document.querySelector('[data-hl-doc="' + o.doc.key + '"] [data-hl-f="/body"]');
            over();
            announce(CHANGED);
            if (finish(next, node, lastSent)) focusPost(o.doc.key);
          });
        }).catch(function (e) {
          over();
          if (isSignin(e)) { if (onShow()) closeSheet({ noFocus: true }); signedOut(); } else if (onShow()) err.textContent = lostWords(e); else late(lostWords(e));
        });
        return;
      }
      var whole = { title: v.title, description: v.summary, body: v.body, image: photo };
      layoutCall(o.item ? { action: "change-doc", key: o.item.key, values: whole } : { action: "add-doc", kind: "posts", values: whole }, function (res) {
        announce((o.item ? "Changed the new " : "Added the new ") + "post, not published.");
        if (!finish(next, null, lastSent)) return;
        var key = res.item || (o.item && o.item.key);
        var node = document.querySelector('[data-hl-newdoc="' + key + '"]');
        if (!node) { focusAdd("new:" + key); return; }
        showNew(node);
        pop(node);
        var first = node.querySelector("[role=button]");
        if (first) first.focus({ preventScroll: true });
      }, refuse).then(function (ok) {
        over();
        if (ok !== "kept") return;
        finish(null, null, lastSent);
        say("Saved, but the page can't show it yet. Check your connection.");
      });
    };
    var save = button("Save", "primary", function () { send(null); });
    save.setAttribute("data-act", "save");
    var stick = el("div", "stick");
    var acts1 = el("div", "acts");
    acts1.appendChild(save);
    if (o.item) {
      var drop = button("Remove", "", function () { saved = true; delete postKept[id]; takeOutDoc({ kind: "posts", key: o.item.key, word: "post" }, sh.ctx.sectionKey); });
      drop.setAttribute("data-act", "doc-out");
      acts1.appendChild(drop);
    }
    stick.appendChild(err);
    stick.appendChild(acts1);
    var off1 = el("p", "why");
    off1.id = "hl-post-wait";
    stick.appendChild(off1);
    canSave();
    live1 = { id: id, holding: holding, values: values, gone: function () { gone = true; } };
    var follow = function () { body.hold(); };
    var leave = function () {
      fullOff();
      postHush();
      document.removeEventListener("selectionchange", follow);
      if (postOpen === live1) postOpen = null;
      lastHeld = holding();
      if (!saved && !gone && (typed() || before)) { postKept[id] = lastHeld; postLeft = id; }
      else if (!gone) delete postKept[id];
    };
    showView({ id: "add-doc", title: live || o.item ? "Change this post" : "Write a post", sub: o.item ? "New, not published" : "", nodes: [form, ask, stick], focus: title, form: true, onLeave: leave });
    fullOn(tools, stick);
    postOpen = live1;
    /* A caret moved with no key and no tap (a screen reader, the handles of a selection) is followed too. */
    document.addEventListener("selectionchange", follow);
    sh.err = err;
    sh.finish = { typed: typed, save: send };
  }

  /* ---------- the microphone types into the post: the browser listens, the editor never records ---------- */

  var postRec = null;
  function postHush() {
    var r = postRec;
    postRec = null;
    if (!r) return;
    r.mic.setAttribute("aria-pressed", "false");
    try { r.rec.abort(); } catch (e) { /* already over */ }
  }
  function postMic(mic, body, tell) {
    if (postRec) { var on = postRec; try { on.rec.stop(); } catch (e) { postHush(); } return; }
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    var rec = null;
    try { rec = SR ? new SR() : null; } catch (e) { rec = null; }
    if (!rec) { tell(MIC_HELP); body.back(); return; }
    tell("");
    body.place();
    var mine = postRec = { rec: rec, mic: mic };
    var lang = document.documentElement.lang || navigator.language || "en-US";
    try { rec.lang = lang; rec.interimResults = false; rec.continuous = true; } catch (e) { /* a browser may refuse a setting */ }
    rec.onresult = function (ev) {
      if (postRec !== mine) return;
      for (var i = ev.resultIndex || 0; i < ev.results.length; i++) if (ev.results[i].isFinal !== false) body.speak(ev.results[i][0].transcript.trim() + " ");
    };
    rec.onerror = function (ev) {
      if (postRec !== mine) return;
      postHush();
      if (ev && (ev.error === "no-speech" || ev.error === "aborted")) return;
      tell(MIC_HELP);
    };
    rec.onend = function () { if (postRec === mine) postHush(); };
    var begin = function () {
      if (postRec !== mine) return;
      mic.setAttribute("aria-pressed", "true");
      announce("Listening\u2026");
      try { rec.start(); } catch (e) { postHush(); tell(MIC_HELP); }
    };
    /* On the device where the browser says it can, as the ask line does. */
    var avail = null;
    try { avail = typeof SR.available === "function" ? SR.available({ langs: [lang], processLocally: true }) : null; } catch (e) { avail = null; }
    if (avail && typeof avail.then === "function") avail.then(function (answer) { if (answer === "available") { try { rec.processLocally = true; } catch (e) { /* not supported */ } } begin(); }, begin);
    else begin();
  }

  /* ---------- the ways in: Add a post, a new post on the page, a tap on a post's body, and Quick changes ---------- */

  var postBaseForm = addDocView;
  addDocView = function (c, item) {
    if (c.kind === "posts") postView({ item: item || null });
    else postBaseForm(c, item);
  };
  function postCtx(node, body) {
    return { node: node, mark: body, kind: "postbody", key: body.closest("[data-hl-doc]").getAttribute("data-hl-doc"), slot: null, heading: "This post", note: "", sectionKey: null, sectionName: "", href: "", outDoc: null, alts: null };
  }
  var postBaseCtx = ctxFor;
  ctxFor = function (t) {
    var body = t && t.closest ? t.closest(BODY_MARK) : null;
    if (!body || body.closest("[data-hl-docout]") || !postDoc(body.closest("[data-hl-doc]").getAttribute("data-hl-doc"))) return postBaseCtx(t);
    return postCtx(postButton(body.closest("[data-hl-doc]").getAttribute("data-hl-doc")) || body, body);
  };
  var postMain = renderMain;
  renderMain = function () {
    var ctx = sh.ctx;
    if (!ctx || ctx.kind !== "postbody") { postMain(); return; }
    var doc = postDoc(ctx.key);
    if (!doc) return;
    leaveView();
    sh.base = "main";
    sh.view = "main";
    sh.mainId = "add-doc";
    postView({ doc: doc });
  };
  /* "Write a news post" (Quick changes): the screen for a new post, from any page. False on a site with no blog. */
  function openPostJob() {
    if (!st || dead || session || lay.busy || lay.frozen) return false;
    var c = null;
    (st.collections || []).forEach(function (x) { if (!c && x.kind === "posts" && x.canAdd) c = x; });
    if (!c && !((st.pages || []).some(function (p) { return p.path === "/blog"; }))) return false;
    openDocForm(c || { kind: "posts", word: "post", block: null, fields: [] }, null, c ? String(c.block) : null);
    return true;
  }

  /* Quick changes' own way in, with Back to its list. */
  var postQuickAdd = quickAdd;
  quickAdd = function (job) {
    if (job.go.screen !== "post") { postQuickAdd(job); return; }
    var from = sh.ctx;
    closeSheet({ noFocus: true });
    if (!openPostJob()) { openSheet(from, "quick"); postQuickAdd(job); return; }
    sh.quickCtx = from;
    sh.lastJob = job.id;
    sh.quickChild = sh.view;
    sh.back.hidden = false;
  };

  /* ---------- the post on its own page ---------- */

  function postButton(key) {
    var found = null;
    fur.hosts.forEach(function (h) { if (h.key === "body:" + key && h.btn) found = h.btn; });
    return found;
  }
  function focusPost(key) {
    var b = postButton(key);
    if (b) b.focus({ preventScroll: true });
  }
  /* The words are one tap away, and one Tab: a button of the editor's own stands under them. */
  var postBaseDraw = drawFurniture;
  drawFurniture = function () {
    postBaseDraw();
    if (!st || (st.draft && st.draft.published)) return;
    document.querySelectorAll(BODY_MARK).forEach(function (body) {
      var key = body.closest("[data-hl-doc]").getAttribute("data-hl-doc");
      if (!postDoc(key) || body.closest("[data-hl-docout]")) return;
      addButton(body, "body:" + key, "Change this post", "", function () { openThing(postCtx(postButton(key) || body, body)); });
    });
    furnitureShown();
  };
  /* The look of each part on the site (src/components/hl/PostBody.tsx; layers.test.ts keeps the two alike). */
  var POST_LOOK = {
    h2: "mt-12 font-ui text-card-title font-bold first:mt-0",
    h3: "mt-8 font-ui text-subhead font-bold first:mt-0",
    p: "mt-5 first:mt-0",
    ul: "mt-5 space-y-2 pl-6 marker:text-green first:mt-0 list-disc",
    ol: "mt-5 space-y-2 pl-6 marker:text-green first:mt-0 list-decimal",
    li: "pl-1",
    a: "text-inherit underline decoration-ink/35 underline-offset-quarter-em"
  };
  function postPiece(tag, runs) {
    var n = el(tag, POST_LOOK[tag]);
    postRuns(n, runs);
    Array.prototype.forEach.call(n.querySelectorAll("a"), function (a) { a.className = POST_LOOK.a; });
    return n;
  }
  /* The body as the draft has it, drawn as the published page will have it. A quote or a photo is the page's own. */
  function paintBodies() {
    document.querySelectorAll(BODY_MARK).forEach(function (body) {
      var key = body.closest("[data-hl-doc]").getAttribute("data-hl-doc");
      var doc = postDoc(key);
      if (!doc) return;
      if (!body.hlOrig) body.hlOrig = Array.prototype.slice.call(body.childNodes);
      var e = edits[key + "/body"] || pubs[key + "/body"];
      var parts = e && !showBefore && Array.isArray(e.value) ? e.value : null;
      if (e) body.setAttribute("data-hl-changed", edits[key + "/body"] ? "draft" : "publishing");
      else body.removeAttribute("data-hl-changed");
      if (!parts && !body.hlDrawn) return;
      clear(body);
      body.hlDrawn = !!parts;
      if (!parts) { body.hlOrig.forEach(function (n) { body.appendChild(n); }); return; }
      var were = Array.isArray(doc.body.value) ? doc.body.value : [];
      HLPost.nodesFromBody(parts).forEach(function (n) {
        if (n.kind === "fixed") {
          var at = -1;
          were.forEach(function (p, i) { if (at < 0 && same(p, n.part)) at = i; });
          if (at >= 0 && body.hlOrig[at]) body.appendChild(body.hlOrig[at].cloneNode(true));
        } else if (n.kind === "p") n.runs.forEach(function (runs) { body.appendChild(postPiece("p", runs)); });
        else if (n.kind === "h") body.appendChild(postPiece(n.level === 3 ? "h3" : "h2", n.runs[0] || []));
        else {
          var list = el(n.kind, POST_LOOK[n.kind]);
          n.runs.forEach(function (runs) { list.appendChild(postPiece("li", runs)); });
          body.appendChild(list);
        }
      });
    });
  }
  var postBasePaint = paintAll;
  paintAll = function () {
    paintBodies();
    postBasePaint();
  };`;

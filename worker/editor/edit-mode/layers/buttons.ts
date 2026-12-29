// The buttons layer of the owner's editor (build 13, pull request 2), put in at /*HL_BUTTONS*/: a section's row of buttons (add,
// remove, move), **Where it goes**, a collection's "Taken out" list with Put back, and the one line under a post's title.
// Runs inside the editor's own function (script.ts), after the lists layer; the demo has a twin in ../try-it/layers/.
// Same rules as script.ts: plain ES2020, no backticks or dollar-brace, nodes only through createElement and textContent.
export const BUTTONS_SCRIPT = String.raw`  /* ---------- where a button goes (build 13) ---------- */

  function linkTo() { return (st && st.linkTo) || { spots: [], files: [], booking: false, demo: false }; }
  function uploadName(src) {
    var found = null;
    ((st && st.uploads) || []).forEach(function (u) { if ("upload:" + u.id === src) found = u.name; });
    return found === null ? undefined : found;
  }
  function spotHeading(path, anchor) {
    var found = linkTo().spots.filter(function (s) { return s.page === path && s.anchor === anchor; })[0];
    return found ? found.heading : undefined;
  }
  placeOf = function (href) {
    return HLWords.placeName(href, ((st && st.pages) || []).concat(PLACES), { upload: uploadName, spot: spotHeading });
  };
  /* A chosen place that is not saved yet: a spot has no address until then, so it keeps its own words. */
  function destWords(dest) {
    return dest.href === undefined ? dest.words : placeOf(dest.href);
  }

  var baseShowView = showView;
  showView = function (spec) {
    sh.backTo = spec.backTo || null;
    baseShowView(spec);
    if (sh.backTo) sh.back.hidden = false;
  };
  var baseBackToMain = backToMain;
  backToMain = function () {
    var back = sh.backTo;
    sh.backTo = null;
    if (back) back();
    else baseBackToMain();
  };

  /* A screen of plain rows, one to a line, with an error line under them. */
  function placeScreen(id, title, sub, nodes, backTo) {
    var err = el("p", "err");
    err.setAttribute("role", "alert");
    showView({ id: id, title: title, sub: sub, nodes: nodes.concat([err]), backTo: backTo, form: true });
    return err;
  }
  /* A box, its label and the button that uses it. check answers the address to keep, or the reason it cannot be. */
  function addressBox(host, id, type, label, use, check, pick) {
    var box = el("input", "");
    box.id = id;
    box.setAttribute("type", type);
    box.setAttribute("maxlength", "300");
    box.setAttribute("autocomplete", "off");
    var lab = el("label", "fld", label);
    lab.setAttribute("for", id);
    var err = errLine();
    var go = function () {
      var made = check(box.value.trim());
      if (made.problem) pick.tell("");
      boxErr(box, err, made.problem || "");
      if (made.problem) return;
      pick({ href: made.href }, button1);
    };
    var button1 = button(use, "primary", go);
    box.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); go(); } });
    box.addEventListener("input", function () { if (err.textContent) boxErr(box, err, ""); });
    var acts = el("div", "acts");
    acts.appendChild(button1);
    host.appendChild(lab);
    host.appendChild(box);
    host.appendChild(err);
    host.appendChild(acts);
    return box;
  }
  function choice(host, label, key, run, why, pressed) {
    var b = addAct(host, label, run, why || "", key);
    if (pressed !== undefined) b.setAttribute("aria-pressed", String(pressed));
    return b;
  }

  /* **Where it goes**: one plain row for each kind of place. opts: { now: the address now or "", sub, root: this is the sheet's first
     screen, backTo, at: the row focus comes back to, save: function (dest, tell, control), off }. dest is { href } or { spot: { page, block }, words }. The screen is the
     same for a button and for a link inside words: only save differs, and off (words only) takes the link away again. */
  function whereView(opts) {
    var now = opts.now || "";
    var links = linkTo();
    var host = el("div", "");
    var all = host;
    var err = null;
    var tell = function (text) { if (err) err.textContent = text; };
    var pick = function (dest, control) {
      tell("");
      opts.save(dest, tell, control);
    };
    pick.tell = tell;
    /* Back from a kind of place comes to the row that opened it. */
    var sub = function (key, title, nodes, back) {
      err = placeScreen("where-" + title, title, opts.sub, nodes, back || function () { whereView(Object.assign({}, opts, { at: key })); });
    };

    var pages = (st && st.pages) || [];
    var spots = links.spots;
    var facts = st && st.business ? st.business.facts : null;
    var call = function (v) {
      var digits = v.replace(/[^0-9]/g, "");
      if (!HLPristine.isPhone(v) || digits.length < 7) return { problem: "That doesn't look like a phone number. Use numbers, like 555 0142." };
      return { href: "tel:" + (v.charAt(0) === "+" ? "+" : "") + digits };
    };
    var mail = function (v) {
      return HLPristine.isEmail(v) ? { href: "mailto:" + v } : { problem: "That doesn't look like an email address." };
    };
    /* Where it goes now is always in the list: a place none of the rows below stands for gets one of its own, beside the pages. */
    var spotNow = spots.some(function (s) { return s.anchor !== null && now === s.page + "#" + s.anchor; }) || pages.concat(PLACES).some(function (p) { return now.indexOf(p.path + "#") === 0; });
    var known = now === "" || spotNow || now === links.demo || now === "@booking" || /^(?:tel:|mailto:|https?:|upload:|\/files\/)/i.test(now) || pages.some(function (p) { return p.path === now; });
    /* The demo's sample page is a site of one page: a page its own buttons go to is a place for a new button too. */
    var linked = Array.prototype.map.call(document.querySelectorAll("main a[href^='/']"), function (a) { return a.getAttribute("href"); });
    var rows1 = pages.concat(PLACES.filter(function (p) { return linked.indexOf(p.path) >= 0 && !pages.some(function (q) { return q.path === p.path; }); }));
    if (!known && !rows1.some(function (p) { return p.path === now; })) rows1 = rows1.concat({ path: now, name: placeOf(now) });
    if (rows1.length > 0) {
      var group = el("div", "grp");
      group.setAttribute("role", "group");
      group.setAttribute("aria-labelledby", "hl-goes-label");
      var lab = el("p", "cl", "One of your pages");
      lab.id = "hl-goes-label";
      group.appendChild(lab);
      rows1.forEach(function (p) {
        var b = button(p.name, "act", function () { pick({ href: p.path }, b); });
        b.setAttribute("aria-pressed", String(p.path === now));
        group.appendChild(b);
      });
      host.appendChild(group);
    }
    /* The other kinds of place stand under a name of their own, so none of them reads as one more page. */
    if (rows1.length > 0) {
      var rest = el("div", "grp other");
      rest.setAttribute("role", "group");
      rest.setAttribute("aria-labelledby", "hl-goes-other");
      var restLab = el("p", "cl", "Or somewhere else");
      restLab.id = "hl-goes-other";
      rest.appendChild(restLab);
      host.appendChild(rest);
      host = rest;
    }
    var spotPages = function (at) {
      var rows = el("div", "");
      var from = null;
      pages.concat(PLACES).forEach(function (p) {
        var here = spots.filter(function (s) { return s.page === p.path; });
        if (here.length === 0) return;
        var row = choice(rows, p.name, "spot-page", function () {
          var parts = el("div", "");
          here.forEach(function (s) {
            choice(parts, s.heading, "spot-part", function () { pick({ spot: { page: s.page, block: s.block }, words: p.name + ", at \u201c" + s.heading + "\u201d" }); }, "", s.anchor !== null && now === s.page + "#" + s.anchor);
          });
          sub("spot", "A spot on " + p.name, [parts], function () { spotPages(p.path); });
        });
        if (at === p.path) from = row;
      });
      sub("spot", "Pick the page", [rows]);
      if (from) { from.focus({ preventScroll: true }); showNear(from); }
    };
    choice(host, "A spot on a page", "spot", function () { spotPages(""); }, spots.length === 0 ? "None of your pages has a headed part to go to." : "", spotNow);
    if (links.demo) choice(host, "The demo", "demo", function () { pick({ href: links.demo }); }, "", now === links.demo);

    /* The site's own number and email are said in the row, so a tap never saves one the owner has not seen. */
    var reach = function (key, typed, own, says, other, title, id, type, label, use, check) {
      var mine = typed && own.href ? own.href : "";
      if (mine) choice(host, says + " " + typed, key + "-own", function () { pick({ href: mine }); }, "", now === mine);
      choice(host, mine ? other : title, key, function () {
        var rows = el("div", "");
        var box = addressBox(rows, id, type, label, use, check, pick);
        if (now !== mine && new RegExp("^" + (type === "tel" ? "tel" : "mailto") + ":", "i").test(now)) box.value = now.replace(/^[a-z]+:/i, "").replace(/\?.*$/, "");
        sub(key, mine ? other : title, [rows]);
      }, "", now !== mine && now.toLowerCase().indexOf(type === "tel" ? "tel:" : "mailto:") === 0);
    };
    var phone = facts && typeof facts.phone === "string" ? facts.phone.trim() : "";
    var email = facts && typeof facts.email === "string" ? facts.email.trim() : "";
    reach("call", phone, call(phone), "Call", "Call another number", "Call a number", "hl-goes-phone", "tel", "Phone number", "Use this number", call);
    reach("email", email, mail(email), "Email", "Email another address", "Send an email", "hl-goes-email", "email", "Email address", "Use this email", mail);
    var files = function () {
      var rows = el("div", "");
      var seen = 0;
      ((st && st.uploads) || []).forEach(function (u) {
        if (u.kind !== "pdf") return;
        seen++;
        choice(rows, u.name, "file-pick", function () { pick({ href: "upload:" + u.id }); }, "", now === "upload:" + u.id);
      });
      links.files.forEach(function (f) {
        /* A file of the owner's that is on the site already is in the list above, under its own name. */
        var mine = ((st && st.uploads) || []).some(function (u) { return u.kind === "pdf" && f.name.indexOf("-" + u.id + ".pdf") > 0; });
        if (mine) return;
        seen++;
        choice(rows, f.name, "file-pick", function () { pick({ href: f.href }); }, "", now === f.href);
      });
      if (seen === 0) rows.appendChild(el("p", "snote", FILES_ON && filesOn() ? "You have no PDF yet. Add one under Files, then come back here." : "There is no PDF on your site yet. Huston Logic can add one for you."));
      if (seen === 0 && FILES_ON && filesOn()) choice(rows, "Add a file", "file-add", function () {
        filesView(sh.ctx);
        /* Back comes here again, with the new file in the list and nothing typed before it lost. */
        sh.backTo = files;
        sh.back.hidden = false;
      });
      sub("file", "One of your files", [rows]);
    };
    choice(host, "One of your files", "file", files, "", /^(\/files\/|upload:)/.test(now));

    var url = addressBox(host, "hl-goes-url", "url", "Web address", "Use this address", function (value) {
      /* An address typed without its https:// just works, as in the other address boxes. */
      var v = HLAddress.tidyAddress(value);
      return /^https:\/\/\S+$/.test(v) && v.length <= 300 ? { href: v } : { problem: "Type a web address that starts with https:// and is at most 300 characters." };
    }, pick);
    url.setAttribute("placeholder", "https://");
    if (/^https?:\/\//.test(now)) url.value = now;
    if (links.booking) choice(host, "Your booking link", "booking", function () { pick({ href: "@booking" }); }, "", now === "@booking");

    var nodes = [];
    if (now !== "") nodes.push(el("p", "snote", /^(tel|mailto):/i.test(now) ? placeOf(now) + "." : "Goes to: " + placeOf(now)));
    nodes.push(all);
    err = errLine();
    nodes.push(err);
    if (opts.off && now !== "") {
      var off = button("Take the link off", "", function () { opts.off(tell, off); });
      off.setAttribute("data-act", "unlink");
      nodes.push(off);
    }
    showView({ id: opts.root ? "goes" : "where", title: now === "" ? "Where it goes" : "Change where it goes", sub: opts.sub, nodes: nodes, backTo: opts.backTo || null, form: true, focus: opts.at ? all.querySelector('[data-act="' + opts.at + '"]') : null });
    if (opts.at) showNear(ui.root.activeElement);
  }

  /* A button that is on the page: the place saves at once, as one change. A link in words brings its own saving (layers/format.ts, askWhere). */
  linkView = function (ctx) {
    if (ctx.words) { whereView(Object.assign({ root: true }, ctx.words)); return; }
    var slot = ctx.slot;
    var busy = false;
    whereView({ now: currentHref(slot) || "", sub: quoted(slot), root: true, save: function (dest, tell) {
      if (busy) return;
      /* The place it goes to already: nothing to save. */
      if (dest.href !== undefined && dest.href === currentHref(slot)) { closeSheet({}); return; }
      busy = true;
      var body = { page: slot.target, pointer: hrefPointer(slot), value: dest.href === undefined ? null : dest.href };
      if (dest.spot) body.spot = dest.spot;
      api("POST", "/owner/edit/draft", body).then(function (res) {
        busy = false;
        if (!res.ok) { tell(whyNot(res, "That wasn't saved")); return; }
        return kept(res, function () {
          closeSheet({ noFocus: true });
          if (slot.node.isConnected) { stopOf(slot.node).focus({ preventScroll: true }); pop(slot.node); }
          announce(CHANGED);
        });
      }).catch(function (e) {
        busy = false;
        if (isSignin(e)) { closeSheet({ noFocus: true }); signedOut(); } else tell(lostWords(e));
      });
    } });
  };

  /* ---------- a section's row of buttons ---------- */

  function rowOf(sectionKey) {
    return listsOf(sectionKey).filter(function (l) { return l.row; })[0] || null;
  }
  /* Why a section has no room for one more, in one line; "" where it has. */
  function noRoomWhy(sectionKey) {
    if (sectionKey === null || sectionKey === undefined) return "";
    var none = ((st && st.noButtons) || []).filter(function (n) { return String(n.block) === String(sectionKey); })[0];
    if (none) return none.reason;
    var list = rowOf(sectionKey);
    return "";
  }
  /* A third button: which of the two it takes the place of. That one is opened, to say something else and go somewhere else. */
  function whichView(ctx) {
    var key = String(ctx.sectionKey);
    var here = pageButtons().filter(function (b) { return b.slot ? String(b.slot.full).indexOf("/blocks/" + key + "/") === 0 : String(b.list.block) === key; });
    var host = el("div", "");
    /* Their names are on the two right under the question. */
    host.appendChild(el("p", "snote", HLLimits.twoButtonsLine([])));
    here.forEach(function (b, i) {
      addAct(host, cut(b.says, 40), function () {
        /* One that is not on the page yet has a screen of its own. */
        if (!b.slot) { openButton(b.list, b.list.added.filter(function (a) { return addedRef(a) === b.ref; })[0] || null); return; }
        closeSheet({ noFocus: true });
        afterPop(function () { var now = b.slot.node.isConnected ? ctxFor(b.slot.node) : null; if (now) openThing(now); });
      }, "", "replace-" + i);
    });
    host.appendChild(el("p", "help", "Tap one to change what it says and where it goes."));
    showView({ id: "which-button", title: "Add a button", sub: ctx.sectionName, tall: true, nodes: [host] });
  }
  function addedLabel(added) {
    var found = "";
    added.fields.forEach(function (f) { if (/\/action\/label$/.test(f.pointer)) found = f.value; });
    return String(found).replace(/\s*[\u2192\u2198\u2193]$/, "");
  }
  /* How the list names a button that is not published yet: by its place where the part is new too. */
  function addedRef(added) { return added.at === undefined ? "@" + added.id : added.at; }
  function labelPointer(list, ref) { return "/blocks/" + list.block + "/content" + list.pointer + "/" + ref + "/action/label"; }

  /* The Button screen of a button that is new or not published: its words, then where it goes, then Save as one change.
     made: { list, added (null for a new one), label, dest } */
  function buttonView(made) {
    var list = made.list;
    var added = made.added;
    var label = el("input", "");
    label.id = "hl-button-words";
    label.setAttribute("type", "text");
    label.setAttribute("maxlength", "40");
    label.setAttribute("autocomplete", "off");
    label.value = made.label;
    label.addEventListener("input", function () { made.label = label.value; boxErr(label, labelErr, ""); err.textContent = ""; });
    var lab = el("label", "fld", "What the button says");
    lab.setAttribute("for", label.id);
    var labelErr = errLine();
    var err = errLine();
    var host = el("div", "");
    host.appendChild(lab);
    host.appendChild(label);
    host.appendChild(labelErr);
    var goes = button(made.dest ? "Where it goes: " + destWords(made.dest) : "Where it goes", "act goesrow", function () {
      whereView({ now: made.dest && made.dest.href ? made.dest.href : "", sub: list.where, backTo: function () { buttonView(made); }, save: function (dest) { made.dest = dest; made.changed = true; buttonView(made); } });
    });
    goes.setAttribute("data-act", "goes");
    host.appendChild(goes);
    var busy = false;
    var save = button("Save", "primary", function () {
      if (busy) return;
      var says = label.value.trim();
      if (says === "") { err.textContent = ""; boxErr(label, labelErr, added ? HLWords.EMPTY_BUTTON : "Write what the button says."); return; }
      if (!made.dest) { err.textContent = "Choose where the button goes."; goes.focus({ preventScroll: true }); return; }
      busy = true;
      var done = function (res) {
        closeSheet({ noFocus: true });
        announce(added ? "Changed the new button, not published." : "Added the new button, not published.");
        var ref = added ? addedRef(added) : res && typeof res.id === "string" ? res.id : null;
        focusStrip(list, ref);
        /* A sheet that closes steps back in the browser's history, which puts the page back where it was: then the button is brought into view once more. */
        if (sh.ignorePop > 0) window.addEventListener("popstate", function () { window.requestAnimationFrame(function () { if (!sh.open && !session) focusStrip(list, ref); }); }, { once: true });
      };
      var tell = function (text) { busy = false; err.textContent = text; };
      if (!added) {
        var action = { label: says };
        if (made.dest.href === undefined) action.spot = made.dest.spot;
        else action.href = made.dest.href;
        layoutCall({ action: "add-item", block: list.block, list: list.pointer, content: { action: action } }, done, tell).then(function () { busy = false; });
        return;
      }
      /* A button added earlier: its words, its place, or both in the one request, so one Save is one change. */
      var pointer = labelPointer(list, addedRef(added));
      var reworded = says !== addedLabel(added);
      if (!reworded && !made.changed) { done(); return; }
      var body = { page: pagePath, pointer: pointer, value: says };
      if (made.changed) {
        body = { page: pagePath, pointer: pointer.replace(/label$/, "href"), value: made.dest.href === undefined ? null : made.dest.href };
        if (made.dest.href === undefined) body.spot = made.dest.spot;
        if (reworded) body.label = says;
      }
      api("POST", "/owner/edit/draft", body).then(function (r) {
        if (!r.ok) { tell(whyNot(r, "That wasn't saved")); return; }
        return kept(r, done);
      }).catch(function (e) { busy = false; if (isSignin(e)) signedOut(); else err.textContent = lostWords(e); });
    });
    label.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); save.click(); } });
    var acts = el("div", "acts");
    acts.appendChild(save);
    host.appendChild(acts);
    host.appendChild(err);
    /* A move keeps this screen, with what is typed in it, and focus on the move there is now. */
    if (added) rowActs(host, list, addedRef(added), function (run) { run(); }, null, function (ref) {
      var live = freshList(list) || list;
      live.where = list.where;
      var here = live.added.filter(function (a) { return addedRef(a) === ref; })[0] || added;
      buttonView(Object.assign({}, made, { list: live, added: here, moved: true }));
    });
    var at = made.moved ? host.querySelector('[data-act="button-move"]') : null;
    made.moved = false;
    showView({ id: "button", title: added ? "This button" : "New button", sub: list.where, nodes: [host], form: true, focus: at || (made.label === "" ? label : goes), backTo: made.back || null });
  }
  /* Remove, and with two buttons the one move there is. first runs before the move (the words being typed are kept), drop before Remove (they are not: the button goes); after draws the screen again after a move. */
  function rowActs(host, list, ref, first, drop, after) {
    var why = lay.frozen ? FROZEN : "";
    var here = list.refs.indexOf(ref);
    if (list.refs.length > 1 && here >= 0) {
      var up = here > 0;
      addAct(host, up ? "Put this button first" : "Put this button second", function () { first(function () { moveItem(list, ref, up ? "up" : "down", after); }); }, why, "button-move");
    }
    addAct(host, "Remove this button", function () { (drop || first)(function () { removeItem(list, ref); }); }, why, "button-out");
  }
  /* ---------- a section's own button: the one its design brings, which some designs may do without ---------- */

  function ownPointer(slot) { return slot.ptr.replace(/\/label$/, ""); }
  /* The own buttons a change takes out: { pointer, slot, going (it is in a change being published) }. */
  function ownOuts() {
    var out = [];
    slots.forEach(function (s) {
      if (!s.field.ownButton || s.target !== pagePath || !s.node.isConnected) return;
      var key = s.full.replace(/\/label$/, "");
      var e = edits[key] || pubs[key];
      if (e && e.value === null) out.push({ pointer: key, slot: s, going: !edits[key] });
    });
    return out;
  }
  function ownAnchor(slot) { return slot.node.closest("a[href],button") || slot.node; }
  function ownSays(slot) { return "\u201c" + cut(visible(slot, shown(slot)), 40) + "\u201d"; }
  /* Why a section's own button cannot be taken out, or "". A part that cannot be hidden is not told to be. */
  function ownWhy(slot) {
    if (lay.frozen) return FROZEN;
    if (slot.field.ownButton === "needed") return HLWords.neededButton(!!ownHide(slot));
    return "";
  }
  /* The section a needed button is in, where it can be hidden instead. */
  function ownHide(slot) {
    var m = /^\/blocks\/([^\/]+)\//.exec(slot.full);
    var e = m ? entryByKey(m[1]) : null;
    return e && !e.removed && !e.hidden && !hideWhyOf(e) ? e : null;
  }
  function ownCall(route, body, done, fail) {
    var turn = waits(Object.assign({ route: route }, body), function () { return ownCall(route, body, done, fail); });
    if (turn) return turn;
    lay.busy = true;
    fail("");
    return api("POST", "/owner/edit/" + route, body).then(function (res) {
      if (!res.ok) { lay.busy = false; update(); fail(whyNot(res, "That wasn't changed")); return false; }
      return kept(res, done);
    }).catch(function (err) { lay.busy = false; update(); failed(err, fail); return false; });
  }
  function takeOutOwn(slot) {
    var full = slot.full.replace(/\/label$/, "");
    return ownCall("draft", { page: slot.target, pointer: ownPointer(slot), value: null }, function () {
      closeSheet({ noFocus: true });
      /* A part that is not on the site yet is held whole, so its button is gone from it. */
      announce("Took out the button, not published. " + (full.indexOf("/blocks/@") === 0 ? "Undo brings it back." : "Take back is where it was."));
      var strip = lay.itemBars["own:" + full];
      if (strip) (strip.restore || strip.label).focus();
      else focusMark(full.split("/")[2]);
    }, sheetSay);
  }
  function takeBackOwn(slot) {
    return ownCall("revert", { page: slot.target, pointer: ownPointer(slot) }, function () {
      announce("Took back the button.");
      stopOf(slot.node).focus({ preventScroll: true });
    }, say);
  }
  function drawOwnOuts() {
    document.querySelectorAll("[data-hl-ownout]").forEach(function (n) { n.removeAttribute("data-hl-ownout"); n.removeAttribute("data-hl-item"); });
    if (!pageEl || !st) return;
    ownOuts().forEach(function (o) {
      var at = ownAnchor(o.slot);
      at.setAttribute("data-hl-item", "removed");
      at.setAttribute("data-hl-ownout", "");
      var made = itemHost(at, "own:" + o.pointer);
      lay.itemBars["own:" + o.pointer] = thinBar(made.outer, made.root, "Button taken out, not published", ownSays(o.slot), "Take back", function () { takeBackOwn(o.slot); });
      at.parentNode.insertBefore(made.outer, at);
    });
  }
  /* Remove this button, and for a part that needs its button what can be done instead. */
  function ownActs(host, slot, first, drop) {
    addAct(host, "Remove this button", function () { drop(function () { takeOutOwn(slot); }); }, ownWhy(slot), "button-out");
    var e = slot.field.ownButton === "needed" && !lay.frozen ? ownHide(slot) : null;
    if (e) addAct(host, "Hide this part", function () { first(function () { toggleSection(e, true, true); }); }, "", "part-hide");
  }
  emptyWhy = function (slot) {
    var it = itemOf(slot);
    return (slot.field.ownButton ? ownWhy(slot) === "" : !!it && it.list.row) ? HLWords.EMPTY_BUTTON : "This line can't be empty.";
  };

  /* Every button of this page that shows, new ones too: { says, slot, list, ref }. */
  function pageButtons() {
    var out = [];
    slots.forEach(function (s) {
      if (s.target !== pagePath || !s.node.isConnected || !linkable(s) || s.node.closest("[data-hl-item=removed],[data-hl-sect=hidden]")) return;
      var it = itemOf(s);
      var list = it && it.list.row ? freshList(it.list) : null;
      if (list || s.field.ownButton) out.push({ says: visible(s, shown(s)), slot: s, list: list, ref: list ? it.ref : null });
    });
    ((st && st.lists) || []).forEach(function (l) { if (l.row) l.added.forEach(function (a) { if (!drawnButton(l, a)) out.push({ says: addedLabel(a), slot: null, list: l, ref: addedRef(a) }); }); });
    return out;
  }
  freeButton = function (name, asked) {
    var ctx = line.chip.on ? line.ctx : null;
    var all = pageButtons();
    var tapped = ctx && ctx.slot ? all.filter(function (b) { return b.slot && b.slot.full === ctx.slot.full; }) : [];
    var found = name === "" ? tapped : all.filter(function (b) { return freeWords(b.says) === name; });
    if (found.length > 1 && tapped.length === 1 && found.indexOf(tapped[0]) >= 0) found = tapped;
    /* None of that name, or two of them: the words are for the ask. */
    if (found.length !== 1) return asked ? false : null;
    var b = found[0];
    var what = "Took out the button \u201c" + cut(b.says, 40) + "\u201d.";
    if (b.list) return freeAct(function () { return removeItem(b.list, b.ref); }, what);
    var why = ownWhy(b.slot);
    return why ? freeWhy(why) : freeAct(function () { return takeOutOwn(b.slot); }, what);
  };

  function openButton(list, added) {
    var wrap = wrapOf(String(list.block));
    if (!wrap) return;
    var back = sh.open && sh.view === "more" ? function () { moreView(sh.ctx); } : sh.open && sh.view === "main" ? function () { renderMain(); } : null;
    if (!sh.open) openSheet(sectionCtx(wrap, String(list.block)));
    var live = freshList(list) || list;
    live.where = sectionName(wrap, String(list.block));
    buttonView({ list: live, added: added, label: added ? addedLabel(added) : "", dest: added && added.href ? { href: added.href } : null, changed: false, back: back });
  }

  var baseAddItem = addItem;
  addItem = function (list) {
    if (!list.row) { baseAddItem(list); return; }
    if (session) { afterWords(function () { openButton(list, null); }); return; }
    if (lay.busy) { inTurn(function () { if (!lay.busy) addItem(freshList(list) || list); }); return; }
    if (!lay.frozen) openButton(list, null);
  };
  var baseAddLabel = addLabel;
  addLabel = function (list) { return list.row ? "Add a button" : baseAddLabel(list); };
  /* A row of buttons has no Add at its end and no dots: a button is changed where it is. */
  var baseDrawList = drawList;
  drawList = function (list) { if (!list.row) baseDrawList(list); };

  /* A section's own screen offers it where there is room; More says why where there is none. */
  var baseSectionMain = sectionMain;
  sectionMain = function (body, ctx) {
    baseSectionMain(body, ctx);
    var list = rowOf(ctx.sectionKey);
    if (list && !lay.frozen) addAct(body, "Add a button", function () { if (list.canAdd) addItem(list); else whichView(ctx); }, "", "add-buttons");
  };
  var baseAddRows = addRows;
  addRows = function (ctx) {
    var out = baseAddRows(ctx);
    var e = ctx.sectionKey !== null && !ctx.bare ? entryByKey(ctx.sectionKey) : null;
    if (!e || e.removed || lay.frozen || out.some(function (a) { return a.key === "add-buttons"; })) return out;
    var why = noRoomWhy(ctx.sectionKey);
    if (why) out.push({ label: "Add a button", key: "add-buttons", why: why, run: function () {} });
    else if (rowOf(ctx.sectionKey)) out.push({ label: "Add a button", key: "add-buttons", why: "", run: function () { whichView(ctx); } });
    return out;
  };

  /* An item's own sheet and More, for a button: remove it or move it, never hide. */
  var baseItemPairs = itemPairs;
  itemPairs = function (host, ctx) {
    var here = itemHere(ctx);
    if (!here && ctx.slot && ctx.slot.field.ownButton) {
      var now = function (run) { run(); };
      ownActs(host, ctx.slot, now, now);
      return true;
    }
    if (!here || !here.list.row) return baseItemPairs(host, ctx);
    rowActs(host, here.list, here.ref, function (run) { run(); });
    return true;
  };
  /* The words of a button being typed have Remove and Move under them. */
  var baseWordActs = wordActs;
  wordActs = function (host, slot, done, cancel, bold) {
    baseWordActs(host, slot, done, cancel, bold);
    var it = itemOf(slot);
    var list = it && it.list.row ? freshList(it.list) : null;
    if (!list && !slot.field.ownButton) return;
    var row = el("div", "rowacts");
    var keep = function (run) { afterWords(run); };
    var drop = function (run) {
      if (!session || session.saving) return;
      if (session.card) cardCancel();
      else finishEdit(false);
      run();
    };
    if (list) rowActs(row, list, it.ref, keep, drop);
    else ownActs(row, slot, keep, drop);
    host.appendChild(row);
  };

  /* A button added and not published yet stands where it will be, in the look it will have; it opens its screen again. */
  function focusStrip(list, ref) {
    var block = list.block;
    var found = null;
    fur.hosts.forEach(function (h) { if (h.btn && h.key && h.key.indexOf("button:" + block + "|") === 0 && (ref === null || h.key === "button:" + block + "|" + ref)) found = h; });
    var live = found ? null : freshList(list);
    var node = live && live.refs.length > 0 && inNew(live) ? itemNode(live, ref === null ? live.refs[live.refs.length - 1] : ref) : null;
    var first = node ? firstSlotIn(node) : null;
    if (first) { stopOf(first.node).focus({ preventScroll: true }); return; }
    if (!found) { focusMark(block); return; }
    found.outer.scrollIntoView({ block: "center", behavior: "auto" });
    found.btn.focus({ preventScroll: true });
  }
  /* Where a section's words end: after its last words that show, and after the whole of a list or a folded answer they are in. */
  function underWords(wrap, list) {
    var marks1 = wrap.querySelectorAll("[data-hl-f]");
    var last = lastOf(Array.prototype.filter.call(wrap.querySelectorAll("[data-hl-f]"), function (n) { return n.getClientRects().length > 0; }));
    if (!last) return null;
    /* An item of a list: what holds the items, unless that holds the section's heading too. */
    ((st && st.lists) || []).forEach(function (l) {
      if (l.block !== list.block || l.row) return;
      var els = itemEls(wrap, l.pointer).els;
      Object.keys(els).forEach(function (k) { if (els[k].contains(last)) last = els[k].parentNode.contains(marks1[0]) ? els[k] : els[k].parentNode; });
    });
    var up = last.parentElement;
    while (up && up !== wrap) {
      if (/^(A|UL|OL|DL|LI|DETAILS)$/.test(up.tagName)) last = up;
      up = up.parentElement;
    }
    return last;
  }
  /* The section's buttons that show now, its own first: a new one stands after the last of them, in their row. */
  function shownButtons(list) {
    var base = "/blocks/" + list.block + "/content";
    return pageButtons().filter(function (b) { return b.slot && b.slot.full.indexOf(base) === 0 && b.slot.node.getClientRects().length > 0; }).map(function (b) { return ownAnchor(b.slot); });
  }
  /* What is painted behind a thing: the nearest color under it. */
  function behind(node) {
    for (var n = node; n; n = n.parentElement) {
      var paint = getComputedStyle(n).backgroundColor;
      if (!/^(transparent|rgba\(.*, 0\))$/.test(paint)) return paint;
    }
    return "";
  }
  var LOOK_STYLES = ["font-family", "font-size", "font-weight", "font-style", "letter-spacing", "text-transform", "line-height", "color", "background-color", "background-image", "box-shadow", "min-height"].concat(
    ["top", "right", "bottom", "left"].reduce(function (all, side) { return all.concat("padding-" + side, "border-" + side + "-width", "border-" + side + "-style", "border-" + side + "-color"); }, []),
    ["top-left", "top-right", "bottom-right", "bottom-left"].map(function (corner) { return "border-" + corner + "-radius"; }));
  /* The site's own look for it, read off a button of the page (one in the same section first). With none to copy: a plain filled button, or underlined words. */
  function lookLike(btn, look, wrap, at) {
    var all = Array.prototype.filter.call(document.querySelectorAll("[data-hl-look=" + look + "]"), function (n) { return n.getClientRects().length > 0; });
    var from = all.filter(function (n) { return wrap.contains(n); })[0] || all[0];
    btn.classList.add(look);
    /* With only the other look on the page, that one's letters. */
    var like = from || document.querySelector("[data-hl-look]");
    if (like) {
      var now = getComputedStyle(like);
      (from ? LOOK_STYLES : LOOK_STYLES.slice(0, 5)).forEach(function (name) { btn.style.setProperty(name, now.getPropertyValue(name)); });
    }
    /* Words with nothing painted behind them are only readable on the background they were made for. */
    if (look === "link" && (!from || behind(from) !== behind(at))) btn.style.color = getComputedStyle(at).color;
  }
  /* In a new part whose design shows buttons, a button is drawn in its place like any other. */
  function drawnButton(list, added) { return added.at !== undefined && !!itemNode(list, added.at); }
  function drawButtons(list) {
    var wrap = wrapOf(String(list.block));
    if (!wrap || list.added.length === 0 || lay.frozen) return;
    var beside = shownButtons(list);
    var row = beside.length > 0 ? beside[beside.length - 1] : underWords(wrap, list);
    if (!row) return;
    /* The Add under a list belongs to the list, so the button stands after it. */
    while (row.nextElementSibling && /^add:/.test(row.nextElementSibling.getAttribute("data-hl-strip") || "")) row = row.nextElementSibling;
    var order = list.added.filter(function (a) { return !drawnButton(list, a); }).map(addedRef).sort(function (a, b) { return list.refs.indexOf(a) - list.refs.indexOf(b); });
    order.slice().reverse().forEach(function (ref) {
      var added = list.added.filter(function (a) { return addedRef(a) === ref; })[0];
      if (!added) return;
      var made = putAfter(row, "button:" + list.block + "|" + addedRef(added));
      var line = el("div", "newbtn");
      var says = addedLabel(added);
      made.btn = button(says, "sitelook", function () { afterWords(function () { openButton(list, added); }); });
      made.btn.setAttribute("aria-label", "New button, not published: " + says);
      /* A section's first button is the filled one, any after it words with a line under them: the site's own rule (rowLook). */
      lookLike(made.btn, beside.length + order.indexOf(ref) === 0 ? "button" : "link", wrap, row.parentElement || wrap);
      made.key = "button:" + list.block + "|" + addedRef(added);
      line.appendChild(made.btn);
      line.appendChild(el("span", "newtag", "New, not published"));
      made.root.appendChild(line);
    });
  }
  var buttonsBaseApply = applyLists;
  applyLists = function () {
    var kept1 = st ? st.lists : null;
    /* No copy of a button is drawn from its neighbour: its place and its look are its own. */
    if (st && Array.isArray(kept1)) st.lists = kept1.map(function (l) { return l.row ? Object.assign({}, l, { added: [], refs: l.refs.filter(function (r) { return typeof r === "number"; }) }) : l; });
    buttonsBaseApply();
    if (st) st.lists = kept1;
    drawOwnOuts();
    if (pageEl && st && !showBefore && !(st.draft && st.draft.published)) (kept1 || []).forEach(function (l) { if (l.row) drawButtons(l); });
  };

  /* ---------- a title typed where it is listed (design 5.5) ---------- */

  var TITLE_OF = { posts: "post's title", team: "team member's name", events: "event's name", videos: "video's title", episodes: "episode's title" };
  var baseChangeWords = changeWords;
  changeWords = function (slot, ctx) {
    baseChangeWords(slot, ctx);
    var m = /^item:(posts|team|events|videos|episodes)\//.exec(String(slot.target));
    var host = m && session ? session.card || ui.tb : null;
    if (!host || !/^\/(title|name)$/.test(String(slot.ptr))) return;
    var line = el("p", "help", "This changes the " + TITLE_OF[m[1]] + " everywhere it shows." + (m[1] === "posts" ? " Its address stays the same." : ""));
    host.insertBefore(line, host.querySelector(".quietrow"));
    if (session.card) { session.measure = true; cardPlace(); }
    else placeToolbar();
  };
  var buttonsBaseCss = listsCss;
  listsCss = function () {
    return buttonsBaseCss().concat([".act.goesrow{margin-top:14px}", ".grp.other{margin-top:20px}", ".rowacts{display:flex;flex-basis:100%;flex-wrap:wrap;gap:8px}", ".rowacts button.act.act{flex:1 1 9rem;width:auto;min-width:min(9rem,100%);max-width:100%;margin:0;overflow-wrap:anywhere;white-space:normal}", ".rowacts .why{flex-basis:100%}",
      ".newbtn{display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:8px 0}",
      "button.sitelook{max-width:100%;min-height:44px;border-radius:12px;overflow-wrap:anywhere;text-align:left}",
      "button.sitelook.button{border:0;padding:14px 24px;background:" + C.ink + ";color:" + C.white + "}",
      "button.sitelook.link{border:0;padding:0;background:transparent;text-decoration:underline;text-underline-offset:.25em}",
      "button.sitelook:focus-visible{box-shadow:0 0 0 7px " + C.white + "!important}",
      ".newtag{padding:3px 10px;border-radius:10px;font:600 14px/1.3 system-ui,sans-serif;color:" + C.white + ";background:" + C.acc + "}"
    ]);
  };
  /* A card links by its title over its whole face: the title's words stand above the link, so a tap on them types them. */
  var buttonsBasePageCss = listsPageCss;
  listsPageCss = function () {
    return buttonsBasePageCss() + "[data-hl-doc] a [data-hl-f]{position:relative;z-index:2}";
  };

  /* ---------- taken out in an earlier publish (design 5.2, "Putting back") ---------- */

  function takenOutGroup(host, kind) {
    var seen = {};
    var found = [];
    ((st && st.collections) || []).forEach(function (c) {
      if (c.kind !== kind) return;
      (c.takenOut || []).forEach(function (t) { if (!seen[t.key]) { seen[t.key] = true; found.push({ item: t, word: c.word }); } });
    });
    if (found.length === 0 || lay.frozen) return;
    var group = el("div", "grp");
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", "Taken out");
    group.appendChild(el("p", "cl", "Taken out"));
    found.forEach(function (f) {
      var b = button("Put back " + f.item.name, "act", function () {
        var body = { action: "restore-doc", item: f.item.key };
        /* A review goes back with the owner's word that it is a real one, from the screen's own tick. */
        var tick = kind === "testimonials" ? host.querySelector(".tick input") : null;
        if (tick && !tick.checked) { sheetSay(CONSENT_OFF); tick.focus(); return; }
        if (tick) body.consent = true;
        layoutCall(body, function () {
          closeSheet({});
          announce("Put back the " + f.word + ", not published. It shows again when you publish.");
        }, sheetSay);
      });
      b.setAttribute("data-act", "put-back");
      group.appendChild(b);
    });
    host.appendChild(group);
  }
  var baseAddDocView = addDocView;
  addDocView = function (c, item) {
    baseAddDocView(c, item);
    if (!item) takenOutGroup(sh.body, c.kind);
  };
`;

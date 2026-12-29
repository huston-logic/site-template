// The photos layer of the owner's editor (Edit mode build 12, sections 7.3 and 8.3), put in at /*HL_PHOTOS*/: a photo made ready in the
// browser before it goes in (upright, scaled, cropped around its subject, checked for size), and many photos at once into a gallery.
// Runs inside the editor's own function (script.ts), after the ask box; the demo has a twin in ../try-it/layers/.
// Same rules as script.ts: plain ES2020, no backticks or dollar-brace, nodes only through createElement and textContent.
// What a photo's numbers mean is src/pristine/photo.ts and focus.ts (HLPhoto and HLFocus).
export const PHOTOS_SCRIPT = String.raw`  /* ---------- a photo made ready before it goes in (build 12) ---------- */

  var SMALL_PHOTO = "This photo is small and will look blurry here.";
  /* A file over this many bytes is scaled so its long side is this many pixels. */
  var PHOTO_HEAVY = 2000000;
  var PHOTO_LONGEST = 2000;
  /* The browser's own copy of each photo added in this visit, so none is asked for again to be shown. */
  var PHOTO_VIEWS = {};

  var photosBaseCss = css;
  css = function () {
    return photosBaseCss() + "\n" + [
      /* A screen that is a form of its own length: the whole screen on a phone, its Save always in sight. */
      "@media not all and " + PANEL_QUERY + "{dialog.sheet.full{height:calc(100vh - 16px);height:calc(100dvh - 16px);max-height:none}}",
      ".stick{flex:none;padding:8px 16px 12px;border-top:1px solid " + C.line + ";background:" + C.white + "}",
      ".sbody .stick{margin:12px -16px -12px}",
      ".sbody.loose .ptools{position:static}",
      ".stick .acts{margin:0}",
      ".stick .acts .primary{flex:1 1 auto}",
      ".stick .why{margin:4px 0 0;padding:0}",
      ".nphotos{list-style:none;margin:0;padding:0}",
      ".nphoto{display:flex;flex-wrap:wrap;align-items:flex-start;gap:12px;margin:0;padding:12px 0;border-bottom:1px solid " + C.line + "}",
      ".nframe{flex:none;width:112px;overflow:hidden;border-radius:12px;background:" + C.soft + "}",
      ".nframe img{display:block;width:100%;height:100%;object-fit:cover}",
      ".nsay{flex:1 1 0;min-width:0}",
      ".nsmall{flex:0 0 100%;display:flex;flex-wrap:wrap;align-items:center;gap:0 12px}",
      ".nsmall button{white-space:nowrap}",
      ".nsay label.fld{margin-top:0}",
      ".nsay textarea{display:block;min-height:4.25rem}",
      ".nsay input{margin-bottom:4px}",
      "button.capbtn{justify-content:flex-start;padding:8px 0;border-color:transparent;background:transparent;color:" + C.acc2 + ";font-weight:600}",
      ".smallline{margin:6px 0;font-weight:600;color:" + C.warn + "}",
      ".photosnow{margin:24px 0 4px;font-size:1.125rem;font-weight:600;text-align:center}",
      ".photosnow:focus{outline:none}",
      ".photosnow+.help{text-align:center}",
      "@media (max-width:360px){.nframe{width:88px}}"
    ].join("\n");
  };

  /* A photo as the page file holds it. */
  function photoValue(id, alt, focus) {
    var value = { src: "upload:" + id, alt: String(alt).trim() };
    if (focus && focus !== "center") value.focus = focus;
    return value;
  }
  function photoDraw(source, size) {
    var c = document.createElement("canvas");
    c.width = size.width;
    c.height = size.height;
    var g = c.getContext("2d");
    /* A see-through photo is saved as it looks on white. */
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.imageSmoothingQuality = "high";
    g.drawImage(source, 0, 0, c.width, c.height);
    return c;
  }
  /* The largest face, in parts of the picture, in the few browsers that can find one; null anywhere else. */
  function photoFace(canvas) {
    if (typeof window.FaceDetector !== "function") return Promise.resolve(null);
    var found;
    try { found = new window.FaceDetector({ fastMode: true }).detect(canvas); } catch (e) { return Promise.resolve(null); }
    var late = new Promise(function (go) { window.setTimeout(function () { go([]); }, 1500); });
    return Promise.race([found, late]).then(function (faces) {
      var best = null;
      faces.forEach(function (f) { var b = f.boundingBox; if (!best || b.width * b.height > best.width * best.height) best = b; });
      return best ? { x: best.x / canvas.width, y: best.y / canvas.height, w: best.width / canvas.width, h: best.height / canvas.height } : null;
    }).catch(function () { return null; });
  }
  /* How big a photo's place gets on any screen, in its own shape: the page says it on the place (data-hl-sizes), else it is measured as it is now. sizes: for a place that is not on this page. */
  function photoPlace(node, shape, sizes) {
    var img = node && node.querySelector ? node.querySelector("img") || node : null;
    var said = node && node.closest ? node.closest("[data-hl-sizes]") || (node.querySelector && node.querySelector("[data-hl-sizes]")) : null;
    var width = Math.max(img ? img.getBoundingClientRect().width : 0, HLPhoto.widestShown(sizes || (said ? said.getAttribute("data-hl-sizes") : "")));
    return { width: width, height: width / HLPhoto.shapeRatio(shape) };
  }
  /* The file to send, the part to keep, whether it is too small, and the browser's own picture of it. A file the browser cannot read goes as it is, kept at its middle. */
  function prepPhoto(file, shape, place) {
    var plain = { file: file, focus: "center", small: false, url: "" };
    if (isPdf(file) || /svg/i.test(file.type || "") || typeof window.createImageBitmap !== "function") return Promise.resolve(plain);
    var read;
    try { read = window.createImageBitmap(file, { imageOrientation: "from-image" }); } catch (e) { return Promise.resolve(plain); }
    return read.then(function (bmp) {
      var size = { width: bmp.width, height: bmp.height };
      var fit = function (longest) { return HLPhoto.scaleFor(size.width, size.height, longest) || size; };
      var view = photoDraw(bmp, fit(1000));
      var tiny = photoDraw(bmp, fit(120));
      var energy = HLFocus.energyOf(tiny.getContext("2d").getImageData(0, 0, tiny.width, tiny.height).data, tiny.width, tiny.height);
      return photoFace(view).then(function (face) {
        var out = { file: file, focus: HLFocus.pickFocus(energy, size.width / size.height, HLPhoto.shapeRatio(shape), face || undefined), small: HLPhoto.tooSmall(size, place), url: view.toDataURL("image/jpeg", 0.85) };
        if (file.size <= PHOTO_HEAVY) { if (bmp.close) bmp.close(); return out; }
        return new Promise(function (go) { photoDraw(bmp, fit(PHOTO_LONGEST)).toBlob(go, "image/jpeg", 0.85); }).then(function (blob) {
          if (bmp.close) bmp.close();
          if (blob && blob.size < file.size) out.file = new File([blob], String(file.name || "photo").replace(/\.[^.]*$/, "") + ".jpg", { type: "image/jpeg" });
          return out;
        });
      });
    }).catch(function () { return plain; });
  }

  var photosBasePreview = previewUrl;
  previewUrl = function (src) {
    var own = String(src).indexOf("upload:") === 0 ? PHOTO_VIEWS[String(src).slice(7)] : "";
    return own || photosBasePreview(src);
  };
  var photosBaseUpload = upload;
  upload = function (input, ctl, prev, note, chosen) {
    if (!input.view) { photosBaseUpload(input, ctl, prev, note, chosen); return; }
    var done = ctl.done;
    photosBaseUpload(input, Object.assign({}, ctl, { done: function (rec) { PHOTO_VIEWS[rec.id] = input.view; if (done) done(rec); } }), prev, note, chosen);
  };

  /*
   * One chosen photo made ready, and then go(ready), where ready is what upload() takes, with its focus. A small one waits for the owner.
   * at: note (the line that says what happens), choose (its button), tell (says an error), busy, here (still on its screen), show (draws it before
   * it is used), later (go on, or say why not, when the owner has left the screen).
   */
  function readyPhoto(input, shape, node, at, go) {
    var file = input.files && input.files[0];
    if (!file) return;
    var form = shape || "3:2";
    at.tell("");
    at.note.textContent = "Reading the photo";
    announce("Reading the photo");
    at.busy(true);
    prepPhoto(file, form, at.place || photoPlace(node, form)).then(function (p) {
      at.busy(false);
      at.note.textContent = "";
      var on = function () { go({ files: [p.file], focus: p.focus, view: p.url }); };
      if (!at.here()) {
        if (at.later && p.small) say(SMALL_PHOTO);
        else if (at.later) on();
        return;
      }
      if (!p.small) { on(); return; }
      if (at.show) at.show(p.url, p.focus);
      askSmall(at, on);
    });
  }
  /* The small photo's one line, with the two ways on. */
  function askSmall(at, on) {
    var box = el("div", "");
    var line1 = el("p", "smallline", SMALL_PHOTO);
    line1.id = "hl-small-photo";
    line1.setAttribute("role", "alert");
    var acts = el("div", "acts");
    acts.style.margin = "8px 0 12px";
    var gone = function () {
      box.remove();
      at.choose.hidden = false;
      at.choose.focus({ preventScroll: true });
      if (at.asked) at.asked(false);
    };
    var other = button("Choose another", "primary", function () { gone(); at.choose.click(); });
    other.setAttribute("aria-describedby", line1.id);
    var use = button("Use it anyway", "", function () { gone(); on(); });
    acts.appendChild(other);
    acts.appendChild(use);
    box.appendChild(line1);
    box.appendChild(acts);
    at.choose.hidden = true;
    if (at.asked) at.asked(true);
    at.note.parentNode.insertBefore(box, at.note.nextSibling);
    other.focus({ preventScroll: true });
    if (box.scrollIntoView) box.scrollIntoView({ block: "nearest" });
  }
  var photosBasePlace = placePhoto;
  placePhoto = function (ctx, input, note, err, busy) {
    var slot = ctx.slot;
    readyPhoto(input, slot.field.shape, slot.node, {
      note: note,
      choose: sh.body.querySelector('[data-act="choose"]'),
      tell: function (text) { err.textContent = text || ""; },
      busy: busy,
      here: function () { return sh.open && sh.ctx === ctx && sh.view === "main"; },
      later: true,
      show: function (url, focus) {
        var img = sh.body.querySelector(".pframe img");
        if (!img || !url) return;
        img.setAttribute("src", url);
        img.style.objectPosition = focus;
      }
    }, function (ready) { photosBasePlace(ctx, ready, note, err, busy); });
  };

  /* ---------- what both long screens share: an error tied to its box, and bars that never cover what has the focus ---------- */

  function tieError(box, id) {
    if (box.hlSaid === undefined) box.hlSaid = box.getAttribute("aria-describedby") || "";
    box.setAttribute("aria-invalid", "true");
    box.setAttribute("aria-describedby", (box.hlSaid + " " + id).trim());
  }
  function freeError(box) {
    box.removeAttribute("aria-invalid");
    if (box.hlSaid === undefined) return;
    if (box.hlSaid) box.setAttribute("aria-describedby", box.hlSaid);
    else box.removeAttribute("aria-describedby");
    delete box.hlSaid;
  }
  var barWatch = null;
  var barFoot = null;
  /* A screen that fills the phone, for as long as it is open. Its foot (bottom, with Save) stands under what scrolls, so it covers nothing; the bar that stays at the top is measured as it grows. Bars that would take half the screen scroll with the rest. */
  function fullOn(top, bottom) {
    if (!panelMode()) sh.dlg.classList.add("full");
    barFoot = bottom;
    sh.dlg.insertBefore(bottom, sh.body.nextSibling);
    var fit = function () {
      var loose = (top ? top.offsetHeight : 0) + bottom.offsetHeight > sh.dlg.clientHeight / 2;
      if (loose !== sh.body.classList.contains("loose")) {
        sh.body.classList.toggle("loose", loose);
        if (loose) sh.body.appendChild(bottom);
        else sh.dlg.insertBefore(bottom, sh.body.nextSibling);
      }
      sh.body.style.scrollPadding = (top && !loose ? top.offsetHeight + 8 : 8) + "px 0 8px";
    };
    fit();
    if (typeof window.ResizeObserver !== "function") return;
    barWatch = new window.ResizeObserver(fit);
    [top, bottom, sh.dlg].forEach(function (n) { if (n) barWatch.observe(n); });
  }
  function fullOff() {
    sh.dlg.classList.remove("full");
    sh.body.classList.remove("loose");
    sh.body.style.scrollPadding = "";
    if (barFoot) barFoot.remove();
    barFoot = null;
    if (barWatch) barWatch.disconnect();
    barWatch = null;
  }

  /* ---------- many photos at once, into a list whose items are a photo each ---------- */

  var PHOTOS_MOST = 24;
  /* The photos chosen and not saved yet, by list, for as long as the page is open: leaving the screen loses none of them, nor their words. */
  var photosKept = {};
  /* The one photo an item of the list is, or null for a list that asks for more than that. */
  function photoField(list) {
    var images = (list.fields || []).filter(function (f) { return f.kind === "image"; });
    return BOOT.uploadsOn && images.length === 1 && !list.fields.some(function (f) { return f.kind !== "image" && f.required; }) ? images[0] : null;
  }
  var photosBaseLabel = addLabel;
  addLabel = function (list) { return photoField(list) ? "Add photos" : photosBaseLabel(list); };
  var photosBaseAdd = addItem;
  addItem = function (list) {
    var field = photoField(list);
    if (!field) { photosBaseAdd(list); return; }
    quickEnd();
    closeSheet({ noFocus: true, quiet: true });
    if (session || pend || lay.frozen) return;
    if (lay.busy) { inTurn(function () { if (!lay.busy) addItem(freshList(list) || list); }); return; }
    var key = list.block + list.pointer;
    var opener = null;
    fur.hosts.forEach(function (h) { if (h.key === key && h.btn) opener = h.btn; });
    var kept = photosKept[key];
    if (kept) {
      kept.node = opener || ui.more;
      kept.list = freshList(list) || list;
      kept.back = true;
      openSheet(kept);
      return;
    }
    var ctx = { node: opener || ui.more, mark: null, kind: "newphotos", key: key, list: freshList(list) || list, field: field, files: null, slot: null, heading: "", note: "", sectionKey: String(list.block), sectionName: "", href: "", outDoc: null, alts: null };
    var room = photoRoom(ctx.list);
    /* One publish carries only so many: said before a photo is chosen, never at Publish. */
    if (room.files < room.list) { openSheet(ctx); return; }
    choosePhotos(ctx);
  };
  /* The first list of this page that takes photos (block: only the one in that part), with its Add. */
  function photosPlace(block) {
    var found = null;
    ((st && st.lists) || []).forEach(function (l) {
      if (found || !l.canAdd || !photoField(l) || (block !== undefined && String(l.block) !== String(block))) return;
      fur.hosts.forEach(function (h) { if (!found && h.key === l.block + l.pointer && h.btn) found = { list: l, host: h }; });
    });
    return found;
  }
  /* "Add photos of recent work" (Quick changes): straight to the chooser of the page's gallery. It opens a chooser, so it is called from a tap. False when this page has none that takes a photo. */
  function openPhotosJob(block) {
    var at = !st || dead || session ? null : photosPlace(block);
    if (!at) return false;
    var see = function () { if (at.host.outer.isConnected) at.host.outer.scrollIntoView({ block: "center", behavior: "auto" }); };
    see();
    /* A sheet that closes steps back in the browser's history, which puts the page back where it was: then it is done once more. */
    if (sh.ignorePop > 0) window.addEventListener("popstate", function () { window.requestAnimationFrame(see); }, { once: true });
    addItem(at.list);
    return true;
  }
  /* The same job on a page the owner has just been brought to: a browser opens no chooser without a tap there, so the Add is ringed and one line says to tap it. */
  function pointPhotos(block) {
    var at = photosPlace(block);
    if (!at) return false;
    say("");
    quick.point = "photos";
    quick.nodes = [at.host.outer];
    at.host.outer.setAttribute("data-hl-point", "");
    ui.saved.textContent = "";
    ui.point.textContent = "Tap Add photos.";
    fitBody();
    hintPlace();
    at.host.outer.scrollIntoView({ block: "center", behavior: "auto" });
    at.host.btn.focus({ preventScroll: true });
    return true;
  }
  var photosQuickAdd = quickAdd;
  quickAdd = function (job) {
    if (job.go.add !== "gallery" || !job.where) { photosQuickAdd(job); return; }
    closeSheet({ noFocus: true });
    if (!openPhotosJob(job.where.block)) { openSheet(quickCtx(), "quick"); photosQuickAdd(job); }
  };
  var photosArrive = quickArrive;
  quickArrive = function (wanted) {
    var job = quickJob(wanted.id);
    if (dead || session || sh.open || !job || job.go.add !== "gallery" || !job.where || job.where.page !== pagePath || !pointPhotos(job.where.block)) { photosArrive(wanted); return; }
    hintDone();
    /* Straight from a tap on this page (the question's Add photos) the browser still opens the chooser; closed with nothing picked, the ring stays. */
    if (navigator.userActivation && navigator.userActivation.isActive && openPhotosJob(job.where.block) && !sh.open) pointPhotos(job.where.block);
  };

  function photoRoom(list) {
    var most = st && st.files ? st.files.max : 12;
    /* A photo that brings a phone copy takes two of the places one publish has; "why" says so wherever the number is said. */
    var why = (st && st.files && st.files.why) || "";
    if (list.filesWhy && why.indexOf(list.filesWhy) < 0) why = (list.filesWhy + " " + why).trim();
    return { list: mostOf(list) - list.refs.length, files: Math.floor((st && st.files ? Math.max(0, most - st.files.held) : most) / (list.filesEach || 1)), most: most, over: !!(st && st.files) && st.files.held > most, why: why ? " " + why : "" };
  }
  function choosePhotos(ctx) {
    chooseFile("image/*", function (input) {
      ctx.files = Array.prototype.slice.call(input.files);
      if (sh.open && sh.ctx === ctx) renderMain();
      else openSheet(ctx);
    }, ui.bar, true);
  }
  function photoCount(n) { return n === 1 ? "The first one was added." : "The first " + n + " were added."; }
  /* Why not every chosen photo went in, and what to do about it. */
  function photosCut(why, list, n) {
    if (why === "files") { var room = photoRoom(list); return "One publish can carry " + room.most + " new photos." + room.why + " " + photoCount(n) + " Publish, then add the rest."; }
    return "This gallery holds " + mostOf(list) + " photos. " + photoCount(n);
  }
  function photosHere(ctx) { return sh.open && sh.ctx === ctx; }
  var photosMain = renderMain;
  renderMain = function () {
    var ctx = sh.ctx;
    if (!ctx || ctx.kind !== "newphotos") { photosMain(); return; }
    leaveView();
    sh.base = "main";
    sh.view = "main";
    sh.mainId = "newphotos";
    if (!ctx.files) photosRoomView(ctx);
    else if (!ctx.photos || ctx.at < ctx.take.length) photosGo(ctx);
    else photosView(ctx);
  };
  function photosRoomView(ctx) {
    var room = photoRoom(ctx.list);
    var note = el("p", "snote", room.files === 0 ? "One publish can carry " + room.most + " new photos and files." + room.why + (room.over ? " Your changes hold more than that now. Open Your changes and tap Take back on a few first." : " Publish what you have, then add more.") : "One publish can carry " + room.most + " new photos." + room.why + " You can add " + room.files + " now.");
    note.id = "hl-photos-room";
    var nodes = [note];
    if (room.files > 0) {
      var go = button("Choose photos", "primary big", function () { choosePhotos(ctx); });
      go.setAttribute("data-act", "choose");
      go.setAttribute("aria-describedby", note.id);
      nodes.push(go);
    } else note.setAttribute("tabindex", "-1");
    showView({ id: "newphotos", title: "Add photos", nodes: nodes, form: true, focus: room.files > 0 ? null : note });
  }

  /* Which photos of the page the new ones join: that part's own heading, as the page shows it. */
  function photosWhere(list) {
    var key = String(list.block);
    var name = sectionName(wrapOf(key), key);
    return name ? "These join " + name + "." : "These join your other photos.";
  }

  /* One at a time: made ready, then sent. The photo on its way when the screen is left still arrives; the rest go on when it is opened again. */
  function photosGo(ctx) {
    if (!ctx.photos) {
      var room = photoRoom(ctx.list);
      ctx.take = ctx.files.slice(0, Math.min(room.list, room.files, PHOTOS_MOST));
      ctx.why = ctx.files.length > ctx.take.length ? (room.files < room.list ? "files" : "list") : "";
      ctx.photos = [];
      ctx.wrong = [];
      ctx.at = 0;
      photosKept[ctx.key] = ctx;
    }
    var many = ctx.take.length;
    ctx.now = el("p", "photosnow");
    ctx.now.setAttribute("tabindex", "-1");
    ctx.line = el("p", "help");
    showView({ id: "newphotos", title: "Your new photos", sub: photosWhere(ctx.list), nodes: [ctx.now, ctx.line], focus: ctx.now, form: true });
    var tell = function () { ctx.now.textContent = "Adding photo " + (ctx.at + 1) + " of " + many; };
    tell();
    /* Heard at the start, now and then, and for the last one; not for each. */
    announce(ctx.now.textContent);
    if (ctx.going) return;
    var node = wrapOf(String(ctx.list.block));
    var found = node ? itemEls(node, ctx.list.pointer) : null;
    var one = found ? found.els[Object.keys(found.els)[0]] : null;
    var shape = ctx.field.shape || "4:3";
    var place = photoPlace(one, shape);
    var next = function () {
      if (!photosHere(ctx)) { ctx.going = false; return; }
      if (ctx.at >= many) { ctx.going = false; photosView(ctx); return; }
      tell();
      if (ctx.at > 0 && (ctx.at === many - 1 || ctx.at % 4 === 0)) announce(ctx.now.textContent);
      ctx.line.textContent = "";
      prepPhoto(ctx.take[ctx.at], shape, place).then(function (p) {
        if (!photosHere(ctx)) { ctx.going = false; return; }
        var over = function () { ctx.at += 1; next(); };
        upload({ files: [p.file], focus: p.focus, view: p.url }, {
          error: function (text) { if (text) { ctx.wrong.push(text); over(); } },
          busy: function () {},
          stopped: function () { if (photosHere(ctx)) return false; ctx.going = false; return true; },
          close: function () { ctx.going = false; if (photosHere(ctx)) closeSheet({}); },
          done: function (rec) {
            if (rec.kind === "pdf") ctx.wrong.push("That file isn't a photo.");
            else ctx.photos.push({ id: rec.id, focus: p.focus, small: p.small, alt: "", caption: "" });
            over();
          }
        }, document.createElement("img"), { set textContent(text) { ctx.line.textContent = text; } }, { id: null });
      });
    };
    ctx.going = true;
    next();
  }

  /* What every button that spends asks says beside it: how many, and how many are left when that is known. The demo has its own. */
  function askCost(n) {
    var c = ASKHOOK ? ASKHOOK.credits() : null;
    return c && typeof c.left === "number" ? "This uses " + n + " of your asks. " + c.left + " left this month." : "This uses " + n + " of your monthly asks.";
  }
  /* Whether the button that describes photos is there, and what stands under it. The demo has its own. */
  function photosAskOk() { return askOn() && askLeft(); }
  function photosAskNote(n) { return askCost(Math.max(1, Math.ceil(n / 6))); }
  function photosAskSend(ids) { return ASKHOOK.describe(ids); }
  /* The words under a box the assistant filled, while they are still its own; the demo marks a sample there. */
  var PHOTO_SAMPLE = "";

  /* Every new photo as it will show, each with its few words, and one Save. opts: at (the place of the box to go to), said (what just happened). */
  function photosView(ctx, opts) {
    var o = opts || {};
    var list = ctx.list;
    var host = el("div", "");
    var err = el("p", "err");
    err.setAttribute("role", "alert");
    err.id = "hl-photos-err";
    var heard = o.said ? [o.said] : [];
    var tellLine = function (cls, text) { host.appendChild(el("p", cls, text)); if (!o.said) heard.push(text); };
    var drop = function () { delete photosKept[ctx.key]; ctx.dropped = true; };
    if (ctx.back && ctx.photos.length > 0) {
      tellLine("snote", ctx.photos.length === 1 ? "You have 1 photo waiting. Finish it or leave it out." : "You have " + ctx.photos.length + " photos waiting. Finish them or leave them out.");
      var none = button(ctx.photos.length === 1 ? "Leave it out" : "Leave them all out", "", function () {
        if (ctx.sending) return;
        drop();
        closeSheet({});
        announce("Left out.");
      });
      none.style.marginBottom = "12px";
      if (!ctx.sending) host.appendChild(none);
    }
    if (ctx.why && ctx.photos.length > 0) tellLine("snote", photosCut(ctx.why, list, ctx.photos.length));
    var seen = {};
    ctx.wrong.forEach(function (text) { seen[text] = (seen[text] || 0) + 1; });
    Object.keys(seen).forEach(function (text) { tellLine("smallline", plural(seen[text], "photo") + " could not be added. " + text); });
    if (ctx.photos.length === 0) {
      drop();
      var again = button("Choose photos", "primary big", function () { ctx.photos = null; ctx.back = false; choosePhotos(ctx); });
      host.appendChild(again);
      showView({ id: "newphotos", title: "Your new photos", sub: photosWhere(ctx.list), nodes: [host, err], focus: again, form: true });
      announce(heard.join(" "));
      return;
    }
    var boxes = [];
    var status = el("p", "help");
    status.setAttribute("role", "status");
    var bare = function () { return ctx.photos.filter(function (p) { return p.alt.trim() === ""; }); };
    var describe = null;
    var cost = null;
    if (photosAskOk()) {
      describe = button("Describe them for me", "act askrow", function () { run(); });
      describe.setAttribute("data-act", "describe-all");
      cost = el("p", "help", photosAskNote(bare().length));
      cost.id = "hl-describe-cost";
      describe.setAttribute("aria-describedby", cost.id);
      host.appendChild(describe);
      host.appendChild(cost);
    } else creditNote(host);
    host.appendChild(status);
    /* Up to 6 photos an ask. What is back is kept in the photos themselves, so it is there when the screen is opened again; no further ask goes out once it is closed. */
    var run = function () {
      if (ctx.asking || ctx.sending) return;
      var todo = bare();
      if (todo.length === 0) { status.textContent = "Each photo has its words already."; return; }
      ctx.asking = true;
      ready();
      err.textContent = "";
      status.textContent = "Looking at your photos\u2026";
      var said = "";
      var wrong = "";
      var step = function (at) {
        if (at >= todo.length || !photosHere(ctx)) return Promise.resolve();
        return photosAskSend(todo.slice(at, at + 6).map(function (p) { return p.id; })).then(function (res) {
          if (!res.ok) { wrong = whyNot(res, "That wasn't done"); return null; }
          said = res.message || said;
          (res.descriptions || []).forEach(function (d) {
            todo.forEach(function (p) {
              if (p.id !== d.id || p.alt.trim() !== "") return;
              p.alt = d.alt;
              p.sample = PHOTO_SAMPLE ? d.alt : "";
            });
          });
          if (ctx.fill) ctx.fill();
          return step(at + 6);
        });
      };
      step(0).catch(function (e) {
        if (isSignin(e)) { if (photosHere(ctx)) closeSheet({ noFocus: true }); signedOut(); } else wrong = lostWords(e);
      }).then(function () {
        ctx.asking = false;
        if (!photosHere(ctx) || !ctx.fill) return;
        ctx.fill(said, wrong);
      });
    };
    /* Enter goes on to the next box, as the keyboard's own key says; from the last one to Save, which it never presses. An open caption is a stop. */
    var photoNext = function (e, i, fromCaption) {
      if (e.key !== "Enter" || e.isComposing) return;
      e.preventDefault();
      var said = fromCaption ? null : boxes[i].side.querySelector("input");
      (said || (boxes[i + 1] ? boxes[i + 1].box : save)).focus();
    };
    var caption = (list.fields || []).filter(function (f) { return f.kind === "text" && !f.required; })[0] || null;
    var ul = el("ul", "nphotos");
    ul.setAttribute("role", "list");
    ul.setAttribute("aria-label", "Your new photos");
    ctx.photos.forEach(function (photo, i) {
      var li = el("li", "nphoto");
      var frame = el("div", "nframe");
      frame.style.aspectRatio = String(ctx.field.shape || "4:3").replace(":", " / ");
      var img = el("img", "");
      img.setAttribute("alt", "");
      img.setAttribute("src", previewUrl("upload:" + photo.id));
      img.style.objectPosition = photo.focus;
      frame.appendChild(img);
      li.appendChild(frame);
      var side = el("div", "nsay");
      var number = ctx.photos.length > 1 ? " Photo " + (i + 1) + " of " + ctx.photos.length : "";
      var lab = el("label", "fld", "What does this photo show?");
      if (number) lab.appendChild(el("span", "sr", number));
      var box = el("textarea", "");
      box.id = "hl-photo-say-" + i;
      box.setAttribute("maxlength", String(BOOT.altMax || 200));
      box.setAttribute("rows", "2");
      box.value = photo.alt;
      lab.setAttribute("for", box.id);
      var mark = el("p", "help", PHOTO_SAMPLE);
      mark.id = "hl-photo-mark-" + i;
      var marked = function () {
        mark.hidden = !photo.sample || photo.alt !== photo.sample;
        /* As tall as its words. */
        box.style.height = "";
        if (box.scrollHeight > box.clientHeight) box.style.height = box.scrollHeight + 2 + "px";
      };
      box.setAttribute("enterkeyhint", i < ctx.photos.length - 1 ? "next" : "done");
      box.addEventListener("keydown", function (e) { photoNext(e, i, false); });
      box.addEventListener("input", function () { oneLine(box); photo.alt = box.value; freeError(box); marked(); ready(); });
      side.appendChild(lab);
      side.appendChild(box);
      side.appendChild(mark);
      var said1 = PHOTO_SAMPLE ? [mark.id] : [];
      if (caption) captionBox(side, photo, caption, i, number, function (e) { photoNext(e, i, true); }, i < ctx.photos.length - 1);
      var under = null;
      if (photo.small) {
        var small = el("p", "smallline", SMALL_PHOTO);
        small.id = "hl-photo-small-" + i;
        said1.push(small.id);
        /* Named for its photo: two of them are told apart. */
        var out = button(ctx.photos.length > 1 ? "Leave out photo " + (i + 1) : "Leave it out", "", function () {
          if (ctx.sending || ctx.asking) return;
          ctx.photos.splice(i, 1);
          if (ctx.photos.length === 0) { drop(); closeSheet({}); announce("Left out."); }
          else photosView(ctx, { at: Math.min(i, ctx.photos.length - 1), said: "Photo " + (i + 1) + " left out. " + plural(ctx.photos.length, "photo") + " left." });
        });
        out.setAttribute("aria-describedby", small.id);
        under = el("div", "nsmall");
        under.appendChild(small);
        under.appendChild(out);
      }
      if (said1.length > 0) box.setAttribute("aria-describedby", said1.join(" "));
      li.appendChild(side);
      if (under) li.appendChild(under);
      ul.appendChild(li);
      boxes.push({ box: box, side: side, photo: photo, marked: marked });
    });
    host.appendChild(ul);
    var why = el("p", "why", "Each photo needs a few words for people who can't see it.");
    why.id = "hl-photos-why";
    /* A refusal is said here, on its box, or in the bar once the screen is closed. */
    var refuse = function (text) {
      if (!photosHere(ctx)) { if (text) say(text); return; }
      if (ctx.refuse) ctx.refuse(text);
    };
    ctx.refuse = function (text) {
      err.textContent = text;
      var at = /^Photo (\d+): /.exec(text || "");
      var bad = at ? boxes[Number(at[1]) - 1] : null;
      if (!bad) return;
      tieError(bad.box, err.id);
      bad.box.focus();
    };
    var send = function (next) {
      if (ctx.sending || ctx.asking) return;
      err.textContent = "";
      boxes.forEach(function (b) { freeError(b.box); });
      var empty = boxes.filter(function (b) { return b.photo.alt.trim() === ""; })[0];
      if (empty) {
        if (next) err.textContent = why.textContent;
        else announce(why.textContent);
        tieError(empty.box, why.id);
        empty.box.focus();
        return;
      }
      ctx.sending = true;
      ready();
      var sent = ctx.photos.slice();
      layoutCall({ action: "add-item", block: list.block, list: list.pointer, items: sent.map(function (p) {
        var item = {};
        item[ctx.field.name] = photoValue(p.id, p.alt, p.focus);
        if (caption && p.caption.trim() !== "") item[caption.name] = p.caption.trim();
        return item;
      }) }, function (res) {
        var went = typeof res.added === "number" ? res.added : sent.length;
        /* In a new section the last places, else the last items added. */
        var ids = !res.list ? [] : inNew(list) ? res.list.refs.slice(-went) : res.list.added.slice(-went).map(function (a) { return "@" + a.id; });
        ctx.sending = false;
        /* Cut while it was on its way (another window added some): what did not fit is still waiting. */
        ctx.photos = sent.slice(went);
        ctx.wrong = [];
        if (ctx.photos.length === 0) drop();
        var open = photosHere(ctx);
        if (open) closeSheet({ noFocus: true });
        announce("Added " + plural(went, "new photo") + ", not published.");
        var nodes = ids.map(function (id) { return itemNode(list, id); }).filter(Boolean);
        if (res.left > 0 || ctx.why) say(photosCut(res.left > 0 ? res.why : ctx.why, list, went), true);
        ctx.why = "";
        if (!open) return;
        if (next) { next(); return; }
        if (nodes.length === 0) return;
        showNew(nodes[0]);
        nodes.forEach(pop);
        var first = firstSlotIn(nodes[0]);
        if (first) first.node.focus({ preventScroll: true });
      }, refuse).then(function (ok) {
        ctx.sending = false;
        if (ok === "kept") {
          drop();
          if (photosHere(ctx)) closeSheet({});
          say("Saved, but the page can't show it yet. Check your connection.");
        } else if (!ok && photosHere(ctx) && ctx.ready) ctx.ready();
      });
    };
    var save = button("Save", "primary", function () { send(null); });
    save.setAttribute("data-act", "save");
    var ready = function () {
      var short = bare().length > 0;
      why.hidden = !short;
      busyOf(save)(short || ctx.sending || ctx.asking);
      if (describe) {
        busyOf(describe)(ctx.sending || ctx.asking);
        cost.textContent = photosAskNote(bare().length);
      }
      if (short) save.setAttribute("aria-describedby", why.id);
      else save.removeAttribute("aria-describedby");
    };
    ctx.ready = ready;
    /* Words that came back go into the boxes of the screen that is open now. */
    ctx.fill = function (said, wrong) {
      boxes.forEach(function (b) { if (b.box.value.trim() === "") b.box.value = b.photo.alt; b.marked(); });
      ready();
      if (said === undefined) return;
      status.textContent = said;
      err.textContent = wrong;
      var empty = boxes.filter(function (b) { return b.photo.alt.trim() === ""; })[0];
      if (ui.root.activeElement === describe || !sh.dlg.contains(ui.root.activeElement)) (empty ? empty.box : save).focus({ preventScroll: true });
    };
    ready();
    if (ctx.asking) status.textContent = "Looking at your photos\u2026";
    var stick = el("div", "stick");
    var acts = el("div", "acts");
    acts.appendChild(save);
    stick.appendChild(err);
    stick.appendChild(acts);
    stick.appendChild(why);
    showView({ id: "newphotos", title: "Your new photos", sub: photosWhere(ctx.list), nodes: [host, stick], focus: o.at !== undefined ? boxes[o.at].box : describe && bare().length > 0 ? describe : boxes[0].box, form: true, onLeave: fullOff });
    fullOn(null, stick);
    boxes.forEach(function (b) { b.marked(); });
    /* The screen has the name of the one that counted, so what is on it is said here. */
    announce((o.said ? heard : (heard.length > 0 ? heard : ["Your new photos."]).concat(photosWhere(list))).join(" "));
    sh.err = err;
    sh.finish = { typed: function () { return true; }, save: send };
  }
  /* A description is one line: a line break that was pasted is a space, and the caret stays where it was. */
  function oneLine(box) {
    var now = box.value.replace(/(?:\r\n|\r|\n)+/g, " ");
    if (now === box.value) return;
    var end = box.value.slice(0, box.selectionEnd).replace(/(?:\r\n|\r|\n)+/g, " ").length;
    box.value = now;
    box.setSelectionRange(end, end);
  }
  /* A caption is wanted now and then: one quiet button, and its box once it is pressed. */
  function captionBox(side, photo, field, i, number, onKey, more1) {
    var id = "hl-photo-caption-" + i;
    var show = function () {
      var lab = el("label", "fld", "Caption (optional)");
      if (number) lab.appendChild(el("span", "sr", number));
      var inp = el("input", "");
      inp.id = id;
      inp.setAttribute("type", "text");
      inp.setAttribute("autocomplete", "off");
      inp.setAttribute("maxlength", String(field.max || 140));
      inp.value = photo.caption;
      lab.setAttribute("for", id);
      inp.setAttribute("enterkeyhint", more1 ? "next" : "done");
      inp.addEventListener("keydown", onKey);
      inp.addEventListener("input", function () { photo.caption = inp.value; });
      side.insertBefore(lab, more);
      side.insertBefore(inp, more);
      more.hidden = true;
      return inp;
    };
    var more = button("Add a caption", "capbtn", function () { show().focus(); });
    if (number) more.appendChild(el("span", "sr", "," + number.toLowerCase()));
    side.appendChild(more);
    if (photo.caption) show();
  }`;

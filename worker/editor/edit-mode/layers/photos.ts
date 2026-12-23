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
      "dialog.sheet.full .sbody{scroll-padding:72px 0 88px}",
      ".stick{position:sticky;bottom:-12px;z-index:2;margin:12px -16px -12px;padding:8px 16px 12px;border-top:1px solid " + C.line + ";background:" + C.white + "}",
      ".stick .acts{margin:0}",
      ".stick .acts .primary{flex:1 1 auto}",
      ".stick .why{margin:4px 0 0;padding:0}",
      ".nphotos{list-style:none;margin:0;padding:0}",
      ".nphoto{display:flex;align-items:flex-start;gap:12px;margin:0;padding:12px 0;border-bottom:1px solid " + C.line + "}",
      ".nframe{flex:none;width:112px;overflow:hidden;border-radius:12px;background:" + C.soft + "}",
      ".nframe img{display:block;width:100%;height:100%;object-fit:cover}",
      ".nsay{flex:1 1 auto;min-width:0}",
      ".nsay label.fld{margin-top:0}",
      ".nsay textarea{display:block;min-height:4.25rem}",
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
  /* How big a photo's place is on the page now, in its own shape. */
  function photoPlace(node, shape) {
    var img = node && node.querySelector ? node.querySelector("img") || node : null;
    var width = img ? img.getBoundingClientRect().width : 0;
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
    var gone = function () { box.remove(); at.choose.hidden = false; };
    var other = button("Choose another", "primary", function () { gone(); at.choose.click(); });
    other.setAttribute("aria-describedby", line1.id);
    var use = button("Use it anyway", "", function () { gone(); on(); });
    acts.appendChild(other);
    acts.appendChild(use);
    box.appendChild(line1);
    box.appendChild(acts);
    at.choose.hidden = true;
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

  /* ---------- many photos at once, into a list whose items are a photo each ---------- */

  var PHOTOS_MOST = 24;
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
    closeSheet({ noFocus: true, quiet: true });
    if (session || pend || lay.busy || lay.frozen) return;
    var opener = null;
    fur.hosts.forEach(function (h) { if (h.key === list.block + list.pointer && h.btn) opener = h.btn; });
    var ctx = { node: opener || ui.more, mark: null, kind: "newphotos", list: freshList(list) || list, field: field, files: null, slot: null, heading: "", note: "", sectionKey: String(list.block), sectionName: "", href: "", outDoc: null, alts: null };
    var room = photoRoom(ctx.list);
    /* One publish carries only so many: said before a photo is chosen, never at Publish. */
    if (room.files < room.list) { openSheet(ctx); return; }
    choosePhotos(ctx);
  };
  /* "Add photos of recent work" (Quick changes): straight to the chooser of the page's first gallery. False when this page has none that takes a photo. */
  function openPhotosJob() {
    if (!st || dead || session) return false;
    var found = null;
    ((st && st.lists) || []).forEach(function (l) { if (!found && l.canAdd && photoField(l) && wrapOf(String(l.block))) found = l; });
    if (!found) return false;
    addItem(found);
    return true;
  }
  function photoRoom(list) {
    var most = st && st.files ? st.files.max : 12;
    return { list: list.max - list.refs.length, files: st && st.files ? Math.max(0, most - st.files.held) : most, most: most };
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
    if (why === "files") return "One publish can carry " + photoRoom(list).most + " new photos. " + photoCount(n) + " Publish, then add the rest.";
    return "This gallery holds " + list.max + " photos. " + photoCount(n);
  }
  var photosMain = renderMain;
  renderMain = function () {
    var ctx = sh.ctx;
    if (!ctx || ctx.kind !== "newphotos") { photosMain(); return; }
    leaveView();
    sh.base = "main";
    sh.view = "main";
    sh.mainId = "newphotos";
    if (!ctx.files) photosRoomView(ctx);
    else if (!ctx.photos) photosGo(ctx);
    else photosView(ctx);
  };
  function photosRoomView(ctx) {
    var room = photoRoom(ctx.list);
    var nodes = [];
    if (room.files === 0) nodes.push(el("p", "snote", "One publish can carry " + room.most + " new photos and files. Publish what you have, then add more."));
    else {
      nodes.push(el("p", "snote", "One publish can carry " + room.most + " new photos. You can add " + room.files + " now."));
      var go = button("Choose photos", "primary big", function () { choosePhotos(ctx); });
      go.setAttribute("data-act", "choose");
      nodes.push(go);
    }
    showView({ id: "newphotos", title: "Add photos", nodes: nodes, form: true });
  }
  /* A screen that fills the phone, for as long as it is open. */
  function fullOn() { if (!panelMode()) sh.dlg.classList.add("full"); }
  function fullOff() { sh.dlg.classList.remove("full"); }

  /* One at a time: made ready, then sent. */
  function photosGo(ctx) {
    var room = photoRoom(ctx.list);
    var can = Math.min(room.list, room.files, PHOTOS_MOST);
    var all = ctx.files;
    var take = all.slice(0, can);
    ctx.photos = [];
    ctx.wrong = [];
    ctx.why = all.length > take.length ? (room.files < room.list ? "files" : "list") : "";
    var now = el("p", "photosnow");
    now.setAttribute("role", "status");
    now.setAttribute("tabindex", "-1");
    var note = el("p", "help");
    showView({ id: "newphotos", title: "Your new photos", nodes: [now, note], focus: now, form: true });
    var alive = function () { return sh.open && sh.ctx === ctx; };
    var node = wrapOf(String(ctx.list.block));
    var first = node ? itemEls(node, ctx.list.pointer) : null;
    var one = first ? first.els[Object.keys(first.els)[0]] : null;
    var place = photoPlace(one, ctx.field.shape || "4:3");
    var next = function (i) {
      if (!alive()) return;
      if (i === take.length) { photosView(ctx); return; }
      now.textContent = "Adding photo " + (i + 1) + " of " + take.length;
      note.textContent = "";
      prepPhoto(take[i], ctx.field.shape || "4:3", place).then(function (p) {
        if (!alive()) return;
        upload({ files: [p.file], focus: p.focus, view: p.url }, {
          error: function (text) { if (text) { ctx.wrong.push(text); next(i + 1); } },
          busy: function () {},
          stopped: function () { return !alive(); },
          close: function () { closeSheet({}); },
          done: function (rec) {
            if (rec.kind === "pdf") ctx.wrong.push("That file isn't a photo.");
            else ctx.photos.push({ id: rec.id, focus: p.focus, small: p.small, alt: "" });
            next(i + 1);
          }
        }, document.createElement("img"), note, { id: null });
      });
    };
    next(0);
  }

  /* Whether the button that describes photos is there, and what stands under it. The demo has its own. */
  function photosAskOk() { return askOn() && askLeft(); }
  function photosAskNote(n) {
    var each = "uses 1 ask for up to 6 photos";
    return n > 6 ? each + ", so " + Math.ceil(n / 6) + " for these" : each;
  }
  function photosAskSend(ids) { return ASKHOOK.describe(ids); }
  /* Every new photo as it will show, each with its few words, and one Save. */
  function photosView(ctx) {
    var list = ctx.list;
    var host = el("div", "");
    var err = el("p", "err");
    err.setAttribute("role", "alert");
    if (ctx.why && ctx.photos.length > 0) host.appendChild(el("p", "snote", photosCut(ctx.why, list, ctx.photos.length)));
    var seen = {};
    ctx.wrong.forEach(function (text) { seen[text] = (seen[text] || 0) + 1; });
    Object.keys(seen).forEach(function (text) { host.appendChild(el("p", "smallline", plural(seen[text], "photo") + " could not be added. " + text)); });
    if (ctx.photos.length === 0) {
      var again = button("Choose photos", "primary big", function () { ctx.photos = null; choosePhotos(ctx); });
      host.appendChild(again);
      showView({ id: "newphotos", title: "Your new photos", nodes: [host, err], focus: again, form: true });
      return;
    }
    var boxes = [];
    var sending = false;
    var asking = false;
    var status = el("p", "help");
    status.setAttribute("role", "status");
    var bare = function () { return ctx.photos.filter(function (p) { return p.alt.trim() === ""; }); };
    var describe = null;
    if (photosAskOk()) {
      describe = button("Describe them for me", "act askrow", function () { run(); });
      describe.setAttribute("data-act", "describe-all");
      var cost = el("p", "help", photosAskNote(ctx.photos.length));
      cost.id = "hl-describe-cost";
      describe.setAttribute("aria-describedby", cost.id);
      host.appendChild(describe);
      host.appendChild(cost);
    } else creditNote(host);
    host.appendChild(status);
    /* Up to 6 photos an ask; what is back is kept when a later one fails, and words the owner typed stay. */
    var run = function () {
      if (asking || sending) return;
      var todo = bare();
      if (todo.length === 0) { status.textContent = "Each photo has its words already."; return; }
      asking = true;
      ready();
      err.textContent = "";
      status.textContent = "Looking at your photos\u2026";
      var said = "";
      var step = function (at) {
        if (at >= todo.length) return Promise.resolve();
        return photosAskSend(todo.slice(at, at + 6).map(function (p) { return p.id; })).then(function (res) {
          if (!res.ok) { err.textContent = res.message || "That could not be done."; return null; }
          said = res.message || said;
          (res.descriptions || []).forEach(function (d) {
            boxes.forEach(function (b) { if (b.photo.id === d.id && b.box.value.trim() === "") { b.box.value = d.alt; b.photo.alt = d.alt; } });
          });
          return step(at + 6);
        });
      };
      step(0).catch(function (e) {
        if (isSignin(e)) { closeSheet({ noFocus: true }); signedOut(); } else err.textContent = NETWORK;
      }).then(function () {
        asking = false;
        if (!sh.open || sh.ctx !== ctx) return;
        status.textContent = said;
        ready();
        var empty = boxes.filter(function (b) { return b.photo.alt.trim() === ""; })[0];
        (empty ? empty.box : save).focus({ preventScroll: true });
      });
    };
    var ul = el("ul", "nphotos");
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
      var lab = el("label", "fld", "What does this photo show?");
      if (ctx.photos.length > 1) lab.appendChild(el("span", "sr", " Photo " + (i + 1) + " of " + ctx.photos.length));
      var box = el("textarea", "");
      box.id = "hl-photo-say-" + i;
      box.setAttribute("maxlength", String(BOOT.altMax || 200));
      box.setAttribute("rows", "2");
      box.value = photo.alt;
      lab.setAttribute("for", box.id);
      box.addEventListener("input", function () { photo.alt = box.value.replace(/[\r\n]+/g, " "); box.removeAttribute("aria-invalid"); ready(); });
      side.appendChild(lab);
      side.appendChild(box);
      if (photo.small) {
        var small = el("p", "smallline", SMALL_PHOTO);
        small.id = "hl-photo-small-" + i;
        box.setAttribute("aria-describedby", small.id);
        var out = button("Leave it out", "", function () {
          if (sending || asking) return;
          ctx.photos.splice(i, 1);
          if (ctx.photos.length === 0) closeSheet({});
          else photosView(ctx);
        });
        out.setAttribute("aria-describedby", small.id);
        side.appendChild(small);
        side.appendChild(out);
      }
      li.appendChild(side);
      ul.appendChild(li);
      boxes.push({ box: box, photo: photo });
    });
    host.appendChild(ul);
    var why = el("p", "why", "Each photo needs a few words for people who can't see it.");
    why.id = "hl-photos-why";
    var send = function (next) {
      if (sending || asking) return;
      err.textContent = "";
      var empty = boxes.filter(function (b) { return b.photo.alt.trim() === ""; })[0];
      if (empty) {
        if (next) err.textContent = why.textContent;
        else announce(why.textContent);
        empty.box.focus();
        return;
      }
      sending = true;
      ready();
      var many = ctx.photos.length;
      layoutCall({ action: "add-item", block: list.block, list: list.pointer, items: ctx.photos.map(function (p) { var item = {}; item[ctx.field.name] = photoValue(p.id, p.alt, p.focus); return item; }) }, function (res) {
        var went = typeof res.added === "number" ? res.added : many;
        var ids = (res.list ? res.list.added : []).slice(-went);
        closeSheet({ noFocus: true });
        announce("Added " + plural(went, "new photo") + ", not published.");
        var nodes = ids.map(function (a) { return lay.clones[list.block + "|" + list.pointer + "|" + a.id]; }).filter(Boolean);
        /* Cut while it was on its way (another window added some): what is true now is what is said. */
        if (res.left > 0 || ctx.why) say(photosCut(res.left > 0 ? res.why : ctx.why, list, went), true);
        if (next) { next(); return; }
        if (nodes.length === 0) return;
        showNew(nodes[0]);
        nodes.forEach(pop);
        var first = firstSlotIn(nodes[0]);
        if (first) first.node.focus({ preventScroll: true });
      }, function (text) {
        err.textContent = text;
        var at = /^Photo (\d+): /.exec(text || "");
        var bad = at ? boxes[Number(at[1]) - 1] : null;
        if (!bad) return;
        bad.box.setAttribute("aria-invalid", "true");
        bad.box.focus();
      }).then(function (ok) {
        sending = false;
        if (ok === "kept") {
          closeSheet({});
          say("Saved, but the page can't show it yet. Check your connection.");
        } else if (!ok && sh.open && sh.ctx === ctx) ready();
      });
    };
    var save = button("Save", "primary", function () { send(null); });
    save.setAttribute("data-act", "save");
    var ready = function () {
      var short = bare().length > 0;
      why.hidden = !short;
      busyOf(save)(short || sending || asking);
      if (describe) busyOf(describe)(sending || asking);
      if (short) save.setAttribute("aria-describedby", why.id);
      else save.removeAttribute("aria-describedby");
    };
    ready();
    var stick = el("div", "stick");
    var acts = el("div", "acts");
    acts.appendChild(save);
    stick.appendChild(err);
    stick.appendChild(acts);
    stick.appendChild(why);
    showView({ id: "newphotos", title: "Your new photos", nodes: [host, stick], focus: describe && bare().length > 0 ? describe : boxes[0].box, form: true, onLeave: fullOff });
    fullOn();
    sh.err = err;
    sh.finish = { typed: function () { return true; }, save: send };
  }`;

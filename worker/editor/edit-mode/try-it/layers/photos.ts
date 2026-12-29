// The photos layer of the demo (many photos at once), put in at /*HL_PHOTOS*/: the screens are the owner's own (../../layers/photos.ts);
// this keeps the photos in the tab, as one change, and answers Describe them for me with a prepared line. Nothing is sent.
// Spliced after the owner's layer of the same name, so a function defined here wins in the demo.
// Same rules as script.ts: plain ES2020, no backticks or dollar-brace, nodes only through createElement and textContent.
export const TRY_IT_PHOTOS_SCRIPT = String.raw`  /* The tab's own storage holds the photos, so they are kept smaller here than on a site. */
  PHOTO_HEAVY = 250000;
  PHOTO_LONGEST = 1200;
  /* The tab holds each photo itself, so that is what is shown. */
  previewUrl = photosBasePreview;
  photosAskOk = function () { return true; };
  askCost = function (n) { return "Sample. On your own site this uses " + n + " of your monthly asks."; };
  /* Said before the tap: people pressed expecting words about their own photos. */
  photosAskNote = function (n) { return "A sample: this fills in example words, not words about your photos. On your own site the AI writes them from your photos, for " + Math.max(1, Math.ceil(n / 6)) + " of your monthly asks."; };
  PHOTO_SAMPLE = "Sample answer";
  /* Read as real descriptions do; that they are a sample is said beside the box, never in it. */
  var TRY_SAYS = ["A round cake with white icing on a stand", "A tray of warm rolls on the counter", "Two loaves of rye on a wooden board", "A basket of croissants by the window", "A slice of apple pie on a blue plate", "Fresh bread cooling on a rack"];
  var trySaid = 0;

  /* The new photos this tab's draft holds, each once, as the Worker counts them for one publish. */
  function tryFilesHeld() {
    var found = {};
    JSON.stringify([Object.keys(T.edits).map(function (k) { return T.edits[k].value; }), Object.keys(T.items).map(function (k) { return T.items[k].added; }), Object.keys(T.dx).map(function (k) { return T.dx[k].added || null; }), T.lay]).replace(/"upload:(t\d+)"/g, function (all, id) { found[id] = true; return all; });
    return Object.keys(found).length;
  }
  var tryPhotosState = tryState;
  tryState = function (page, docs, extra) {
    var res = tryPhotosState(page, docs, extra);
    res.files = { held: tryFilesHeld(), max: 12 };
    return res;
  };
  /* Several new items in one save: each by the demo's own check, all or none, kept together as one change. */
  var tryPhotosList = tryListAction;
  tryListAction = function (page, body) {
    var list = null;
    (page.lists || []).forEach(function (l) { if (l.block === body.block && l.pointer === body.list) list = l; });
    if (!list || !(Array.isArray(body.items) || body.batch !== undefined)) return tryPhotosList(page, body);
    var d = tryItemDraft(list);
    var was = JSON.stringify(d);
    var back = function (res) { T.items[tryItemKey(list)] = JSON.parse(was); return res; };
    var done = null;
    if (body.batch !== undefined) {
      var gone = d.added.filter(function (a) { return a.batch === body.batch; });
      for (var g = 0; g < gone.length; g++) {
        done = tryPhotosList(page, { action: "remove-item", block: body.block, list: body.list, index: "@" + gone[g].id });
        if (!done.ok) return back(done);
      }
      return done || tryRefuse("That item isn't on this page any more. Reload the page and try again.");
    }
    var room = tryRoom(list) - tryShownRefs(list, d).length;
    var fit = body.items.slice(0, Math.max(1, room));
    var first = d.nextId;
    for (var i = 0; i < fit.length; i++) {
      done = tryPhotosList(page, { action: "add-item", block: body.block, list: body.list, content: fit[i] });
      if (!done.ok) return back(room > 0 ? tryRefuse(list.itemWord + " " + (i + 1) + ": " + done.message) : done);
    }
    if (fit.length > 1) d.added.forEach(function (a) { if (a.id >= first) a.batch = first; });
    return Object.assign(done, { count: tryCount(), id: "@" + first, added: fit.length, left: body.items.length - fit.length, max: tryRoom(list) }, fit.length < body.items.length ? { why: "list" } : {});
  };
  /* The items of one save, by the list they are in: two or more that are still there. */
  function tryBatches() {
    var out = [];
    Object.keys(T.items).forEach(function (k) {
      var by = {};
      T.items[k].added.forEach(function (a) { if (a.batch) (by[a.batch] = by[a.batch] || []).push(a.id); });
      Object.keys(by).forEach(function (b) { if (by[b].length > 1) out.push({ key: k, batch: Number(b), ids: by[b] }); });
    });
    return out;
  }
  var tryPhotosCount = tryCount;
  tryCount = function () {
    return tryBatches().reduce(function (n, b) {
      var parts = b.key.split("|");
      var gone = (T.lay[parts[0]] || []).some(function (x) { return x.key === parts[1] && x.removed; });
      return gone ? n : n - (b.ids.length - 1);
    }, tryPhotosCount());
  };
  var tryPhotosRows = tryRows;
  tryRows = function () {
    var rows = tryPhotosRows();
    tryBatches().forEach(function (b) {
      var ids = b.ids.map(function (id) { return "l:" + b.key + "|a" + id; });
      var parts = b.key.split("|");
      var heading = "";
      tryEntries(parts[0]).forEach(function (e) { if (e.key === parts[1]) heading = e.heading; });
      var said = false;
      rows = rows.filter(function (row) {
        if (ids.indexOf(row.id) < 0) return true;
        if (said) return false;
        said = true;
        row.id = "l:" + b.key + "|b" + b.batch;
        row.text = "Added " + ids.length + " " + HLWords.itemWords(T.items[b.key].word || "Item") + " to " + partWords(heading);
        row.at = T.stamps[row.id] || row.at;
        if (row.back) row.back = { route: "layout", body: { page: parts[0], action: "remove-item", block: Number(parts[1]), list: parts[2], batch: b.batch } };
        return true;
      });
    });
    return rows.sort(function (a, b) { return b.at - a.at; });
  };
  var tryPhotosLabel = tryLabelFor;
  tryLabelFor = function (name, body, res, before, changes) {
    var b = body || {};
    if (name !== "layout" || !(Array.isArray(b.items) || b.batch !== undefined) || !res || !res.list) return tryPhotosLabel(name, body, res, before, changes);
    var word = HLWords.itemWords(res.list.itemWord);
    var where = tryWhere(typeof b.page === "string" ? b.page : pagePath);
    if (b.batch !== undefined) return "took out " + word + " on " + where;
    return res.added > 1 ? "added " + res.added + " " + word + " on " + where : tryPhotosLabel(name, body, res, before, changes);
  };
  photosAskSend = function (ids) {
    return Promise.resolve({ ok: true, outcome: "done", message: "These are sample words, not made from your photos. Change any you like.", descriptions: ids.map(function (id) { return { id: id, alt: TRY_SAYS[trySaid++ % TRY_SAYS.length] }; }) });
  };`;

// The quick layer of the demo (Quick changes), put in at /*HL_QUICK*/. The screen is the owner's; the demo only has to say
// which jobs there are: the build's site file (or the sample page's own `site`) carries them, and they go on the state answer.
// Spliced after the owner's layer of the same name, so a function defined here wins in the demo.
// Same rules as script.ts: plain ES2020, no backticks or dollar-brace, nodes only through createElement and textContent.
export const TRY_IT_QUICK_SCRIPT = `
  var tryJobsList = null;
  function tryJobs() {
    if (!tryJobsList) {
      tryJobsList = tryOwnOr("site", fetch("/_try-it/site.json", { credentials: "same-origin", headers: { accept: "application/json" } })).then(function (file) {
        return file && Array.isArray(file.jobs) ? file.jobs : [];
      }).catch(function () { return []; });
    }
    return tryJobsList;
  }
  var tryQuickApi = api;
  api = function (method, url, body) {
    var answer = tryQuickApi(method, url, body);
    if (method !== "GET" || String(url).indexOf("/owner/edit/state") !== 0) return answer;
    return Promise.all([answer, tryJobs()]).then(function (got) {
      if (got[0] && got[0].ok) got[0].jobs = got[1];
      return got[0];
    });
  };

  /* With the demo's ask off, the sample asks are what a visitor is looking for: Send with nothing typed opens them, and so does a row of Quick changes. */
  var tryQuickSend = lineSend;
  lineSend = function () {
    if (EXTRA.noAsk && SAMPLES && !line.busy && !lineHolds()) {
      var about = line.ctx;
      lineLeave(function () { if (about) lineAim(about); chatGo(true); });
      return;
    }
    tryQuickSend();
  };
  var tryQuickView = quickView;
  quickView = function (ctx) {
    tryQuickView(ctx);
    if (!SAMPLES) return;
    var other = sh.body.querySelector(".qelse");
    var row = button("See sample asks", "act", function () { askScreen(sh.ctx || lineCtx()); });
    row.setAttribute("data-act", "own-samples");
    other.parentNode.insertBefore(row, other);
  };
`;

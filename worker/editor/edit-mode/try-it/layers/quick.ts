// The quick layer of the demo (Quick changes), put in at /*HL_QUICK*/. The screen is the owner's; the demo only has to say
// which jobs there are: the build's site file (or the sample page's own `site`) carries them, and they go on the state answer.
// With the ask off, a typed sentence that names a job offers that job.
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

  /* With the demo's ask off, a typed sentence gets the one line, and the job its words name as a button to do it by hand. */
  var TRY_JOB_WORDS = [
    [/\\b(instagram|facebook)\\b/i, "social-links"],
    [/\\b(towns?|deliver\\w*)\\b/i, "areas-served"],
    [/\\bcolou?rs?\\b/i, "logo-colors"],
    [/\\bgoogle\\b/i, "search-text"],
    [/\\bclosed\\b/i, "closed-day"],
    [/\\bhours\\b/i, "regular-hours"],
    [/\\bphotos?\\b/i, "swap-photo"],
    [/\\b(new page|add a page|another page)\\b/i, "new-page"]
  ];
  var TRY_ASKS_AI = "On your own site, this asks the AI.";
  var tryOwnRow = null;
  function tryOwnClear() {
    if (tryOwnRow) tryOwnRow.remove();
    tryOwnRow = null;
  }
  var tryQuickSend = lineSend;
  lineSend = function () {
    tryOwnClear();
    var typed = line.box.value;
    tryQuickSend();
    if (!EXTRA.noAsk || !line.status || line.status.textContent !== EXTRA.noAsk) return;
    var found = TRY_JOB_WORDS.filter(function (pair) { return pair[0].test(typed); })[0];
    var job = found ? quickJob(found[1]) : null;
    if (!job) {
      /* Samples are promised only where they are below. */
      lineSay(TRY_ASKS_AI + (sh.body.querySelector("[data-sample]") ? " Try a sample below." : ""));
      return;
    }
    lineSay("You can do that yourself:");
    tryOwnRow = button(job.words, "act", function () { tryOwnClear(); quickChoose(job); });
    tryOwnRow.setAttribute("data-act", "own-job");
    line.status.parentNode.insertBefore(tryOwnRow, line.status.nextSibling);
  };
  var tryQuickShowView = showView;
  showView = function (spec) {
    tryOwnClear();
    tryQuickShowView(spec);
  };
  var tryQuickReset = lineReset;
  lineReset = function () {
    tryOwnClear();
    tryQuickReset();
  };
`;

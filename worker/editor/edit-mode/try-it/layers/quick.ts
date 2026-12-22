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
`;

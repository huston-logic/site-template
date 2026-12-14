// out/_owner/guide/print.js: the one same-origin script the in-site guide loads. It shows the guide's "Print or save as PDF"
// button and prints on a click. Without JavaScript the button stays hidden and the browser's own Print still works.
export const PRINT_JS = `(function () {
  var button = document.getElementById("print");
  if (!button) return;
  button.hidden = false;
  button.addEventListener("click", function () { window.print(); });
})();
`;

// The inline script that adds Edit mode's editor to a page for a signed-in owner (design E1). It runs only where the
// build carries markers, and does nothing without the `hl_edit=1` cookie, which `/owner/edit` sets after the owner's
// sign-in; the editor script itself sits behind that sign-in. Plain ES5, kept small: it is on every page.
export const EDIT_LOADER =
  "if(/(^|; )hl_edit=1(;|$)/.test(document.cookie)){var s=document.createElement('script');s.src='/owner/edit/editor.js';document.head.appendChild(s)}";

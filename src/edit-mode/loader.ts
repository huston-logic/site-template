import { TRY_IT_FLAG, TRY_IT_PARAM, TRY_IT_SCRIPT_PATH } from "../../worker/editor/edit-mode/try-it/contract.ts";

// The inline script that adds Edit mode's editor to a page for a signed-in owner (design E1). It runs only where the
// build carries markers, and does nothing without the `hl_edit=1` cookie, which `/owner/edit` sets after the owner's
// sign-in; the editor script itself sits behind that sign-in. Plain ES5, kept small: it is on every page.
export const EDIT_LOADER =
  "if(/(^|; )hl_edit=1(;|$)/.test(document.cookie)){var s=document.createElement('script');s.src='/owner/edit/editor.js';document.head.appendChild(s)}";

// Try-it mode's loader (docs/superpowers/specs/2026-12-10-edit-mode-build-3-design.md, T3), used instead of EDIT_LOADER in a
// build that carries try-it. The owner's cookie wins and loads the real editor exactly as above. Otherwise `?try-it` in the
// address sets the tab's flag, and the flag loads the static try-it editor. Until an editor is loaded, a click on a same-site
// `?try-it` link goes to a full page load (before the site's client router can take it), so this loader runs on that page.
const P = TRY_IT_PARAM;
const SEEN = `/[?&]${P}(&|=|$)/`;
export const TRY_IT_LOADER =
  "(function(){var hl=0,hq=" + SEEN + ".test(location.search);" +
  "function hs(p){var s=document.createElement('script');s.src=p;document.head.appendChild(s);hl=1}" +
  "if(/(^|; )hl_edit=1(;|$)/.test(document.cookie))hs('/owner/edit/editor.js');" +
  "else{var hf=0;try{if(hq)sessionStorage.setItem('" + TRY_IT_FLAG + "','1');hf=sessionStorage.getItem('" + TRY_IT_FLAG + "')==='1'}catch(e){}" +
  "if(hq||hf)hs('" + TRY_IT_SCRIPT_PATH + "')}" +
  "if(!hl)document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[href]');" +
  "if(!a||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||a.hasAttribute('download')||(a.target&&a.target!=='_self'))return;" +
  "if(a.origin===location.origin&&" + SEEN + ".test(a.search)){e.preventDefault();e.stopPropagation();location.assign(a.href)}},true)})()";

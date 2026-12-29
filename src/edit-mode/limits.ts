// What the owner reads when something can't be done as asked: why, and what they can do instead. The one home of these words, read by the Worker,
// the editor's script and the demo. Import-free.

/** Refusals that are about the request, not about a limit of the site. */
export const CANT = {
  part: "That part of the page is set by the site's design, so it can't be changed here. Its words and photos can. For anything else, send to a person.",
  list: "That part of the page isn't a list, so nothing can be added to it, moved or taken out. Its words can still be changed. For more, send to a person.",
  page: "That page isn't one of your live pages, so its parts can't be changed. Open a page of your site and change it there.",
  kind: "Your site has no place for one of those yet. Send to a person to have one added.",
  prices: "That part of the prices is set by the site's design, so it can't be changed here. Send to a person and say what it should be.",
  old: "This page is older than your site. Load it again, then try once more. Your changes are kept.",
  elsewhere: "That was sent from another address than your site's own. Open your site there and try again.",
  tooMuch: "That is too much to save in one go. Make the words shorter, or add fewer photos at a time.",
  back: "You changed other things after it, so it can't be taken back on its own. Undo goes back one step at a time, and Your changes has Take back beside each change.",
  review: "It has been too long since these changes were checked. Close this and press Publish again. Your changes are kept.",
  queue: "GitHub didn't take the change just now, so it was stopped and nothing is live. Publish again in a minute.",
  answer: "Your answer wasn't saved, because the site was busy. Try again in a moment.",
} as const;

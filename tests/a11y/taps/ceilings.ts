// The most taps each job may take. PR 1 wrote the numbers of 22 December 2026; the PR that meets a job's budget lowers its
// ceiling to it. `null`: the job cannot be done today. A ceiling above the job's budget, and every null, says why.
// `sentence: true` (tier 1 only): the job meets its budget by one sentence in the ask line, so its taps may stay above it.
import { siteConfig } from "../../../site.config";

export type Ceiling = { ceiling: number | null; reason?: string; sentence?: true };

const within = (ceiling: number): Ceiling => ({ ceiling });
const over = (ceiling: number, taps: string): Ceiling => ({ ceiling, reason: `today's editor: ${taps}` });
const cannot = (reason: string): Ceiling => ({ ceiling: null, reason });

export const CEILINGS: Record<string, Ceiling> = {
  "closed-day": { ceiling: 3, sentence: true, reason: "Quick changes, the job, Save (the day is not a tap); one sentence in the ask line does it alone" },
  "regular-hours": within(2),
  announcement: within(2),
  "fix-words": within(2),
  "swap-photo": within(2),
  "change-price": within(2),
  "contact-details": within(2),
  "gallery-photos": within(3),
  "add-review": over(4, "Add a review, the box for their name, the tick that the words are real, Save: the name and the tick are each asked for on purpose"),
  services: within(3),
  "team-member": within(3),
  "special-offer": within(2),
  "question-answer": within(3),
  "write-post": within(3),
  "add-event": within(3),
  "price-list-item": within(2),
  "button-words": within(2),
  "book-now": within(3),
  "social-links": within(4),
  "add-video": within(3),
  "replace-pdf": cannot("no PDF on the sample page, and the demo uploads nothing, so it has no file for a button to go to"),
  "hide-and-show": within(3),
  "areas-served": within(4),
  "menu-links": siteConfig.fixedMenu ? cannot("this site's menu is code") : within(3),
  "new-page": within(4),
  "about-story": within(2),
  hiring: within(3),
  "before-and-after": within(4),
  "booking-days": cannot("booking is off, and the editor has no screen for it"),
  "catalog-piece": cannot("no catalog on the sample site"),
  "gift-card-amounts": cannot("gift cards are off, and the editor has no screen for them"),
  "logo-colors": siteConfig.fixedBrand ? cannot("this site's brand is set by Huston Logic") : within(3),
  "search-text": within(4),
  "add-button": over(5, "the part, Add a button, Where it goes, the page, Save: its words, where it goes and Save are each asked for on purpose"),
};

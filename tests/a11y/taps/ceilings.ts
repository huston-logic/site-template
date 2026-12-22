// The most taps each job may take. PR 1 wrote the numbers of 22 December 2026; the PR that meets a job's budget lowers its
// ceiling to it. `null`: the job cannot be done today. A ceiling above the job's budget, and every null, says why.
// `sentence: true` (tier 1 only): the job meets its budget by one sentence in the ask line, so its taps may stay above it.
export type Ceiling = { ceiling: number | null; reason?: string; sentence?: true };

const within = (ceiling: number): Ceiling => ({ ceiling });
const over = (ceiling: number, taps: string): Ceiling => ({ ceiling, reason: `today's editor: ${taps}` });
const cannot = (reason: string): Ceiling => ({ ceiling: null, reason });

export const CEILINGS: Record<string, Ceiling> = {
  "closed-day": cannot("hours are weekly only, and the announcement cannot be edited"),
  "regular-hours": within(2),
  announcement: cannot('the announcement says "Huston Logic can change it for you", and has no end date'),
  "fix-words": within(2),
  "swap-photo": within(2),
  "change-price": within(2),
  "contact-details": within(2),
  "gallery-photos": over(4, "Add a photo, Choose a photo, the Caption box, Done"),
  "add-review": over(4, "Add a review, the box for their name, the tick that the words are real, Save: the name and the tick are each asked for on purpose"),
  services: within(3),
  "team-member": within(3),
  "special-offer": within(2),
  "question-answer": within(3),
  "write-post": over(4, "Add a post, the Summary box, the First paragraph box, Save"),
  "add-event": within(3),
  "price-list-item": within(2),
  "button-words": within(2),
  "book-now": within(3),
  "social-links": within(4),
  "add-video": within(3),
  "replace-pdf": cannot("no PDF on the sample page, and a button cannot go to a file the owner adds"),
  "hide-and-show": within(3),
  "areas-served": within(4),
  "menu-links": within(4),
  "new-page": over(6, "More in the bar, New, Page, the title box, the description box, Make the page"),
  "about-story": within(2),
  hiring: within(3),
  "before-and-after": within(4),
  "booking-days": cannot("booking is off, and the editor has no screen for it"),
  "catalog-piece": cannot("no catalog on the sample site"),
  "gift-card-amounts": cannot("gift cards are off, and the editor has no screen for them"),
  "logo-colors": within(3),
  "search-text": within(4),
};

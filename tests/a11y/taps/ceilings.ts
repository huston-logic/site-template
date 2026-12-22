// The most taps each job may take. PR 1 wrote the numbers of 22 December 2026; the PR that meets a job's budget lowers its
// ceiling to it. `null`: the job cannot be done today. A ceiling above the job's budget, and every null, says why.
// `sentence: true` (tier 1 only): the job meets its budget by one sentence in the ask line, so its taps may stay above it.
export type Ceiling = { ceiling: number | null; reason?: string; sentence?: true };

const within = (ceiling: number): Ceiling => ({ ceiling });
const over = (ceiling: number, taps: string): Ceiling => ({ ceiling, reason: `today's editor: ${taps}` });
const cannot = (reason: string): Ceiling => ({ ceiling: null, reason });

const addItem = "the section's heading, More, Add";

export const CEILINGS: Record<string, Ceiling> = {
  "closed-day": cannot("hours are weekly only, and the announcement cannot be edited"),
  "regular-hours": within(2),
  announcement: cannot('the announcement says "Huston Logic can change it for you", and has no end date'),
  "fix-words": within(2),
  "swap-photo": within(2),
  "change-price": cannot("no price and no price field on the sample page"),
  "contact-details": within(2),
  "gallery-photos": over(8, `${addItem}; the new photo, Choose a photo, Close; its caption, Done`),
  "add-review": cannot('"Add a review" is switched off'),
  "services": over(7, `${addItem}; its name, Done; its words, Done`),
  "team-member": over(5, "the section's heading, More, Add a team member, the Role box, Add this team member"),
  "special-offer": cannot("no offer section on the sample page yet"),
  "question-answer": over(7, `${addItem}; the question, Done; the answer, Done`),
  "write-post": over(6, "the section's heading, More, Add a post, the Summary box, the First paragraph box, Add this post"),
  "add-event": over(6, "the section's heading, More, Add an event, the Place box, the Description box, Add this event"),
  "price-list-item": cannot("no price list on the sample page yet"),
  "button-words": within(2),
  "book-now": within(3),
  "social-links": within(4),
  "add-video": over(5, "the section's heading, More, Add a video, the Video address box, Add this video"),
  "replace-pdf": cannot("no PDF on the sample page, and a button cannot go to a file the owner adds"),
  "hide-and-show": within(3),
  "areas-served": within(4),
  "menu-links": within(4),
  "new-page": over(6, "Quick changes, More things, the job, the title box, the description box, Make the page"),
  "about-story": within(2),
  hiring: cannot('no "We\'re hiring" section on the sample page yet'),
  "before-and-after": cannot("no before-and-after section on the sample page yet"),
  "booking-days": cannot("booking is off, and the editor has no screen for it"),
  "catalog-piece": cannot("no catalog on the sample site"),
  "gift-card-amounts": cannot("gift cards are off, and the editor has no screen for them"),
  "logo-colors": within(3),
  "search-text": within(4),
};

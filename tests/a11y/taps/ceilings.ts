// The most taps each job may take. PR 1 writes today's numbers (22 December 2026); the PR that meets a job's budget lowers its
// ceiling to it. `null`: the job cannot be done today. A ceiling above the job's budget, and every null, says why.
// `sentence: true` (tier 1 only): the job meets its budget by one sentence in the ask line, so its taps may stay above it.
export type Ceiling = { ceiling: number | null; reason?: string; sentence?: true };

const within = (ceiling: number): Ceiling => ({ ceiling });
const over = (ceiling: number, taps: string): Ceiling => ({ ceiling, reason: `today's editor: ${taps}` });
const cannot = (reason: string): Ceiling => ({ ceiling: null, reason });

const addItem = "the section's heading, New, Item in this list";
const words = "Text, Change the words, Done";

export const CEILINGS: Record<string, Ceiling> = {
  "closed-day": cannot("hours are weekly only, and the announcement cannot be edited"),
  "regular-hours": over(3, "the hours, Business, Save facts"),
  announcement: cannot('the announcement says "Huston Logic can change it for you", and has no end date'),
  "fix-words": over(4, `the words, ${words}`),
  "swap-photo": over(4, "the photo, Image, Take or choose a photo, Save"),
  "change-price": cannot("no price and no price field on the sample page"),
  "contact-details": over(3, "the phone number, Text, Done"),
  "gallery-photos": over(11, `${addItem}; the new photo, Image, Take or choose a photo, Save; its caption, ${words}`),
  "add-review": cannot('"Add a review" is switched off'),
  services: over(11, `${addItem}; its name, ${words}; its words, ${words}`),
  "team-member": over(5, "the section's heading, New, Add a team member, the Role box, Add this team member"),
  "special-offer": cannot("no offer section, and nothing has a last day"),
  "question-answer": over(11, `${addItem}; the question, ${words}; the answer, ${words}`),
  "write-post": over(6, "the section's heading, New, Add a post, the Summary box, the First paragraph box, Add this post"),
  "add-event": over(6, "the section's heading, New, Add an event, the Day box, the box for a line about it, Add this event"),
  "price-list-item": cannot("no menu or price-list section"),
  "button-words": over(4, "the button, Button, Change the words, Done"),
  "book-now": over(4, "the button, Button, Change where it goes, a page"),
  "social-links": within(4),
  "add-video": over(5, "the section's heading, New, Add a video, the Video address box, Add this video"),
  "replace-pdf": cannot("no PDF on the sample page, and a button cannot go to a file the owner adds"),
  "hide-and-show": within(4),
  "areas-served": within(4),
  "menu-links": within(4),
  "new-page": over(6, "the headline, New, Page, the title box, the description box, Make the page"),
  "about-story": within(4),
  hiring: cannot('no "We\'re hiring" section'),
  "before-and-after": cannot("no before-and-after section"),
  "booking-days": cannot("booking is off, and the editor has no screen for it"),
  "catalog-piece": cannot("no catalog on the sample site"),
  "gift-card-amounts": cannot("gift cards are off, and the editor has no screen for them"),
  "logo-colors": within(3),
  "search-text": within(4),
};

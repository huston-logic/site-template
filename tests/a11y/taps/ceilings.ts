// The most taps each job may take. PR 1 writes today's numbers; the PR that meets a job's budget lowers its ceiling to it.
// `null`: the job cannot be done today. A ceiling above the job's budget, and every null, says why.
export type Ceiling = { ceiling: number | null; reason?: string };

const NOT_MEASURED: Ceiling = { ceiling: null, reason: "not measured yet" };

export const CEILINGS: Record<string, Ceiling> = {
  "closed-day": NOT_MEASURED,
  "regular-hours": NOT_MEASURED,
  announcement: NOT_MEASURED,
  "fix-words": NOT_MEASURED,
  "swap-photo": NOT_MEASURED,
  "change-price": NOT_MEASURED,
  "contact-details": NOT_MEASURED,
  "gallery-photos": NOT_MEASURED,
  "add-review": NOT_MEASURED,
  services: NOT_MEASURED,
  "team-member": NOT_MEASURED,
  "special-offer": NOT_MEASURED,
  "question-answer": NOT_MEASURED,
  "write-post": NOT_MEASURED,
  "add-event": NOT_MEASURED,
  "price-list-item": NOT_MEASURED,
  "button-words": NOT_MEASURED,
  "book-now": NOT_MEASURED,
  "social-links": NOT_MEASURED,
  "add-video": NOT_MEASURED,
  "replace-pdf": NOT_MEASURED,
  "hide-and-show": NOT_MEASURED,
  "areas-served": NOT_MEASURED,
  "menu-links": NOT_MEASURED,
  "new-page": NOT_MEASURED,
  "about-story": NOT_MEASURED,
  hiring: NOT_MEASURED,
  "before-and-after": NOT_MEASURED,
  "booking-days": NOT_MEASURED,
  "catalog-piece": NOT_MEASURED,
  "gift-card-amounts": NOT_MEASURED,
  "logo-colors": NOT_MEASURED,
  "search-text": NOT_MEASURED,
};

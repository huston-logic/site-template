// Everyday words and the job each names, for the demo while its AI is off (its quick layer, as HLJobWords): the first row
// that fits, among the jobs this site can do, is offered. More telling words stand higher. One test per row (job-words.test.ts).
// A third part rules a row out. No lookbehind: an older Safari cannot read the whole script with one in it. Import-free.
export const JOB_WORDS: readonly (readonly [RegExp, string, RegExp?])[] = [
  // Words that say what kind of thing it is stand above what the new words themselves talk about.
  [/\b(typos?|misspell\w*|misspelt|headlines?|(fix|change) (some|the|these) (words|wording))\b/i, "fix-words", /\b(photos?|pictures?|colou?rs?|buttons?|menu)\b/i],
  // "Questions? Call Sam" only says where to send them.
  [/\b(faqs?|questions?\b(?![?,]* (please )?(call|text|phone|ring|e-?mail|message|contact|ask)\b)|(keep|always) asking)\b/i, "question-answer", /\bi have (a|some) questions?\b/i],
  [/\bclosed\b/i, "closed-day"],
  // "Two weeks' notice" is no announcement.
  [/\b(announcements?|banners?|(a|the) notice|(line|message|note)\b[^.]* at the (very )?top)\b/i, "announcement", /\b(photos?|pictures?|colou?rs?)\b/i],
  [/\b(instagram|facebook|social media)\b/i, "social-links"],
  [/\b(hiring|to hire)\b/i, "hiring"],
  [/\b(hide|take\b[^.]* (part|section)\b[^.]* off|(show|bring)\b[^.]* (part|section)\b[^.]* (again|back))\b/i, "hide-and-show"],
  [/\b(reviews?|testimonials?|customers? (said|says?)|customer\b[^:]* wrote)\b/i, "add-review"],
  [/\bgoogle\b/i, "search-text"],
  // Never the bare word: "make the page friendlier" asks for no new page.
  [/\b((new|another|extra|add an?) page|(new|another|add an?|create an?) \w+ page)\b/i, "new-page"],
  [/\b(deals?|sales?|discounts?|(an?|the|this|our|special|new|holiday|christmas|spring|summer|fall|winter|weekend) offers?)\b/i, "special-offer"],
  // The thing, never the verb: "we now offer delivery" runs no offer.
  [/\boffer\b/i, "special-offer", /\b(we|i|you|they|who|now|also|only|still|always|to|can|could|will|would|do|not|don't) offer\b/i],
  // The site's own menu, never the food one: that is the next row.
  [/\b(menu links?|links? (in|on|to) the menu|(rename|reorder|move|put)\b.* in the menu|menu at the top|menu (still )?says)\b/i, "menu-links"],
  [/\b(price list|(our|my|food|lunch|dinner) menu|(on|to|off|from) the menu)\b/i, "price-list-item"],
  [/\b(prices?|pricing|costs?)\b/i, "change-price"],
  [/\b(videos?|youtube|vimeo|clips?)\b/i, "add-video"],
  [/\b(before[- ]and[- ]after|before (photos?|pictures?))\b/i, "before-and-after"],
  // Several photos are added; one is swapped.
  [/\b(gallery|(put up|add|upload|post|more)\b[^.]* (photos|pictures))\b/i, "gallery-photos"],
  [/\b(photos?|pictures?)\b/i, "swap-photo"],
  [/\b(colou?rs?|logo)\b/i, "logo-colors"],
  [/\bbook now\b/i, "book-now"],
  [/\bbuttons?\b/i, "button-words"],
  [/\b(class(es)?|events?|workshops?|coming up)\b/i, "add-event"],
  [/\b(news|posts?|articles?)\b/i, "write-post"],
  [/\b((our|the|my) story|about us)\b/i, "about-story"],
  [/\b(towns?|deliver\w*|(places|areas) we serve)\b/i, "areas-served"],
  // "My phone" is where a photo is, not a number. Above the services: "our email for customer service" is none of them.
  [/\b(phone number|(our|the|new) (phone|e-?mail|address))\b/i, "contact-details"],
  [/\b(services?|list of what|what we (do|make|offer))\b/i, "services"],
  [/\b(hired|team|bakers?|staff)\b/i, "team-member"],
  [/\bholidays?\b/i, "closed-day"],
  [/\b(hours|open|opens|opening|close|closes|closing)\b/i, "regular-hours"],
  [/\$ ?\d/, "change-price"],
];

/** The job a sentence names, among `jobs` (the ids this site can do), or null. */
export function jobIn(text: string, jobs: readonly string[]): string | null {
  const row = JOB_WORDS.find(([words, id, not]) => jobs.includes(id) && words.test(text) && !not?.test(text));
  return row === undefined ? null : row[1];
}

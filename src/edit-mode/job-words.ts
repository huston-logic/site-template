// Everyday words and the job each names, for the demo while its AI is off (its quick layer, as HLJobWords): the first row
// that fits, among the jobs this site can do, is offered. More telling words stand higher. One test per row (job-words.test.ts).
// Import-free.
export const JOB_WORDS: readonly (readonly [RegExp, string])[] = [
  [/\b(instagram|facebook|social media)\b/i, "social-links"],
  [/\bclosed\b/i, "closed-day"],
  [/\b(hiring|to hire)\b/i, "hiring"],
  [/\b(reviews?|testimonials?|customers? said)\b/i, "add-review"],
  [/\bgoogle\b/i, "search-text"],
  // Never the bare word: "make the page friendlier" asks for no new page.
  [/\b((new|another|extra|add an?) page|(new|another|add an?|create an?) \w+ page)\b/i, "new-page"],
  // The thing, never the verb: "we now offer delivery" runs no offer.
  [/\b(deals?|sales?|discounts?|(an?|the|this|our|special|new|holiday|christmas|spring|summer|fall|winter|weekend) offers?)\b/i, "special-offer"],
  // The site's own menu, never the food one: that is the next row.
  [/\b(menu links?|links? (in|on|to) the menu|(rename|reorder|move|put)\b.* in the menu|menu at the top|menu (still )?says)\b/i, "menu-links"],
  [/\b(price list|(our|my|food|lunch|dinner) menu|(on|to|off|from) the menu)\b/i, "price-list-item"],
  [/\b(prices?|pricing|costs?)\b/i, "change-price"],
  [/\bvideos?\b/i, "add-video"],
  [/\b(photos?|pictures?)\b/i, "swap-photo"],
  [/\b(colou?rs?|logo)\b/i, "logo-colors"],
  [/\bbook now\b/i, "book-now"],
  [/\bbuttons?\b/i, "button-words"],
  [/\b(class(es)?|events?|workshops?|coming up)\b/i, "add-event"],
  [/\b(news|posts?|articles?)\b/i, "write-post"],
  [/\b(towns?|deliver\w*)\b/i, "areas-served"],
  [/\b(hired|team|bakers?|staff)\b/i, "team-member"],
  [/\bholidays?\b/i, "closed-day"],
  [/\b(hours|open|opens|opening|close|closes|closing)\b/i, "regular-hours"],
];

/** The job a sentence names, among `jobs` (the ids this site can do), or null. */
export function jobIn(text: string, jobs: readonly string[]): string | null {
  const row = JOB_WORDS.find(([words, id]) => jobs.includes(id) && words.test(text));
  return row === undefined ? null : row[1];
}

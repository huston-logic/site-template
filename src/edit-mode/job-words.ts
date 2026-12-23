// Everyday words and the job each names, for the demo while its AI is off (try-it/layers/quick.ts puts the table in its script): the
// first row that fits, among the jobs this site can do, is offered. More telling words stand higher. One test per row
// (job-words.test.ts). Import-free.
export const JOB_WORDS: readonly (readonly [RegExp, string])[] = [
  [/\b(instagram|facebook|social media)\b/i, "social-links"],
  [/\bclosed\b/i, "closed-day"],
  [/\b(hiring|to hire)\b/i, "hiring"],
  [/\b(reviews?|testimonials?|customers? said)\b/i, "add-review"],
  [/\bgoogle\b/i, "search-text"],
  // Never the bare word: "make the page friendlier" asks for no new page.
  [/\b((new|another|extra|add an?) page|(new|another|add an?|create an?) \w+ page)\b/i, "new-page"],
  [/\b(offers?|deals?|sales?|discounts?)\b/i, "special-offer"],
  [/\b(prices?|pricing|costs?)\b/i, "change-price"],
  [/\bvideos?\b/i, "add-video"],
  [/\b(photos?|pictures?)\b/i, "swap-photo"],
  [/\b(colou?rs?|logo)\b/i, "logo-colors"],
  [/\b(class(es)?|events?|workshops?|coming up)\b/i, "add-event"],
  [/\b(news|posts?|articles?)\b/i, "write-post"],
  [/\b(menus?|links?)\b/i, "menu-links"],
  [/\b(hired|team|bakers?|staff)\b/i, "team-member"],
  [/\b(towns?|deliver\w*)\b/i, "areas-served"],
  [/\bholidays?\b/i, "closed-day"],
  [/\b(hours|open|opens|opening|close|closes|closing)\b/i, "regular-hours"],
];

/** The job a sentence names, among `jobs` (the ids this site can do), or null. */
export const jobIn = (text: string, jobs: readonly string[]): string | null => JOB_WORDS.find(([words, id]) => jobs.includes(id) && words.test(text))?.[1] ?? null;

/** The table as plain JavaScript. */
export const jobWordsSource = (): string => `[${JOB_WORDS.map(([words, id]) => `[${words.toString()}, ${JSON.stringify(id)}]`).join(", ")}]`;

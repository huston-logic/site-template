import assert from "node:assert/strict";
import { test } from "node:test";
import { JOB_WORDS, jobIn } from "./job-words.ts";
import { JOBS } from "./jobs.ts";

const all = JOBS.map((job) => job.id);

/** One row of the table each, in its order: sentences that must land on that row's job. */
const SAID: readonly (readonly [string, readonly string[]])[] = [
  ["fix-words", ["there's a typo", "a new headline", "fix the wording"]],
  ["question-answer", ["add a question about parking", "our FAQ", "people always asking about nuts"]],
  ["closed-day", ["We're closed Friday", "closed for a staff party", "is the shop closed on the page"]],
  ["announcement", ["a banner about Easter orders", "put up a notice", "a line at the top of the site"]],
  ["social-links", ["We have a new Instagram page", "our facebook changed", "add our social media"]],
  ["hiring", ["We're hiring", "we want to hire a baker"]],
  ["hide-and-show", ["hide the team", "take the events part off the page", "bring the videos part back"]],
  ["add-review", ["add a review from Google", "a customer said something nice", "new testimonial", "a customer wrote to me", "what customers say"]],
  ["search-text", ["how we look on Google"]],
  ["new-page", ["I want a new page about our classes", "can you add a page", "we need another page", "create a catering page"]],
  ["special-offer", ["run a holiday offer", "a special offer", "our offer ends Friday", "10% off deal", "a sale on bread"]],
  ["special-offer", ["the rye loaf offer", "stop the two-for-one offer"]],
  ["menu-links", ["rename Home in the menu", "a menu link", "the link in the menu is wrong", "the menu at the top", "The menu still says Home"]],
  ["price-list-item", ["add the soup to our menu", "our price list", "take the pie off the menu", "change a dish on our menu"]],
  ["change-price", ["the price of the class went up", "bread costs 8 dollars now", "delivery costs 5 dollars", "change what it cost"]],
  ["add-video", ["put a video of the class up", "a link to a video"]],
  ["before-and-after", ["a before and after", "a before photo of the kitchen"]],
  ["gallery-photos", ["add photos of our cakes", "more pictures", "the gallery"]],
  ["swap-photo", ["a better photo of the team", "change the picture"]],
  ["logo-colors", ["our logo", "change the color of the menu", "different colours for the buttons"]],
  ["book-now", ["the Book now button links to the wrong place", "book now should go to our new system"]],
  ["button-words", ["the button says the wrong thing", "where the button goes to"]],
  ["add-event", ["We have a new class", "an event on Saturday", "bread workshop coming up", "holiday event"]],
  ["write-post", ["share some news", "write a post", "an article about rye"]],
  ["about-story", ["our story", "the words about us"]],
  ["areas-served", ["we now deliver to Riverside", "We now offer delivery to Springfield", "the bakery offers delivery", "a new town"]],
  ["contact-details", ["our phone number changed", "a new address", "our e-mail"]],
  ["services", ["we have a new service", "the list of what we make"]],
  ["team-member", ["we hired Sam", "someone joined the team", "a new baker", "the staff changed"]],
  ["closed-day", ["we're off for the holiday", "holidays"]],
  ["regular-hours", ["new hours", "we open at 7 now", "we close at five"]],
  ["change-price", ["the rye loaf is $6 now"]],
];

test("every row of the table is reached by everyday words", () => {
  assert.deepEqual(JOB_WORDS.map(([, id]) => id), SAID.map(([id]) => id));
  SAID.forEach(([id, sentences], row) => {
    for (const said of sentences) assert.equal(jobIn(said, all), id, `row ${row + 1}: ${said}`);
    // Its first sentence is this row's own, whatever stands above it.
    assert.ok(sentences.some((said) => JOB_WORDS[row][0].test(said)), `row ${row + 1} matches none of its own`);
  });
});

/** What owners typed (a: a simulated first-time owner's own words) and the job it names, or none. */
const TYPED: readonly (readonly [string, string | null])[] = [
  ["We're closed this Friday for the holiday. Make the website say so.", "closed-day"],
  ["We will be closed on New Year's Day.", "closed-day"],
  ["We now close at 4 pm on Saturdays, not 1 pm. Fix the hours on the website.", "regular-hours"],
  ["We open at 7 now on weekdays.", "regular-hours"],
  ["Put a line at the very top of the website that says: Order your holiday pies by Tuesday.", "announcement"],
  ["Put a banner at the top that says we are taking Easter orders.", "announcement"],
  ["The big headline at the top should say: Fresh bread, baked before sunrise", "fix-words"],
  ["There is a typo in the headline.", "fix-words"],
  ["I want a different picture next to the part about our small bakery. Use a photo from my phone.", "swap-photo"],
  ["Change the picture of the oven for a better one.", "swap-photo"],
  ["The sourdough loaf costs $9 now. Fix the price on the website.", "change-price"],
  ["The rye loaf is $6 now.", "change-price"],
  ["Our phone number changed to (555) 010-0142. Fix it on the website.", "contact-details"],
  ["Our email changed to hello@example.com.", "contact-details"],
  ["Put up the photos from Saturday's market, with the other photos from the shop.", "gallery-photos"],
  ["Add more photos of our cakes.", "gallery-photos"],
  ["A customer, Dana P., wrote to me: 'Best cinnamon rolls in town.' She said I can put it on the website. Add it with the other things customers say.", "add-review"],
  ["Add a review from a customer.", "add-review"],
  ["We make wedding cakes now. Add it to the list of what the bakery makes: 'Wedding cakes', and under it 'Made to order with two weeks' notice.'", "services"],
  ["Add catering to our services.", "services"],
  ["We hired a new baker, Sam Lee. Add Sam to the team on the website.", "team-member"],
  ["Sam joined our staff, add him.", "team-member"],
  ["The two-for-one rye loaf offer should stop this Sunday, December 27. Make it go away after that.", "special-offer"],
  ["End the weekend deal on Sunday.", "special-offer"],
  ["People keep asking if we make gluten-free bread. Add that question to the website, with the answer: Yes, every Saturday.", "question-answer"],
  ["Add an FAQ about parking.", "question-answer"],
  ["Write a short piece of news for the website: we now bake gluten-free bread on Fridays. Call it 'Gluten-free Fridays'.", "write-post"],
  ["Post an article about our new oven.", "write-post"],
  ["We're holding a sourdough class on Saturday, January 9, at 10 in the morning, at the shop. Put it on the website with the other things coming up.", "add-event"],
  ["Add a tasting event next Friday.", "add-event"],
  ["Add croissants to the price list. They cost $3.75.", "price-list-item"],
  ["Take the rye loaf off our menu.", "price-list-item"],
  ["The dark button at the top says 'Order a cake'. Make it say 'Order now'.", "button-words"],
  ["When people press the 'Order a cake' button it should take them to our order form at example.com/order, not where it goes now.", "button-words"],
  ["We have a new Instagram page: instagram.com/examplebakery2. Put that on the website instead of the old one.", "social-links"],
  ["Add our Facebook link.", "social-links"],
  ["Add our new video to the website with the other videos. Its address is https://www.youtube.com/watch?v=aqz-KE-bpKQ and it's called 'Braiding a challah'.", "add-video"],
  ["Put our new YouTube clip on the site.", "add-video"],
  ["Take the 'Watch the bakers at work' videos part off the website for the winter. We'll want it back in spring.", "hide-and-show"],
  ["Hide the events part until spring.", "hide-and-show"],
  ["We deliver to Northfield now too. Add Northfield to the places we serve.", "areas-served"],
  ["We now offer delivery to Springfield.", "areas-served"],
  ["In the menu at the top of the website, the link that says 'Home' should say 'Welcome'.", "menu-links"],
  ["Rename About to Our story in the menu.", "menu-links"],
  ["I want a new page on the website about our catering.", "new-page"],
  ["Add a page about gift baskets.", "new-page"],
  ["Change the story about the bakery, the part under 'A small bakery with a big oven'. It should begin: We opened in 2009 with one oven and a borrowed mixer.", "about-story"],
  ["Rewrite our story.", "about-story"],
  ["We're not hiring any more. Take the 'Come and bake with us' part off the website for now. We'll want it back in the spring.", "hiring"],
  ["We're hiring a baker.", "hiring"],
  ["I have a before photo and an after photo of our new counter on my phone. Add them to the before and after part of the website.", "before-and-after"],
  ["Add a before and after of the kitchen.", "before-and-after"],
  ["I want the website's main color to be a dark green.", "logo-colors"],
  ["Change our logo.", "logo-colors"],
  ["When people find us on Google, the line under our name should say: Fresh bread and cakes in Sample City, baked every morning.", "search-text"],
  ["Change what shows on Google for our site.", "search-text"],
  // Where to send questions is no question for the page; "customer service" is none of the services.
  ["We're closed Monday, questions call Sam", "closed-day"],
  ["Put up a banner: Questions? Call 555-0100", "announcement"],
  ["Our email address for customer service changed", "contact-details"],
  ["Change our phone number for the service desk", "contact-details"],
  ["Make the page friendlier.", null],
  ["Thanks, that looks great.", null],
];

for (const [said, id] of TYPED) {
  test(`"${said}" names ${id ?? "no job"}`, () => assert.equal(jobIn(said, all), id));
}

test("words that name no job stay unmatched", () => {
  for (const said of ["make the page friendlier", "make the whole page friendlier", "make everything feel like spring", "Example Bakery", "the menu", "a link", "we offer", "we also offer soup", "Can you offer more", ""]) assert.equal(jobIn(said, all), null, said);
});

test("words that rule a row out send the sentence on to the next", () => {
  for (const [said, id] of [["change the photo by the headline", "swap-photo"], ["change the words on the button", "button-words"], ["change the banner picture", "swap-photo"], ["We now offer a weekend discount", "special-offer"], ["a photo from my phone", "swap-photo"]] as const) assert.equal(jobIn(said, all), id, said);
});

test("no pattern uses a lookbehind", () => {
  for (const [words, , not] of JOB_WORDS) assert.doesNotMatch(words.source + (not?.source ?? ""), /\(\?<[=!]/);
});

test("a job this site cannot do is passed over for the next one the words name", () => {
  assert.equal(jobIn("a photo for our news", all), "swap-photo");
  assert.equal(jobIn("a photo for our news", all.filter((id) => id !== "swap-photo")), "write-post");
  assert.equal(jobIn("a photo", []), null);
});

test("every row names a job there is", () => {
  for (const [, id] of JOB_WORDS) assert.ok(all.includes(id), id);
});

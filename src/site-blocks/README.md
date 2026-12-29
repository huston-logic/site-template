# This site's own blocks

The template's blocks live in `src/blocks/library/`. A block that only this site needs lives here, so a template update
never touches it.

To add one:

1. Make a folder for it, for example `src/site-blocks/pricing-table/`.
2. In it, write `definition.ts`: call `defineBlock` with `source: "site"`, a `type` name that no library block uses, a
   title, a plain-words description, its fields with limits, its variants, where it may go on a page, its motion and an
   `example` that passes its own fields. Import only from `../../blocks/schema.ts`.
3. In it, write the component (a PascalCase `.tsx` file). It receives `content`, `variant`, `anchor`, `headingId`, `labelId` and
   `primary`. Use only the site's design tokens, put no padding on its `<section>` (the page adds the spacing) and give
   its heading the `headingId`. A `<section>` takes `aria-labelledby={labelId}`, never `headingId`: it is empty when an owner gives two
   sections the same heading, so the second is not a second region with the same name (`src/blocks/sequence.test.ts` checks this).
4. Add the definition to the list in `definitions.ts` and the component to the list in `components.tsx`.

It then appears in the block catalog and on the `/blocks` showcase (with a row of buttons, on `/blocks/rows` too). `npm run check:content` and `npm run check:design`
must pass for it like any library block.

## What an owner calls a design

An owner never reads a variant's `name`. With two or more, give each `looks`: the design as a person sees it, a few words that fit after "has" ("“Order ahead” has the photo on the right now"). Lower case, no period, at most 28 letters: one line of a small phone. The ask box, Your changes and **How this part looks** all use it; a design without one goes by its name in words. When it is true only of a wide screen, add `onPhone`, what a phone shows, to go after "On a phone": the answer then reads "On a computer, “Order ahead” has the photo on the right now. On a phone it stays above the words."

```ts
variants: [
  { name: "photo-end", looks: "the photo on the right", onPhone: "it stays above the words", description: "The photo sits on the right on wide screens…" },
],
```

## A design that holds fewer

A design (a variant) that has room for less than the section's list allows says so, and the editor changes to a design with room before it refuses an owner one more:

```ts
fields: { photos: { kind: "list", label: "Photos", min: 1, max: 4, of: ... } },
variants: [
  { name: "pair", description: "Two photos side by side.", holds: { photos: { max: 2 } } },
  { name: "four", description: "Three or four photos in a grid.", holds: { photos: { min: 3 } } },
],
```

The list's own `min` and `max` are the widest any design takes; `holds` only narrows them, and what it leaves out is the list's own.
Leave no number of items without a design that takes it. The `example` needs as many items as the design that needs the most
(`npm run check:content` says so); a design that holds fewer shows the first of them.

## Photos in your own sections

Two ways to show a photo, and which to use:

- **`Photo`** (`src/components/hl/Photo.tsx`) for a photo cropped into a slot of a fixed shape (3:2, 4:5, ...). It takes any
  photo, the site's own or an owner's upload, and needs no size.
- **`photoFile(src)`** (`src/lib/photo-files.ts`) for a photo drawn at its own size (not cropped). It returns the photo's
  `width` and `height`, read at build time from its file under `public/` (JPEG, PNG or WebP; an owner's upload is always
  WebP), so it works for any photo a page or an item names: `const { width, height } = photoFile(image.src)`. Call it
  in a Server Component only (it reads files). A file that is missing or is not a readable picture stops the build and
  names the file. `imageSize(bytes)` in `src/lib/image-size.ts` is the import-free reader behind it.

For smaller copies (a phone-sized file, say), list them in `src/site-blocks/photos.ts` (site-owned, ships empty): key the
photo's address, give each copy its `src`, `width` and `height`, and `photoFile` returns them as `small` and `phone`. A
photo with no entry has none, so use the photo itself; only an uploaded photo may have a phone copy without an entry (below).

**A photo that can open a page on a phone.** When your section can be the first thing on a page and draws its photo large, ask for
a phone copy. Without one, a phone downloads the whole upload (up to 450 KB) before it shows, and the `lighthouse` check can stop the
owner's publish. Two steps:

1. In `definition.ts`, set `phoneCopy: true` on that image field. An upload published into it then brings a copy at most 800 pixels wide
   (`/images/uploads/<id>-small.webp`), and `photoFile` returns it as `small`. Only an image field takes the flag, and only where it is
   needed: each such photo counts as two of the 12 files one publish carries.
2. Serve it to phones:

```tsx
const { width, height, small } = photoFile(content.photo.src);

<picture>
  {small && <source media="(max-width: 767px)" srcSet={small.src} width={small.width} height={small.height} />}
  <Image src={content.photo.src} alt={content.photo.alt} width={width} height={height} loading="eager" fetchPriority="high" />
</picture>;
```

`small` may be missing (a photo that is small already, or one published before there were copies), so always keep the `{small && ...}`. Put the edit
mark on the element around the `<picture>`: when the owner swaps the photo, the editor sets every `<source>` in it aside. A client
component cannot call `photoFile`; its server parent passes `small` down. If you ever replace an uploaded `<id>.webp` by hand, replace
or delete its `<id>-small.webp` too: a copy of another shape is left out, but one of the same shape would still show the old picture.

Every photo drawn with `photoFile` still needs real alt text. It comes from the page file or item (the block's image field
holds it), never from text written inline in JSX; use `alt=""` only when the photo is purely decorative.

A block's image field takes an upload like any image field: `/images/uploads/<id>.webp` passes the content check.

## Edit mode: marking your fields

Edit mode lets the signed-in owner tap text or a photo on the live page and change it. The editor finds what is editable
only from attributes the build adds, so a block marks each field it shows with `field(pointer)` from
`@/edit-mode/markers`, spread on the element that holds exactly that field's text and nothing else:

```tsx
import { field } from "@/edit-mode/markers";

<h2 id={headingId} {...field("/heading")}>
  <Text>{content.heading}</Text>
</h2>;
```

- A pointer is relative to the block's `content` and written as RFC 6901: `"/heading"`, `"/action/label"`, `"/image"`.
  A list item's pointer includes its index: `` field(`/items/${index}/title`) ``.
- `Button` and `TextLink` take `mark` for a button's label (`mark={field("/action/label")}`), `Photo` takes `mark` for an
  image field, and `HeroContent` takes `marks={{ eyebrow, title, intro }}`. To mark text that shares its element with
  other things, wrap it in `Marked` (`@/edit-mode/Marked`), which adds a `span` only when a mark is present.
- The owner reads a plain word for each field, never its `label`. Add `word` to a field, or `itemWord` to a list, only where the rule
  picks a wrong one; it must be one of `OWNER_WORDS` (docs/EDITING.md, "Owner words").
- Marks add nothing to a production build with Edit mode off: `field()` returns an empty object, so the HTML is
  unchanged. They are attributes only and never change how the page looks.
- Mark every text field, every button label and every image field the block shows, including those inside lists and
  objects. A field the owner can edit but no element carries is a gap: the `/blocks` showcase is checked against the
  field list by the accessibility test. List blocks that show collection items (posts, team, testimonials) mark only their
  own content fields, never the items.
  A text field that is not words on the page (a link address, an aria-label, an id, an image path) sets
  `editInPlace: false` in its definition and carries no mark; Edit mode never offers it, and chat edits still change it.
- **A mark goes on the element that holds exactly that field's words or picture and nothing else.** Never put a mark on a
  card, on a link that wraps a card, or on any element that also holds other text or another mark. The editor picks the
  innermost marked thing under a tap, so a mark on a wrapper makes the words inside it unreachable (or makes a heading
  in a card read as the button around it). A link around a card carries no mark: its address is the card's link field. An
  element with a mark inside another mark's element is the same fault. `npm run report:marks` (after `npm run build`)
  lists marks that wrap another mark or words that are not their own field, and every text field of a block definition that
  no element in the `/blocks` showcase marks; for a site's own blocks it names the block's source (`site`).
- Draw a block's button or link with `ActionLink` (`@/components/hl/ActionLink`), giving the look the block uses when the
  page says nothing (`fallback="button"` or `"link"`). The owner can switch it between the site's button looks in Edit mode
  (the action's optional `style`, one of `ACTION_STYLES` in `src/blocks/schema.ts`; a site adds a look there and in
  `actionLook`, `src/blocks/action-look.ts`). With no `style` the page renders exactly as before.

## Repeated items are a list the owner can change

Any items a block repeats (steps, cards, bullets, questions, logos, paragraphs) are one `list` field of `object`s in the block's
definition. Never numbered fields (`step1`, `step2`) and never a list of plain words (`of: { kind: "text" }`) for something shown
as items: use `of: { kind: "object", fields: { text: ... } }`. Then Edit mode lets the owner add an item, take one out, move one
up or down and hide one, with no AI, and the block needs nothing more than to map over `content.items` and mark each field with
`field(\`/items/${index}/title\`)`. The renderer leaves out an entry the owner hid (`hidden: true`) before the component gets its
content, so the component never sees it; the editor maps places on the page back to the file with the build's `data-hl-hid`.
A list taken from a collection (posts, team, testimonials) is not this: its items are documents. `npm run build` and then
`npm run report:lists` lists every block (and every repeat on `/blocks` and `/blocks/rows` whose marks carry no list index) that breaks
the rule. It is a report, not a gate; the template's own blocks come out clean.

A list may be drawn as `ul`, `ol`, a table or a `dl`: the editor puts its own controls where each may hold them. In a `dl`, put a
`div` around each item's `dt` and `dd`: without it the editor cannot hide or move one item by itself.

## A row of buttons

The owner can add buttons under the words of a section that says it takes them. In the definition write `buttons: "row"` (or
`buttons: { none: "why not" }`, 20 characters or more, when your section should not have any). `"row"` adds an optional list
field, `buttons`, of at most two, or one where the section already has an `action` field, so no section shows more than two.
In the component, wrap the section's last element with `buttonsUnder` from `@/components/hl/ButtonRow`:

```tsx
{buttonsUnder(<ul>...</ul>, content.buttons)}
```

It hands back that element untouched when there are no buttons, so put it on an element inside the text column, not after the
section. A section with its own button wraps that button with `buttonsBeside(<ActionLink ... />, content.buttons)` instead.
The row marks each button's words itself. `npm run report:buttons` lists your sections that say neither; it is a report, not
a gate.

## Say which jobs your section answers

Quick changes, **New** and the owner home offer a job only where the site has the thing. They know the library's sections by type and
find photos, prices (a field named `price`) and buttons by themselves; a section of yours says what else it is with `serves` in its
definition, a list of needs from `src/edit-mode/jobs.ts`:

- `faq`, `services`, `gallery`, `beforeAfter`, `video`, `team`: the section holds that kind of list, as a `list` of `object`s the
  owner can add to (above), and the job presses that list's Add. (A list of a collection's items, such as team members kept as files,
  uses the library's section: a change to an item is only known to show there.)
- `priceList`: a list whose price field is named `price`. `offer` and `hiring`: the part itself. These jobs point inside the section;
  when two of your sections serve the same one, the first on the site is used.
- `hours`: the section draws the business's opening hours, its days off and its hours note, all three, as `BusinessDetailsBlock`
  does: `docMark(BUSINESS_KEY)` around a `<dl>` marked `field("/hours")` and one marked `field("/specialHours")` (each row a `<div>`
  of `<dt>` and `<dd>`) and the note marked `field("/hoursNote")`. The editor then takes a day off as shown there, and no longer
  says it only at the top of the site.

## Images the owner can change

An image the owner should be able to change in Edit mode must be an `image` field in the block's definition, and the
component must render it through the field marker (`Photo` with `mark={field("/image")}`, as described above for text).
An image written into the component itself, such as a fixed file path, is part of the design: the owner cannot tap it to
change it, and Edit mode tells them so. To see which images in your sections are fixed, run `npm run build` and then
`npm run report:fixed-images`. It lists them by block type and changes nothing.

## Example words inside a section's picture

Some sections draw a made-up screen or card as part of their design, with example names and words in it. Words an owner
may want to change must be content fields in the block's definition, so they can be tapped in Edit mode and asked about.
Words that are only decoration (never read as content) stay in the design. The same report,
`npm run report:fixed-images`, also lists the words drawn inside a section's picture that no field marks (text in an
`<svg>`, or inside an element with `role="img"` or `aria-hidden="true"`, or a `<figure>`), by block type. It is a report,
not a gate: a step number or a hidden spam-trap label is decoration and can stay.

## Appearing in Edit mode's section picker

In Edit mode the owner can add a section to a page from a picker of this site's own section designs. A site section
appears in the picker only if it meets these rules:

- Its definition's `placement.position` is not `"first"`, and it has no `placement.onlyOn`. The top section of a page is
  never offered.
- It has no `notInPicker`. For a section that needs something set up first, set `notInPicker` to a plain reason in
  owner words, such as `"It needs a form made first."`. The picker then leaves it out.
- Its `example` passes its own fields and reads well as starting words. The owner sees the example and taps to change it,
  so the example holds no `[[placeholders]]`.
- Every field the owner can change is marked with `field()` (see above), so the owner can tap it.
- A list section (one with a `collection`) appears only while that collection has a live item, unless its definition sets `showsWhenEmpty: true` (it then shows its own empty text, like the Events list, and the renderer keeps it on the page with no items).
- Its component renders the same from the example on any page. The picture in the picker and the draft are drawn from
  the build's own rendering of the example.
- A section that sets its own spacing next to the hero (`placement.joinsHero`) is drawn in the draft with that same
  spacing.

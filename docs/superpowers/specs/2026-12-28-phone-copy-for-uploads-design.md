# A phone-sized copy for an owner's photo

28 December 2026. Found by the busy owner (PROCESS rule 21) on a client site's first run on GitHub.

## The fault

An uploaded photo is one WebP file, at most 1600 on its longest side and up to 450 KB. Nothing smaller is made for a phone. On a site whose
first section draws the photo as the largest thing on the screen, a phone downloads all of it. Measured on Structural Integrity
Engineering's busy copy: the largest picture appeared after 3.8 to 7.2 s, against about 2.3 s with a 93 KB file, and Lighthouse
performance was 0.75 to 0.87 on three pages (the required check asks 0.9). So an owner who swaps a hero photo would have their
publish stopped by a required check. The site's own hero photos do not have this fault: each has a hand-made 800 px copy
(`src/site-blocks/photos.ts`).

The template's own sections do not fail today: no library section draws a photo as the first screen's largest picture, and its
Lighthouse run on the busy copy passes. The fault is in what the template gives a site's sections to work with.

## What changes, in one paragraph

A section says which of its pictures can be the largest thing on a phone's first screen (`phoneCopy: true` on the image field). When
an owner's upload is published into such a field, the editor also writes `public/images/uploads/<id>-small.webp`, 800 wide, beside
the photo. `photoFile()` returns that copy as `small`, and the section serves it to screens under 768 px. Where the copy is missing,
everything works as before with the one big file.

## Approaches

1. **A copy for every uploaded photo.** Simplest rule. But every binary file is one GitHub call at publish and the editor's budget is
   25 calls a request, so a publish would carry 6 new photos, not 12 (4 catalog photos, not 6). Most of those copies would never be
   the first screen's largest picture.
2. **A copy only where a section asks for one (chosen).** One more file only for a hero photo. Needs one flag on the field and a
   count that knows it.
3. **Write all files in one GitHub call** (GraphQL `createCommitOnBranch`). Would lift the 12-file cap for good, and make option 1
   free. It rewires the publish path against an API this repo has never called and cannot test here. Queued as its own piece of work.
4. **Make copies during the build.** Needs an image library: a new dependency, and Cloudflare's build would do the work on every
   deploy. No.

## The rules

**R1. The flag.** `phoneCopy?: true` on an image field of a block definition (library or `src/site-blocks/`). It means: this picture can
be the largest thing on a phone's first screen. The registry check refuses it on a field that is not an image. No library block sets
it in this change.

**R2. The copy is made at upload**, in `convertPhoto`, after the card: from the original, at most 800 wide and never larger than the web
file, WebP at quality 78, then 68, then 58, then one last try at most 640 wide at quality 58; the first at or under 150 KB, cleaned like
the web file. It is stored as `inbox/<id>/small`. It is never a reason to refuse an upload: on any failure, or if every try is over the
cap, the upload is saved without one, and so it is when only the copy has no room in the inbox. No copy is made when the web file is at
most 800 wide and at most 150 KB: a tall photo can be narrow and still weigh 450 KB, so width alone does not say it is small. The expiry sweep, the failed-save cleanup, `remove()` and the inbox-full sum know the
fourth object.

**R3. Publishing.** After the operations are applied, the editor walks the pages they changed: an upload that now sits in a `phoneCopy`
field is marked `small`, the way a catalog photo is marked `card`. For a marked upload whose inbox has the copy, preview and publish
commit `<id>-small.webp` too. A marked upload with no copy (uploaded before this change) is published without one, with no refusal.
The same walk finds an uploaded photo that was on the site already (a chat change can name its address) and has no copy beside it: a
publish adds the copy while the inbox still holds it. That copy takes only a place the change's own files leave free, so it never
refuses a change and never takes a publish past 12 files. A copy that cannot be read at that moment is left out.
`UPLOAD_PHOTO` in `site-reader.ts` admits `-small` beside `-card`.

**R4. The count.** `newFiles()` counts the copy, so the 12-file cap and the 25-call budget hold: a photo placed in a `phoneCopy` field is
two files. The count may be high (a marked upload with no copy still counts two) and never low. The call-budget test gains a publish
full of such photos.

Where a photo counts as two, every line that says the number says why. Taking something away is never refused for room: what it gives
back can leave a draft past 12, and the review then says what to take back.

**R5. The site.** `photoFile(src)`: when the site's own list gives no `small` for `src`, and `src` is an uploaded photo
(`/images/uploads/<8 chars>.webp`), and `<id>-small.webp` is in `public/`, it returns `small` with that file's real size. The site's
own list wins. A missing copy is never an error, and a copy that is wider than the photo or of another shape is not served.

**R6. The owner sees the new photo at once.** In Edit mode and the try-it demo, swapping a photo sets aside every `<source>` in the same
`<picture>` (and puts them back on undo), so a phone never keeps showing the old small file. hustonlogic.com already carries this; it
moves up into the template.

**R7. The checks.** The change-scope image rule treats `<id>-small.webp` as used when its photo is used with alt text, as it does for
`-card`. The busy owner's copies get a real 800-wide picture for a `-small` file. The 500 KB cap and the hidden-data rule apply to the
copy like any image.

## Not in this change

- The library's own `Photo`, a post's lead photo, the catalog piece's main photo and the logo keep one file. They pass today; each can
  take the flag later.
- A published photo gets a copy only while the inbox still has one: with the next change to its page, or when it is picked again from
  Files. A photo uploaded before this change has none in the inbox, so the owner sends it again.
- One GitHub call for all files (approach 3).

## What a site does (the port)

Set `phoneCopy: true` on the image fields of its first-screen sections, and serve `photoFile(photo.src).small` in a
`<source media="(max-width: 767px)">`. Structural Integrity Engineering's heroes already do the second part.

## Proof

- Unit and editor tests on the fakes: the third rendition and its ladder, the fourth inbox object in every list, an upload that
  succeeds when the copy fails, a publish that writes `-small` only for a flagged field (a fixture block), the count, the budget,
  `photoFile` with and without the file, the change-scope rule, the busy owner's picture.
- The real proof is a site's own `lighthouse` job on its busy copy: Structural Integrity Engineering's pull request 46.

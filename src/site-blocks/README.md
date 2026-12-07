# This site's own blocks

The template's blocks live in `src/blocks/library/`. A block that only this site needs lives here, so a template update
never touches it.

To add one:

1. Make a folder for it, for example `src/site-blocks/pricing-table/`.
2. In it, write `definition.ts`: call `defineBlock` with `source: "site"`, a `type` name that no library block uses, a
   title, a plain-words description, its fields with limits, its variants, where it may go on a page, its motion and an
   `example` that passes its own fields. Import only from `../../blocks/schema.ts`.
3. In it, write the component (a PascalCase `.tsx` file). It receives `content`, `variant`, `anchor`, `headingId` and
   `primary`. Use only the site's design tokens, put no padding on its `<section>` (the page adds the spacing) and give
   its heading the `headingId`.
4. Add the definition to the list in `definitions.ts` and the component to the list in `components.tsx`.

It then appears in the block catalog and on the `/blocks` showcase. `npm run check:content` and `npm run check:design`
must pass for it like any library block.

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
photo with no entry has none, so use the photo itself.

Every photo drawn with `photoFile` still needs real alt text. It comes from the page file or item (the block's image field
holds it), never from text written inline in JSX; use `alt=""` only when the photo is purely decorative.

A block's image field takes an upload like any image field: `/images/uploads/<id>.webp` passes the content check.

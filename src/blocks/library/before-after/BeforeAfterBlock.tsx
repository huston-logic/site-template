import { buttonsUnder } from "@/components/hl/ButtonRow";
import { Container } from "@/components/hl/Container";
import { Photo } from "@/components/hl/Photo";
import { Text } from "@/components/ui/Text";
import { field } from "@/edit-mode/markers";
import type { BlockProps } from "@/blocks/types";
import type { ContentOf } from "@/blocks/schema";
import type { beforeAfterDefinition } from "./definition";

const LAYOUT = {
  "side-by-side": { grid: "grid-cols-2", sizes: "(min-width: 1320px) 612px, 50vw", captionSpan: "col-span-2" },
  stacked: { grid: "grid-cols-1 md:grid-cols-2", sizes: "(min-width: 1320px) 612px, (min-width: 768px) 50vw, 100vw", captionSpan: "md:col-span-2" },
} as const;

/**
 * Pairs of photos, each cropped to one shape so the two can be compared. The words sit above the photos, never on them.
 * Each photo is a figure named by its word, inside the pair's figure, named by its line. The pair's figure is the grid itself:
 * Edit mode takes the closest element around a pair's fields as the pair, and the words over the photos are the section's, not
 * the pair's, so a wrapper around that figure would never be found.
 */
export function BeforeAfterBlock({ content, variant, anchor, headingId, labelId }: BlockProps<ContentOf<typeof beforeAfterDefinition.fields>>) {
  const layout = LAYOUT[variant === "stacked" ? "stacked" : "side-by-side"];
  return (
    <section id={anchor} aria-labelledby={labelId} className="scroll-mt-24">
      <Container>
        <h2 id={headingId} className="font-ui text-h2 font-bold" {...field("/heading")}>
          <Text>{content.heading}</Text>
        </h2>
        {content.intro ? (
          <p className="mt-4 max-w-intro text-blurb" {...field("/intro")}>
            <Text>{content.intro}</Text>
          </p>
        ) : null}
        {buttonsUnder(
          <div className="mt-10 grid gap-y-12 md:gap-y-16">
            {content.pairs.map((pair, index) => (
              <figure key={index} className={`grid items-end gap-x-3 gap-y-4 md:gap-x-4 ${layout.grid}`}>
                <figure>
                  <figcaption className="mb-2 font-ui text-list font-semibold wrap-anywhere" {...field("/beforeWord")}>
                    <Text>{content.beforeWord}</Text>
                  </figcaption>
                  <Photo image={pair.before} shape="4:3" sizes={layout.sizes} mark={field(`/pairs/${index}/before`)} />
                </figure>
                <figure>
                  <figcaption className="mb-2 font-ui text-list font-semibold wrap-anywhere" {...field("/afterWord")}>
                    <Text>{content.afterWord}</Text>
                  </figcaption>
                  <Photo image={pair.after} shape="4:3" sizes={layout.sizes} mark={field(`/pairs/${index}/after`)} />
                </figure>
                {pair.caption ? (
                  <figcaption className={`max-w-intro text-label text-ink-2 ${layout.captionSpan}`} {...field(`/pairs/${index}/caption`)}>
                    <Text>{pair.caption}</Text>
                  </figcaption>
                ) : null}
              </figure>
            ))}
          </div>,
          content.buttons,
        )}
      </Container>
    </section>
  );
}

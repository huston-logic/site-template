import { buttonsUnder } from "@/components/hl/ButtonRow";
import { CellDividers } from "@/components/hl/CellDividers";
import { Container } from "@/components/hl/Container";
import { Photo } from "@/components/hl/Photo";
import { Text } from "@/components/ui/Text";
import { arrive } from "@/motion/attrs";
import { field } from "@/edit-mode/markers";
import type { BlockProps } from "@/blocks/types";
import type { ContentOf } from "@/blocks/schema";
import type { highlightsDefinition } from "./definition";

/** A titled list of items (docs/STYLE-GUIDE.md §7.21): a grid, fading dividers, no cards. */
export function HighlightsBlock({ content, variant, anchor, headingId, labelId }: BlockProps<ContentOf<typeof highlightsDefinition.fields>>) {
  // Three columns only when there are three or more items, so two never sit beside an empty column.
  const three = variant === "three-column" && content.items.length >= 3;
  return (
    <section id={anchor} aria-labelledby={labelId} className="scroll-mt-24">
      <Container>
        <h2 id={headingId} className="font-ui text-h2 font-bold" {...field("/heading")} {...arrive("rise")}>
          <Text>{content.heading}</Text>
        </h2>
        {buttonsUnder(
          <ul className={`mt-12 grid gap-x-12 gap-y-14 md:grid-cols-2 ${three ? "lg:grid-cols-3" : ""}`}>
            {content.items.map((item, index) => (
              <li key={index} className="relative" {...arrive("rise", (index % 3) + 1)}>
                {item.image ? (
                  <Photo
                    image={item.image}
                    shape="3:2"
                    sizes={three ? "(min-width: 1320px) 380px, (min-width: 1024px) 30vw, (min-width: 768px) 45vw, 100vw" : "(min-width: 1320px) 600px, (min-width: 768px) 45vw, 100vw"}
                    className="mb-5"
                    mark={field(`/items/${index}/image`)}
                  />
                ) : null}
                <p className="font-ui text-item font-semibold" {...field(`/items/${index}/title`)}>
                  <Text>{item.title}</Text>
                </p>
                <p className="mt-2 text-list" {...field(`/items/${index}/body`)}>
                  <Text>{item.body}</Text>
                </p>
                <CellDividers index={index} total={content.items.length} md={2} lg={three ? 3 : undefined} />
              </li>
            ))}
          </ul>,
          content.buttons,
        )}
      </Container>
    </section>
  );
}

import { Container } from "@/components/hl/Container";
import { Text } from "@/components/ui/Text";
import { field } from "@/edit-mode/markers";
import type { BlockProps } from "@/blocks/types";
import type { ContentOf } from "@/blocks/schema";
import type { priceListDefinition } from "./definition";

/**
 * Things with a price each. A price never breaks or shrinks: the name wraps beside it, and a price too long to share the
 * line with its name drops under it, still at the right edge, so the prices keep one straight column.
 */
export function PriceListBlock({ content, variant, anchor, headingId }: BlockProps<ContentOf<typeof priceListDefinition.fields>>) {
  const columns = variant === "two-column";
  return (
    <section id={anchor} aria-labelledby={headingId} className="scroll-mt-24">
      <Container className={columns ? "" : "grid gap-10 split:grid-cols-[5fr_7fr] split:gap-14"}>
        <div>
          <h2 id={headingId} className="font-ui text-h2 font-bold" {...field("/heading")}>
            <Text>{content.heading}</Text>
          </h2>
          {content.intro ? (
            <p className="mt-4 max-w-intro text-blurb" {...field("/intro")}>
              <Text>{content.intro}</Text>
            </p>
          ) : null}
        </div>
        <div className={columns ? "mt-10" : ""}>
          <ul role="list" className={columns && content.items.length > 1 ? "gap-x-12 md:columns-2 lg:gap-x-16" : ""}>
            {content.items.map((item, index) => (
              <li key={index} className="flex break-inside-avoid flex-wrap items-baseline justify-end gap-x-6 gap-y-1 border-t border-hairline py-5">
                <div className="min-w-0 flex-1 basis-40">
                  <p className="font-ui text-item font-semibold wrap-anywhere" {...field(`/items/${index}/name`)}>
                    <Text>{item.name}</Text>
                  </p>
                  {item.detail ? (
                    <p className="mt-1 text-list text-ink-2" {...field(`/items/${index}/detail`)}>
                      <Text>{item.detail}</Text>
                    </p>
                  ) : null}
                </div>
                <p className="shrink-0 text-right font-ui text-item font-medium tabular-nums">
                  <span className="whitespace-nowrap" {...field(`/items/${index}/price`)}>
                    <Text>{item.price}</Text>
                  </span>
                </p>
              </li>
            ))}
          </ul>
          {content.note ? (
            <p className="mt-6 max-w-intro text-label text-ink-2" {...field("/note")}>
              <Text>{content.note}</Text>
            </p>
          ) : null}
        </div>
      </Container>
    </section>
  );
}

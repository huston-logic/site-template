import { buttonsUnder } from "@/components/hl/ButtonRow";
import { Container } from "@/components/hl/Container";
import { HlLink } from "@/components/hl/HlLink";
import { Text } from "@/components/ui/Text";
import { formatEventWhen, nowIn, upcomingEvents } from "@/blocks/event-time";
import { itemText } from "@/blocks/list-format";
import { itemKey } from "@/edit-mode/doc-keys";
import { docMark, field } from "@/edit-mode/markers";
import type { BlockProps } from "@/blocks/types";
import type { ContentOf } from "@/blocks/schema";
import { siteConfig } from "../../../../site.config";
import type { eventListDefinition } from "./definition";

/**
 * The upcoming events of the Events collection, soonest first. Judged at build time in the site's time zone: an event
 * that has passed leaves at the next publish. With none coming up the block shows its own empty text.
 */
export function EventListBlock({ content, variant, anchor, headingId, labelId, items }: BlockProps<ContentOf<typeof eventListDefinition.fields>>) {
  const events = upcomingEvents(items, nowIn(siteConfig.business.timeZone, new Date()));
  const cards = variant === "cards";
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
          events.length === 0 ? (
            <p className="mt-10 max-w-intro text-body" {...field("/emptyText")}>
              <Text>{content.emptyText}</Text>
            </p>
          ) : (
            <ul role="list" className={cards ? "mt-12 grid gap-x-8 gap-y-10 md:grid-cols-2 lg:grid-cols-3" : "mt-10 border-b border-hairline"}>
              {events.map((item) => {
                const name = itemText(item.data, "name");
                const start = itemText(item.data, "start");
                if (name === undefined || start === undefined) return null;
                const place = itemText(item.data, "place");
                const description = itemText(item.data, "description");
                const link = itemText(item.data, "link");
                const when = formatEventWhen(start, itemText(item.data, "end"));
                return (
                  <li key={item.slug} className={cards ? "rounded-card border border-hairline p-6" : "border-t border-hairline py-8"} {...docMark(itemKey("events", item.slug))}>
                    <p className="text-label text-ink-2" {...field("/start")}>
                      <time dateTime={start}>{when}</time>
                    </p>
                    <h3 className="mt-1 font-ui text-item font-semibold" {...field("/name")}>
                      <Text>{name}</Text>
                    </h3>
                    {place ? (
                      <p className="mt-1 text-list text-ink-2" {...field("/place")}>
                        <Text>{place}</Text>
                      </p>
                    ) : null}
                    {description ? (
                      <p className="mt-3 max-w-measure text-list" {...field("/description")}>
                        <Text>{description}</Text>
                      </p>
                    ) : null}
                    {link ? (
                      <p className="mt-3">
                        <HlLink href={link} className="inline-flex min-h-11 items-center font-ui font-medium text-green underline underline-offset-4">
                          <span>Details for <Text>{name}</Text></span>
                        </HlLink>
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ),
          content.buttons,
        )}
      </Container>
    </section>
  );
}

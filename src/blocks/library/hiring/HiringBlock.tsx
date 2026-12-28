import { ActionLink } from "@/components/hl/ActionLink";
import { buttonsBeside } from "@/components/hl/ButtonRow";
import { Container } from "@/components/hl/Container";
import { Text } from "@/components/ui/Text";
import { field } from "@/edit-mode/markers";
import type { BlockProps } from "@/blocks/types";
import type { ContentOf } from "@/blocks/schema";
import type { hiringDefinition } from "./definition";

/** Open jobs and one way to ask about them. Each job is a name and a line; nothing in a row is a link, so the one button is the next step. */
export function HiringBlock({ content, variant, anchor, headingId, labelId }: BlockProps<ContentOf<typeof hiringDefinition.fields>>) {
  const cards = variant === "cards";
  // A single card keeps a readable width instead of leaving half a row empty beside it.
  const grid = content.jobs.length > 1 ? "grid gap-4 md:grid-cols-2 md:gap-6" : "max-w-faq";
  return (
    <section id={anchor} aria-labelledby={labelId} className="scroll-mt-24">
      <Container className={cards ? "" : "split:grid split:grid-cols-[5fr_7fr] split:grid-rows-[auto_1fr] split:gap-x-14"}>
        <div>
          <h2 id={headingId} className="max-w-heading font-ui text-h2 font-bold" {...field("/heading")}>
            <Text>{content.heading}</Text>
          </h2>
          {content.intro ? (
            <p className="mt-4 max-w-intro text-blurb" {...field("/intro")}>
              <Text>{content.intro}</Text>
            </p>
          ) : null}
        </div>
        <ul role="list" className={cards ? `mt-10 ${grid}` : "mt-10 border-b border-hairline split:col-start-2 split:row-span-2 split:row-start-1 split:mt-0"}>
          {content.jobs.map((job, index) => (
            <li key={index} className={cards ? "rounded-card border border-hairline p-6 md:p-8" : "border-t border-hairline py-6"}>
              <h3 className="font-ui text-item font-semibold wrap-anywhere" {...field(`/jobs/${index}/title`)}>
                <Text>{job.title}</Text>
              </h3>
              {job.detail ? (
                <p className="mt-1 max-w-measure text-list text-ink-2" {...field(`/jobs/${index}/detail`)}>
                  <Text>{job.detail}</Text>
                </p>
              ) : null}
            </li>
          ))}
        </ul>
        {content.action || content.buttons?.length ? (
          <div className={cards ? "mt-10" : "mt-8 split:col-start-1 split:row-start-2"}>
            {buttonsBeside(content.action ? <ActionLink action={content.action} fallback="button" mark={field("/action/label")} /> : null, content.buttons)}
          </div>
        ) : null}
      </Container>
    </section>
  );
}

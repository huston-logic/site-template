import { ActionLink } from "@/components/hl/ActionLink";
import { buttonsBeside } from "@/components/hl/ButtonRow";
import { Container } from "@/components/hl/Container";
import { Eyebrow } from "@/components/hl/Eyebrow";
import { Text } from "@/components/ui/Text";
import { endLine } from "@/blocks/ends";
import { chrome } from "@/content/chrome";
import { field } from "@/edit-mode/markers";
import { todayIn } from "@/settings/notice";
import type { BlockProps } from "@/blocks/types";
import type { ContentOf } from "@/blocks/schema";
import { siteConfig } from "../../../../site.config";
import type { offerDefinition } from "./definition";

/** An offer, with its last day in plain sight when it has one. The renderer leaves the section out after that day (blocks/ends.ts). */
export function OfferBlock({ content, variant, anchor, headingId, labelId }: BlockProps<ContentOf<typeof offerDefinition.fields>>) {
  const panel = variant !== "plain";
  return (
    <section id={anchor} aria-labelledby={labelId} className="scroll-mt-24">
      <Container>
        <div className={panel ? "flex flex-col items-start gap-8 rounded-panel bg-tint p-6 md:p-10 split:flex-row split:items-center split:justify-between split:gap-14 split:p-14" : ""}>
          <div className="min-w-0">
            {content.eyebrow ? (
              <Eyebrow className="mb-3" mark={field("/eyebrow")}>
                <Text>{content.eyebrow}</Text>
              </Eyebrow>
            ) : null}
            <h2 id={headingId} className="max-w-heading font-ui text-h2 font-bold" {...field("/heading")}>
              <Text>{content.heading}</Text>
            </h2>
            {content.body ? (
              <p className="mt-4 max-w-intro text-blurb" {...field("/body")}>
                <Text>{content.body}</Text>
              </p>
            ) : null}
            {content.endsOn ? (
              <p className="mt-4 font-ui text-list font-semibold" {...field("/endsOn")}>
                <time dateTime={content.endsOn}>{endLine(chrome.endsWord, content.endsOn, todayIn(siteConfig.business.timeZone, new Date()))}</time>
              </p>
            ) : null}
          </div>
          {content.action || content.buttons?.length ? (
            <div className={panel ? "shrink-0" : "mt-8"}>
              {buttonsBeside(content.action ? <ActionLink action={content.action} fallback="button" mark={field("/action/label")} /> : null, content.buttons,
                // Beside the words of a panel two buttons stack until the page is wide, so the words keep their room.
                panel ? "split:flex-col split:items-start xl:flex-row xl:items-center" : "")}
            </div>
          ) : null}
        </div>
      </Container>
    </section>
  );
}

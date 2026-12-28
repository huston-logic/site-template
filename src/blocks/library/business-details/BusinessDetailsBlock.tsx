import { buttonsUnder } from "@/components/hl/ButtonRow";
import { Container } from "@/components/hl/Container";
import { HlLink } from "@/components/hl/HlLink";
import { Text } from "@/components/ui/Text";
import { chrome } from "@/content/chrome";
import { BUSINESS_KEY } from "@/edit-mode/doc-keys";
import { docMark, field } from "@/edit-mode/markers";
import { Marked } from "@/edit-mode/Marked";
import type { BlockProps } from "@/blocks/types";
import type { ContentOf } from "@/blocks/schema";
import { businessDetailsView, contactLines } from "@/lib/chrome-view";
import { getBusiness } from "@/lib/settings";
import { todayIn } from "@/settings/notice";
import { siteConfig as base } from "../../../../site.config";
import type { businessDetailsDefinition } from "./definition";

const labelClass = "font-ui text-small font-semibold uppercase tracking-wide text-ink-2";

/** The business's address, contact lines and opening hours, read from business.json. Empty parts are left out. */
export function BusinessDetailsBlock({ content, variant, anchor, headingId, labelId, business, marked }: BlockProps<ContentOf<typeof businessDetailsDefinition.fields>>) {
  const shown = business ?? getBusiness();
  const view = businessDetailsView(shown, todayIn(base.business.timeZone, new Date()));
  // The showcase passes example details, which are not the site's file, so only the site's own details (or a page's that says so, the sample page) carry Edit mode marks.
  const real = business === undefined || marked === true;
  const mark = (pointer: string) => (real ? field(pointer) : {});
  const { phone, email } = contactLines(shown);
  const contact = [
    { line: phone, pointer: "/phone" },
    { line: email, pointer: "/email" },
  ].filter((entry): entry is { line: NonNullable<typeof phone>; pointer: string } => entry.line !== null);
  // Each address line keeps its place in the file, so a tap changes the right one even when a blank line is left out.
  const address = shown.address.flatMap((line, index) => (line.trim() === "" ? [] : [{ text: line.trim(), index }]));
  const columns = variant === "columns";
  const hasHours = view.hours.length > 0 || view.hoursNote !== null;
  return (
    <section id={anchor} aria-labelledby={labelId} className="scroll-mt-24">
      <Container>
        <h2 id={headingId} className="font-ui text-h2 font-bold" {...field("/heading")}>
          <Text>{content.heading}</Text>
        </h2>
        {buttonsUnder(
          <div className={`mt-10 grid gap-10 ${columns ? "md:grid-cols-3" : "max-w-measure"}`} {...(real ? docMark(BUSINESS_KEY) : {})}>
            {address.length > 0 ? (
              <div>
                <h3 className={labelClass}>{chrome.addressHeading}</h3>
                <address className="mt-3 text-body not-italic">
                  {address.map((line) => (
                    <p key={line.index} {...mark(`/address/${line.index}`)}>
                      <Text>{line.text}</Text>
                    </p>
                  ))}
                </address>
              </div>
            ) : null}
            {contact.length > 0 ? (
              <div>
                <h3 className={labelClass}>{chrome.contactHeading}</h3>
                <ul className="mt-3 text-body">
                  {contact.map(({ line, pointer }) => (
                    <li key={pointer}>
                      {line.href ? (
                        <HlLink href={line.href} className="inline-flex min-h-11 items-center underline underline-offset-4">
                          <Marked mark={mark(pointer)}>
                            <Text>{line.text}</Text>
                          </Marked>
                        </HlLink>
                      ) : (
                        <Marked mark={mark(pointer)}>
                          <Text>{line.text}</Text>
                        </Marked>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {hasHours ? (
              <div>
                <h3 className={labelClass}>{chrome.hoursHeading}</h3>
                {view.hours.length > 0 ? (
                  <dl className="mt-3 text-body" {...mark("/hours")}>
                    {view.hours.map((row) => (
                      <div key={row.days} className="flex flex-wrap gap-x-3">
                        <dt className="font-semibold">{row.days}</dt>
                        <dd>{row.time}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
                {view.specialHours.length > 0 ? (
                  <dl className="mt-4 border-t border-hairline pt-4 text-body" {...mark("/specialHours")}>
                    {view.specialHours.map((row) => (
                      <div key={row.days} className="flex flex-wrap gap-x-3">
                        <dt className="font-semibold">{row.days}</dt>
                        <dd>{row.time}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
                {view.hoursNote ? (
                  <p className="mt-3 text-small text-ink-2" {...mark("/hoursNote")}>
                    <Text>{view.hoursNote}</Text>
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>,
          content.buttons,
        )}
      </Container>
    </section>
  );
}

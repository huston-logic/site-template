import type { ReactNode } from "react";
import { buttonsUnder } from "@/components/hl/ButtonRow";
import { Container } from "@/components/hl/Container";
import { TextLink } from "@/components/hl/TextLink";
import { RichText } from "@/components/ui/RichText";
import { Text } from "@/components/ui/Text";
import { siteConfig } from "@/content/site";
import { arrive } from "@/motion/attrs";
import { field } from "@/edit-mode/markers";
import { isStructured } from "@/lib/marks";
import type { BlockProps } from "@/blocks/types";
import type { ContentOf } from "@/blocks/schema";
import type { stepsDefinition } from "./definition";

/** A step's words beside its number: a box only when the text holds a list or an empty line, which a span cannot. */
function StepWords({ structured, children }: { structured: boolean; children: ReactNode }) {
  return structured ? <div>{children}</div> : <span>{children}</span>;
}

export function StepsBlock({ content, anchor, headingId, labelId }: BlockProps<ContentOf<typeof stepsDefinition.fields>>) {
  return (
    <section id={anchor} aria-labelledby={labelId} className="scroll-mt-24">
      <Container>
        <h2 id={headingId} className="font-ui text-h2 font-bold" {...field("/heading")} {...arrive("rise")}>
          <Text>{content.heading}</Text>
        </h2>
        <ol className="mt-8 max-w-measure space-y-5 text-list">
          {content.steps.map((step, index) => (
            <li key={index} className="flex gap-4" {...arrive("rise", index + 1)}>
              <span aria-hidden="true" className="w-6 shrink-0 font-ui text-item font-semibold text-green">
                {index + 1}
              </span>
              <StepWords structured={isStructured(step.body)}>
                <strong {...field(`/steps/${index}/lead`)}>
                  <Text>{step.lead}</Text>
                </strong>{" "}
                <RichText mark={field(`/steps/${index}/body`)}>{step.body}</RichText>
              </StepWords>
            </li>
          ))}
        </ol>
        {buttonsUnder(
          content.emailLabel ? (
            <p className="mt-8 flex flex-wrap items-center gap-x-2 text-control">
              <Text>{content.emailLabel}</Text>{" "}
              {siteConfig.email ? (
                <TextLink inline href={`mailto:${siteConfig.email}`}>
                  {siteConfig.email}
                </TextLink>
              ) : null}
            </p>
          ) : null,
          content.buttons,
        )}
      </Container>
    </section>
  );
}

import { buttonsUnder } from "@/components/hl/ButtonRow";
import { Container } from "@/components/hl/Container";
import { RichText } from "@/components/ui/RichText";
import { Text } from "@/components/ui/Text";
import { field } from "@/edit-mode/markers";
import type { BlockProps } from "@/blocks/types";
import type { ContentOf } from "@/blocks/schema";
import type { proseDefinition } from "./definition";

export function ProseBlock({ content, anchor, headingId, labelId }: BlockProps<ContentOf<typeof proseDefinition.fields>>) {
  return (
    <section id={anchor} aria-labelledby={labelId} className="scroll-mt-24">
      <Container>
        <h2 id={headingId} className="font-ui text-h2 font-bold" {...field("/heading")}>
          <Text>{content.heading}</Text>
        </h2>
        {buttonsUnder(
          <div className="mt-8 max-w-measure space-y-5 text-body">
            {content.paragraphs.map((paragraph, index) => (
              <RichText key={index} as="p" mark={field(`/paragraphs/${index}/text`)}>
                {paragraph.text}
              </RichText>
            ))}
          </div>,
          content.buttons,
        )}
      </Container>
    </section>
  );
}

import { Container } from "@/components/hl/Container";
import { Faq } from "@/components/hl/Faq";
import { Text } from "@/components/ui/Text";
import { buttonsUnder } from "@/components/hl/ButtonRow";
import { arrive } from "@/motion/attrs";
import { field } from "@/edit-mode/markers";
import type { BlockProps } from "@/blocks/types";
import type { ContentOf } from "@/blocks/schema";
import type { faqDefinition } from "./definition";

export function FaqBlock({ content, anchor, headingId, labelId }: BlockProps<ContentOf<typeof faqDefinition.fields>>) {
  return (
    <section id={anchor} aria-labelledby={labelId} className="scroll-mt-24">
      <Container>
        <h2 id={headingId} className="font-ui text-h2 font-bold" {...field("/heading")} {...arrive("rise")}>
          <Text>{content.heading}</Text>
        </h2>
        {buttonsUnder(
          <div className="mt-8 max-w-faq">
            <Faq items={content.items} pointer="/items" />
          </div>,
          content.buttons,
        )}
      </Container>
    </section>
  );
}

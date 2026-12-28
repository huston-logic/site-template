import { ActionLink } from "@/components/hl/ActionLink";
import { buttonsBeside } from "@/components/hl/ButtonRow";
import { HeroContent } from "@/components/hl/PageHero";
import { field } from "@/edit-mode/markers";
import type { BlockProps } from "@/blocks/types";
import type { ContentOf } from "@/blocks/schema";
import type { heroDefinition } from "./definition";

export function HeroBlock({ content, anchor, headingId, labelId, primary }: BlockProps<ContentOf<typeof heroDefinition.fields>>) {
  return (
    <section id={anchor} aria-labelledby={labelId} className="relative">
      <HeroContent eyebrow={content.eyebrow} title={content.title} intro={content.intro} headingLevel={primary ? "h1" : "h2"} headingId={headingId}
        marks={{ eyebrow: field("/eyebrow"), title: field("/title"), intro: field("/intro") }}
      >
        {buttonsBeside(content.action ? <ActionLink action={content.action} fallback="button" mark={field("/action/label")} /> : null, content.buttons)}
      </HeroContent>
    </section>
  );
}

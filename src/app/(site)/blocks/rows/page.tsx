import type { Metadata } from "next";
import { BlockView } from "@/blocks/BlockRenderer";
import { registry } from "@/blocks/definitions";
import { EnterObserver } from "@/blocks/EnterObserver";
import type { AnyBlockDefinition } from "@/blocks/schema";
import { Container } from "@/components/hl/Container";
import { FadingDivider } from "@/components/hl/FadingDivider";
import { marksExample, showcase, showcaseRowButtons } from "@/content/showcase";
import { pageMetadata } from "@/lib/metadata";
import { rowsShowcaseRoute } from "@/lib/routes";
import { WithArrive } from "@/motion/arrive-slot";
import { showcaseGiven } from "../showcase-blocks";

export const metadata: Metadata = pageMetadata({ title: showcase.rowsHeading, description: showcase.description, path: rowsShowcaseRoute, noindex: true });

/** A section's example with its button row filled, told apart by its heading (or its title), as some examples share one. */
function rowContent(def: AnyBlockDefinition): Record<string, unknown> {
  const content = def.example as Record<string, unknown>;
  const list = def.fields.buttons;
  // A section that already has a button shows it beside one more.
  const max = list?.kind === "list" ? list.max : 0;
  const named = typeof content.heading === "string" ? "heading" : typeof content.title === "string" ? "title" : null;
  return {
    ...content,
    ...(named === null ? {} : { [named]: `${String(content[named])} (${def.type}, ${showcase.withButtons})` }),
    buttons: showcaseRowButtons.slice(0, max),
  };
}

function Caption({ text }: { text: string }) {
  return (
    <Container className="mt-16">
      <p className="text-small text-ink-2">{text}</p>
      <FadingDivider className="mt-2" />
    </Container>
  );
}

/**
 * Every section that takes a row of buttons, drawn once with one, and the text section with every mark an owner's words may carry.
 * Not on /blocks: the browser specs open and scan that page dozens of times, and this one needs scanning once. The accessibility run
 * scans it, and tests/a11y/dark-palette.spec.ts again under the dark palette. Built wherever /blocks is and removed from a production
 * build with it. No fileIndex: these are not the examples that the marks test and the editor count.
 */
export default function RowsShowcasePage() {
  const given = showcaseGiven();
  return (
    <div className="relative overflow-x-clip">
      <BlockView block={{ type: "hero", content: { title: showcase.rowsHeading, intro: showcase.rowsIntro } }} index={0} primary />
      {registry
        .filter((def) => def.buttons === "row" && def.fields.buttons !== undefined)
        .map((def) => (
          <div key={def.type}>
            <Caption text={`${showcase.blockWord}: ${def.title} (${def.type}) · ${showcase.withButtons}`} />
            <BlockView block={{ type: def.type, anchor: def.fixedAnchor ? undefined : `row-${def.type}`, content: rowContent(def) }} index={1} primary={false} {...given(def)} />
          </div>
        ))}
      <Caption text={`${showcase.blockWord}: prose · ${showcase.marksWord}`} />
      <BlockView block={{ type: "prose", anchor: "showcase-marks", content: marksExample }} index={1} primary={false} />
      <WithArrive>
        <EnterObserver />
      </WithArrive>
    </div>
  );
}

import { BlockView } from "@/blocks/BlockRenderer";
import { collectionFor } from "@/collections/definitions";
import { EnterObserver } from "@/blocks/EnterObserver";
import { WithArrive } from "@/motion/arrive-slot";
import { registry } from "@/blocks/definitions";
import type { AnyBlockDefinition, BlockInstance } from "@/blocks/schema";
import { Container } from "@/components/hl/Container";
import { FadingDivider } from "@/components/hl/FadingDivider";
import { BOOKING_BLOCK } from "@/booking/schema";
import { GIFT_CARD_BLOCK } from "@/gift-cards/schema";
import { getShowcaseCatalog } from "@/lib/catalog";
import { getShowcaseBooking } from "@/lib/booking";
import { getShowcaseGiftCards } from "@/lib/gift-cards";
import { exampleBusiness, marksExample, showcase } from "@/content/showcase";

const heroBlock: BlockInstance = { type: "hero", content: { title: showcase.title, intro: showcase.intro } };

/**
 * A block's region is named by its heading, and several examples share a heading, which accessibility checks flag as
 * duplicate landmarks. An example whose heading was already shown names its block and variant in the heading.
 */
function exampleFor(def: AnyBlockDefinition, variantName: string, seen: Set<string>): Record<string, unknown> {
  const content = def.example as Record<string, unknown>;
  if (typeof content.heading !== "string") return content;
  const heading = seen.has(content.heading) ? `${content.heading} (${def.type}, ${variantName})` : content.heading;
  seen.add(content.heading);
  return { ...content, heading };
}

/** The text section once more, with every mark in it. Outside the numbered blocks, so no field test counts it twice. */
function MarksExample() {
  return (
    <>
      <Container className="mt-16">
        <p className="text-small text-ink-2">
          {showcase.blockWord}: prose · {showcase.marksWord}
        </p>
        <FadingDivider className="mt-2" />
      </Container>
      <BlockView block={{ type: "prose", anchor: "showcase-marks", content: marksExample }} index={1} primary={false} />
    </>
  );
}

/** Every registered block in every variant, built from its own example content by the same wrapper pages use. A list block shows its kind's example items, so the page does not change when real items are added. */
export function ShowcaseBlocks() {
  const seenHeadings = new Set<string>();
  const showcaseCatalog = getShowcaseCatalog();
  const showcaseGiftCards = getShowcaseGiftCards();
  const showcaseBooking = getShowcaseBooking() ?? undefined;
  // The showcase's own hero is block 0; each example after it counts up, so a marker's index names its example.
  const before = registry.map((_, i) => registry.slice(0, i).reduce((sum, def) => sum + def.variants.length, 0));
  return (
    <div className="relative overflow-x-clip">
      {/* fileIndex on the showcase exists for tests/a11y/edit-mode.spec.ts, which checks each block's markers against its fields; /blocks has no page file. */}
      <BlockView block={heroBlock} index={0} fileIndex={0} primary />
      {registry.flatMap((def, defIndex) =>
        def.variants.map((variant, variantIndex) => {
          const block: BlockInstance = {
            type: def.type,
            variant: variant.name,
            anchor: def.fixedAnchor ? undefined : `showcase-${def.type}-${variant.name}`,
            content: exampleFor(def, variant.name, seenHeadings),
          };
          const position = 1 + before[defIndex] + variantIndex;
          return (
            <div key={`${def.type}-${variant.name}`}>
              <Container className="mt-16">
                <p className="text-small text-ink-2">
                  {showcase.blockWord}: {def.title} ({def.type}) · {showcase.variantWord}: {variant.name}
                </p>
                <FadingDivider className="mt-2" />
              </Container>
              <BlockView
                block={block}
                index={1}
                fileIndex={position}
                primary={false}
                items={def.collection === undefined ? [] : (collectionFor(def.collection)?.example ?? [])}
                business={exampleBusiness}
                catalog={def.collection === "catalog" ? showcaseCatalog : undefined}
                giftCards={def.type === GIFT_CARD_BLOCK ? showcaseGiftCards : undefined}
                booking={def.type === BOOKING_BLOCK ? showcaseBooking : undefined}
              />
              {def.type === "prose" ? <MarksExample /> : null}
            </div>
          );
        }),
      )}
      <WithArrive>
        <EnterObserver />
      </WithArrive>
    </div>
  );
}

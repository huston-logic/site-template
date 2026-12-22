import type { ComponentType } from "react";
import { blockMark, goneMark, hidMark, lookMark, pageMark } from "@/edit-mode/markers";
import { EDIT_MARKERS } from "@/edit-mode/marker-flag";
import { Button } from "@/components/hl/Button";
import { TextLink } from "@/components/hl/TextLink";
import { leftOutAs } from "./ends";
import { hiddenLists, withoutHidden } from "./hidden";
import { Glow } from "@/components/hl/Glow";
import type { LoadedItem } from "@/collections/schema";
import type { BusinessData } from "@/settings/business";
import { getCatalog } from "@/lib/catalog";
import { getItems } from "@/lib/collections";
import { getBooking } from "@/lib/booking";
import { getGiftCards } from "@/lib/gift-cards";
import { todayIn } from "@/settings/notice";
import { BOOKING_BLOCK } from "@/booking/schema";
import { GIFT_CARD_BLOCK } from "@/gift-cards/schema";
import { blockComponents } from "./components";
import { WithArrive } from "@/motion/arrive-slot";
import { EnterObserver } from "./EnterObserver";
import { registry } from "./definitions";
import { spacingFor } from "./rhythm";
import { siteConfig } from "../../site.config";
import type { AnyBlockDefinition, BlockInstance } from "./schema";
import type { BlockProps, BookingView, CatalogView, GiftCardView } from "./types";

type AnyProps = BlockProps<Record<string, unknown>>;

const definitions = new Map<string, AnyBlockDefinition>(registry.map((def) => [def.type, def]));

type BlockViewProps = {
  block: BlockInstance;
  /** Where the block sits on its page: the first block never animates and is the page's H1. */
  index: number;
  /** The definition of the block just above this one, for spacing that joins the hero. */
  previous?: AnyBlockDefinition;
  /** True when this block holds the page's single H1. */
  primary: boolean;
  /** The items of the block's collection, when it lists one. The renderer resolves them; the showcase passes examples. */
  items?: readonly LoadedItem[];
  /** The page of a paged list this view shows (/blog/page/<n>). */
  page?: number;
  /** Business details for the business-details block when they are not business.json (the showcase's example). */
  business?: BusinessData;
  /** The catalog the catalog blocks read: the renderer builds it from the site's files, the showcase passes the example catalog. */
  catalog?: CatalogView;
  /** The settings the gift card block reads: the renderer takes the site's, the showcase passes the example. */
  giftCards?: GiftCardView;
  /** The settings the booking block reads: the renderer takes the site's, the showcase passes the example. */
  booking?: BookingView;
  /** The block's index in the page file (not its place on the rendered page); Edit mode marks it so an edit finds its block. */
  fileIndex?: number;
};

/**
 * One block in its wrapper, which owns the spacing (rhythm.ts), the glows and the entrance motion, so a block's
 * component carries none of those. The page renderer and the /blocks showcase both build blocks with this.
 */
export function BlockView({ block, index, previous, primary, items = [], page, business, catalog, giftCards, booking, fileIndex }: BlockViewProps) {
  const def = definitions.get(block.type);
  const Component = blockComponents[block.type] as ComponentType<AnyProps> | undefined;
  if (!def || !Component) throw new Error(`The block type "${block.type}" has no definition or component.`);
  const anchor = block.anchor ?? def.fixedAnchor;
  const headingId = `${anchor ?? `block-${index}`}-title`;
  const animated = index > 0 && def.motion.entrance !== "none";
  return (
    <div className={`relative ${spacingFor(def, index, previous)}`} data-block={block.type} {...blockMark(fileIndex)} {...hidMark(hiddenLists(block.content))} data-motion={animated ? "enter" : undefined}>
      {def.placement.position === "first" ? <Glow variant="green" className="hl-glow-hero" /> : null}
      {def.placement.position === "last" ? <Glow variant="seam" className="hl-glow-closing" /> : null}
      <Component content={withoutHidden(block.content)} variant={block.variant ?? def.variants[0]?.name ?? "default"} anchor={anchor} headingId={headingId} primary={primary} items={items} page={page} business={business} catalog={catalog} giftCards={giftCards} booking={booking} />
    </div>
  );
}

/**
 * Builds a page's blocks, in order. The content was checked at build time (lib/pages.ts). A list block gets the visible
 * items of its collection and is left out of the page when it has none (no heading over nothing), except the post
 * index and the events list, which show their own empty text. `page` is the page of the post index to show (/blog/page/<n>).
 */
export function BlockRenderer({ blocks, page, path }: { blocks: readonly BlockInstance[]; page?: number; path?: string }) {
  const isCatalogBlock = (type: string) => definitions.get(type)?.collection === "catalog";
  const catalog = blocks.some((block) => isCatalogBlock(block.type)) ? getCatalog() : undefined;
  const giftCards = blocks.some((block) => block.type === GIFT_CARD_BLOCK) ? getGiftCards() : undefined;
  const booking = blocks.some((block) => block.type === BOOKING_BLOCK) ? (getBooking() ?? undefined) : undefined;
  // A section is left out while the owner hides it, and after its last day (ends.ts), judged once at build time in the site's time zone.
  const today = todayIn(siteConfig.business.timeZone, new Date());
  const shown = blocks.flatMap((block, fileIndex) => {
    const def = definitions.get(block.type);
    if (leftOutAs(block, def, today) !== null) return [];
    const items = def?.collection === undefined ? [] : getItems(def.collection);
    return def?.collection !== undefined && items.length === 0 && def.type !== "post-index" && def.showsWhenEmpty !== true ? [] : [{ block, items, fileIndex }];
  });
  // A build that carries Edit mode marks leaves an empty stand-in in the place of each section left out, for the editor's bar.
  const gone = EDIT_MARKERS
    ? blocks.flatMap((block, fileIndex) => {
        const out = leftOutAs(block, definitions.get(block.type), today);
        return out === null ? [] : [{ fileIndex, ...out }];
      })
    : [];
  const sequence = [...shown.map((entry) => ({ at: entry.fileIndex, entry })), ...gone.map((entry) => ({ at: entry.fileIndex, gone: entry }))].sort((a, b) => a.at - b.at);
  return (
    <div className="relative overflow-x-clip" {...(path === undefined ? {} : pageMark(path))}>
      {sequence.map((slot, at) => {
        if ("gone" in slot) return <div key={`gone-${slot.gone.fileIndex}`} {...goneMark(slot.gone.fileIndex, slot.gone.name, slot.gone.ended)} />;
        const { block, items, fileIndex } = slot.entry;
        const index = sequence.slice(0, at).filter((earlier) => !("gone" in earlier)).length;
        return (
          <BlockView
            key={index}
            block={block}
            index={index}
            fileIndex={fileIndex}
            previous={index > 0 ? definitions.get(shown[index - 1]?.block.type ?? "") : undefined}
            primary={index === 0}
            items={items}
            page={page}
            catalog={isCatalogBlock(block.type) ? catalog : undefined}
            giftCards={block.type === GIFT_CARD_BLOCK ? giftCards : undefined}
            booking={block.type === BOOKING_BLOCK ? booking : undefined}
          />
        );
      })}
      {EDIT_MARKERS && path !== undefined ? (
        <>
          <WithArrive>
            <EnterObserver />
          </WithArrive>
          <LookExamples />
        </>
      ) : (
        <WithArrive>
          <EnterObserver />
        </WithArrive>
      )}
    </div>
  );
}

/** Only in a build that carries Edit mode marks: one of each button look, hidden, so the editor can read the classes of the look an owner picks (never new CSS). */
function LookExamples() {
  return (
    <div hidden aria-hidden="true" data-hl-looks="">
      <Button href="/" look={lookMark("button")}>Example</Button>
      <TextLink href="/" look={lookMark("link")}>Example</TextLink>
    </div>
  );
}

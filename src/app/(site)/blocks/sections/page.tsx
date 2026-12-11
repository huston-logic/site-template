import type { Metadata } from "next";
import { BlockView } from "@/blocks/BlockRenderer";
import { registry } from "@/blocks/definitions";
import { COLLECTION_KINDS } from "@/collections/schema";
import { getItems } from "@/lib/collections";
import { pageMetadata } from "@/lib/metadata";
import { pickable } from "@/edit-mode/sections";

export const metadata: Metadata = pageMetadata({ title: "Sections", description: "Every section the editor can add, in every variant.", path: "/blocks/sections", noindex: true });

/**
 * The raw material of Edit mode's section picker (docs/superpowers/specs/2026-12-10-edit-mode-build-4-design.md, S1, S2):
 * every pickable section in every variant, plus the first-position blocks a new page starts with, each in a <template> that
 * scripts/finish-build.mjs cuts out and then removes this page from out/ in every build. It lives under /blocks so no new
 * top-level route reaches the pages' route data, and it is in no route list, sitemap, accessibility or Lighthouse run.
 */
export default function SectionPiecesPage() {
  const liveKinds = new Set<string>(COLLECTION_KINDS.filter((kind) => getItems(kind).length > 0));
  return (
    <div>
      {registry
        .filter((def) => pickable(def, liveKinds) || def.placement.position === "first")
        .flatMap((def) =>
          def.variants.map((variant) => {
            const first = def.placement.position === "first";
            return (
              <template key={`${def.type}-${variant.name}`} data-hl-section={def.type} data-hl-variant={variant.name}>
                <BlockView
                  block={{ type: def.type, variant: variant.name, content: def.example as Record<string, unknown> }}
                  index={first ? 0 : 1}
                  fileIndex={0}
                  primary={first}
                  items={def.collection === undefined ? [] : getItems(def.collection)}
                />
              </template>
            );
          }),
        )}
    </div>
  );
}

import type { CSSProperties } from "react";
import type { Metadata } from "next";
import { darkShowcaseRoute } from "@/lib/routes";
import { darkFixtureVariables } from "@/brand/dark-fixture";
import { pageMetadata } from "@/lib/metadata";
import { showcase } from "@/content/showcase";
import { ShowcaseBlocks } from "../showcase-blocks";

export const metadata: Metadata = pageMetadata({ title: `${showcase.title} (dark palette)`, description: showcase.description, path: darkShowcaseRoute, noindex: true });

/**
 * Every block under a dark fixture palette (src/brand/dark-fixture.ts, which passes the checked contrast pairs). Utilities read
 * the `--hl-*` variables, so setting them on this wrapper re-colors the blocks and nothing else. The accessibility run scans this
 * page, so a block that takes a color outside the checked pairs fails here (docs/PROCESS.md rule 16). Built wherever /blocks is
 * and removed from a production build with it.
 */
export default function DarkShowcasePage() {
  const style = { ...darkFixtureVariables(), background: "var(--hl-silver)", color: "var(--hl-ink)" } as CSSProperties;
  return (
    <div data-dark-fixture style={style}>
      <ShowcaseBlocks />
    </div>
  );
}

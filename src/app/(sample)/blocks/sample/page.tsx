import type { Metadata } from "next";
import { BlockRenderer } from "@/blocks/BlockRenderer";
import type { CollectionKind, LoadedItem } from "@/collections/schema";
import { SAMPLE_PATH, sampleBlocks, sampleEvents, sampleSite } from "@/content/sample-site";
import { pageMetadata } from "@/lib/metadata";
import { todayIn } from "@/settings/notice";
import { siteConfig } from "../../../../../site.config";

export const metadata: Metadata = pageMetadata({ title: sampleSite.title, description: sampleSite.description, path: SAMPLE_PATH, noindex: true });

const today = todayIn(siteConfig.business.timeZone, new Date());

function itemsOf(kind: CollectionKind): readonly LoadedItem[] {
  if (kind === "events") return sampleEvents(today);
  return kind === "team" || kind === "testimonials" || kind === "videos" || kind === "posts" ? sampleSite.items[kind] : [];
}

/**
 * The made-up small business the try-it demo edits (src/content/sample-site.ts): the real renderer and frame, with sample data
 * that carries Edit mode marks. Built wherever /blocks is and removed from a production build with it.
 */
export default function SamplePage() {
  return <BlockRenderer blocks={sampleBlocks(today)} path={SAMPLE_PATH} own={{ business: sampleSite.business, items: itemsOf }} />;
}

import type { Metadata } from "next";
import { BlockRenderer } from "@/blocks/BlockRenderer";
import type { CollectionKind, LoadedItem } from "@/collections/schema";
import { SAMPLE_PATH, sampleEvents, samplePosts, sampleSite } from "@/content/sample-site";
import { getItems } from "@/lib/collections";
import { pageMetadata } from "@/lib/metadata";
import { todayIn } from "@/settings/notice";
import { siteConfig } from "../../../../../site.config";

export const metadata: Metadata = pageMetadata({ title: sampleSite.title, description: sampleSite.description, path: SAMPLE_PATH, noindex: true });

function itemsOf(kind: CollectionKind): readonly LoadedItem[] {
  if (kind === "posts") return samplePosts(getItems("posts"));
  if (kind === "events") return sampleEvents(todayIn(siteConfig.business.timeZone, new Date()));
  return kind === "team" || kind === "testimonials" || kind === "videos" ? sampleSite.items[kind] : [];
}

/**
 * The made-up small business the try-it demo edits (src/content/sample-site.ts): the real renderer and frame, with sample data
 * that carries Edit mode marks. Built wherever /blocks is and removed from a production build with it.
 */
export default function SamplePage() {
  return <BlockRenderer blocks={sampleSite.blocks} path={SAMPLE_PATH} own={{ business: sampleSite.business, items: itemsOf }} />;
}

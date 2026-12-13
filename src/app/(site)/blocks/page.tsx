import type { Metadata } from "next";
import { showcaseRoute } from "@/lib/routes";
import { pageMetadata } from "@/lib/metadata";
import { showcase } from "@/content/showcase";
import { ShowcaseBlocks } from "./showcase-blocks";

export const metadata: Metadata = pageMetadata({ title: showcase.title, description: showcase.description, path: showcaseRoute, noindex: true });

export default function ShowcasePage() {
  return <ShowcaseBlocks />;
}

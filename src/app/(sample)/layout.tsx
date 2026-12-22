import { SiteChrome } from "@/components/layout/SiteChrome";
import { sampleSite } from "@/content/sample-site";

/** The sample page's frame: the site's header and footer designs with only the made-up business's words and links. A route group of its own, so the page is not framed twice. */
export default function SampleLayout({ children }: { children: React.ReactNode }) {
  return (
    <SiteChrome own={{ business: sampleSite.business, notice: sampleSite.notice, tagline: sampleSite.tagline, brandLine: `${sampleSite.owner} · ${sampleSite.region}`, menu: [{ label: sampleSite.menuLabel, href: sampleSite.path }], home: sampleSite.path }}>
      {children}
    </SiteChrome>
  );
}

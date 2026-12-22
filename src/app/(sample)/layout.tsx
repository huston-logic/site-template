import { SiteChrome } from "@/components/layout/SiteChrome";
import { sampleSite } from "@/content/sample-site";

/** The sample page's frame: the site's own header and footer with the made-up business and its announcement. A route group of its own, so the page is not framed twice. */
export default function SampleLayout({ children }: { children: React.ReactNode }) {
  return (
    <SiteChrome business={sampleSite.business} notice={sampleSite.notice}>
      {children}
    </SiteChrome>
  );
}

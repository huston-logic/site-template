import type { MenuItem } from "@/lib/pages";
import type { BusinessData } from "@/settings/business";
import type { NoticeData } from "@/settings/notice";

/** The words and links of a frame that is not the site's own: the sample page's header, footer and announcement (src/content/sample-site.ts). Without one, every part reads the site's files. */
export type OwnFrame = {
  business: BusinessData;
  notice: NoticeData;
  tagline: string;
  /** The line under the tagline: the owner and the region. */
  brandLine: string;
  /** The one menu, in the header and the footer. There are no legal links. */
  menu: readonly MenuItem[];
  /** Where the logo leads. */
  home: string;
};

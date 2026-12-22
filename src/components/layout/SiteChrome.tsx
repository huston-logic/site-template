import type { ReactNode } from "react";
import type { BusinessData } from "@/settings/business";
import type { NoticeData } from "@/settings/notice";
import { Footer } from "./Footer";
import { Header } from "./Header";
import { Notice } from "./Notice";

/**
 * The header, `main#main` and footer around every site page. Used by `app/(site)/layout.tsx` and the 404.
 * `business` and `notice` replace the site's own details and announcement (the sample page, `app/(sample)/layout.tsx`).
 */
export function SiteChrome({ children, business, notice }: { children: ReactNode; business?: BusinessData; notice?: NoticeData }) {
  return (
    <>
      <Notice notice={notice} />
      <Header business={business} />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>
      <Footer business={business} />
    </>
  );
}

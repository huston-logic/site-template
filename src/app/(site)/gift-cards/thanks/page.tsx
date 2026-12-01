import type { Metadata } from "next";
import { GiftCardThanks } from "@/components/hl/GiftCardThanks";
import { PageHero } from "@/components/hl/PageHero";
import { giftCardWords } from "@/content/gift-cards";
import { giftCardPagePath, payNameForBuild } from "@/lib/gift-cards";
import { pageMetadata } from "@/lib/metadata";

export const metadata: Metadata = pageMetadata({
  title: giftCardWords.thanks.page.title,
  description: giftCardWords.thanks.page.description,
  path: "/gift-cards/thanks",
  noindex: true,
});

/** The page the payment company sends the buyer back to. Its states are drawn in the browser from the Worker's answer (GiftCardThanks); without JavaScript it says what happens anyway. */
export default function GiftCardThanksPage() {
  return (
    <div className="relative overflow-x-clip">
      <GiftCardThanks backHref={giftCardPagePath() ?? "/"} payName={payNameForBuild()} />
      <noscript>
        <PageHero title={giftCardWords.thanks.noScript.heading} intro={giftCardWords.thanks.noScript.body} />
      </noscript>
    </div>
  );
}

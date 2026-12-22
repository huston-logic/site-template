import { siteBlockComponents } from "@/site-blocks/components";
import { BookingBlock } from "./library/booking/BookingBlock";
import { BusinessDetailsBlock } from "./library/business-details/BusinessDetailsBlock";
import { CatalogBlock } from "./library/catalog/CatalogBlock";
import { ClosingCtaBlock } from "./library/closing-cta/ClosingCtaBlock";
import { ContactFormBlock } from "./library/contact-form/ContactFormBlock";
import { EpisodeListBlock } from "./library/episode-list/EpisodeListBlock";
import { FaqBlock } from "./library/faq/FaqBlock";
import { FormBlock } from "./library/form/FormBlock";
import { GalleryBlock } from "./library/gallery/GalleryBlock";
import { GiftCardBlock } from "./library/gift-card/GiftCardBlock";
import { HeroBlock } from "./library/hero/HeroBlock";
import { HighlightsBlock } from "./library/highlights/HighlightsBlock";
import { LatestPostsBlock } from "./library/latest-posts/LatestPostsBlock";
import { LegalSectionsBlock } from "./library/legal-sections/LegalSectionsBlock";
import { PhotoTextBlock } from "./library/photo-text/PhotoTextBlock";
import { PostIndexBlock } from "./library/post-index/PostIndexBlock";
import { ProseBlock } from "./library/prose/ProseBlock";
import { QuoteBuilderBlock } from "./library/quote-builder/QuoteBuilderBlock";
import { StepsBlock } from "./library/steps/StepsBlock";
import { EventListBlock } from "./library/event-list/EventListBlock";
import { TeamBlock } from "./library/team/TeamBlock";
import { TestimonialsBlock } from "./library/testimonials/TestimonialsBlock";
import { VideoBlock } from "./library/video/VideoBlock";
import { VideoGridBlock } from "./library/video-grid/VideoGridBlock";
import { VideoListBlock } from "./library/video-list/VideoListBlock";
import { PriceListBlock } from "./library/price-list/PriceListBlock";
import { OfferBlock } from "./library/offer/OfferBlock";
import { BeforeAfterBlock } from "./library/before-after/BeforeAfterBlock";
import { HiringBlock } from "./library/hiring/HiringBlock";
import type { BlockComponent } from "./types";

export type { BlockComponent, BlockProps } from "./types";

/** Block type to component: the library's, then this site's own. */
export const blockComponents: Record<string, BlockComponent> = {
  hero: HeroBlock,
  highlights: HighlightsBlock,
  prose: ProseBlock,
  faq: FaqBlock,
  "closing-cta": ClosingCtaBlock,
  "contact-form": ContactFormBlock,
  form: FormBlock,
  steps: StepsBlock,
  "legal-sections": LegalSectionsBlock,
  video: VideoBlock,
  "video-grid": VideoGridBlock,
  "photo-text": PhotoTextBlock,
  gallery: GalleryBlock,
  "latest-posts": LatestPostsBlock,
  "post-index": PostIndexBlock,
  "business-details": BusinessDetailsBlock,
  "video-list": VideoListBlock,
  "episode-list": EpisodeListBlock,
  testimonials: TestimonialsBlock,
  team: TeamBlock,
  "event-list": EventListBlock,
  catalog: CatalogBlock,
  "quote-builder": QuoteBuilderBlock,
  "gift-card": GiftCardBlock,
  booking: BookingBlock,
  "price-list": PriceListBlock,
  offer: OfferBlock,
  "before-after": BeforeAfterBlock,
  hiring: HiringBlock,
  ...siteBlockComponents,
};

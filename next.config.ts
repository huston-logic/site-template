import type { NextConfig } from "next";
import { siteConfig } from "./site.config";
import { bookingForBuild } from "./src/booking/config";
import { editMarkersFor } from "./src/edit-mode/build";
import { motionFor } from "./src/motion/config";
import { isProductionBuild } from "./src/lib/build-target";
import { redemptionForBuild } from "./src/gift-cards/redeem-config";
import { paymentsForBuild } from "./src/payments/config";
import { trackingForBuild } from "./src/tracking/config";

// With tags, the layout's tag slot loads the real loader; without, it stays the empty one (src/tracking/tags-slot.tsx).
const tagsAlias: Record<string, string> = trackingForBuild(siteConfig, process.env) ? { "@/tracking/tags-slot": "./src/tracking/tags-slot-on.tsx" } : {};

// The gift card form ships only where it can be used: a build with payments on, or any build that is not production (so
// previews, CI and the showcase keep it). A production build with payments off has no gift card script (design R1).
const giftCardsOn = paymentsForBuild(siteConfig, process.env) !== null || !isProductionBuild(process.env, siteConfig.domain.productionBranch);
const giftCardAlias: Record<string, string> = giftCardsOn ? { "@/blocks/library/gift-card/form-slot": "./src/blocks/library/gift-card/form-slot-on.tsx" } : {};

// The booking flow ships on the same terms: a build with booking connected, or any build that is not production.
const bookingOn = bookingForBuild(siteConfig, process.env) !== null || !isProductionBuild(process.env, siteConfig.domain.productionBranch);
const bookingAlias: Record<string, string> = bookingOn ? { "@/blocks/library/booking/flow-slot": "./src/blocks/library/booking/flow-slot-on.tsx" } : {};

// The certificate step ships on the same terms: a build with redemption on, or any build that is not production.
const redeemOn = redemptionForBuild(siteConfig, process.env) || !isProductionBuild(process.env, siteConfig.domain.productionBranch);
const giftCodeAlias: Record<string, string> = redeemOn ? { "@/components/hl/booking/gift-code-slot": "./src/components/hl/booking/gift-code-slot-on.tsx" } : {};

// Edit mode's field markers: the flag the blocks read is false unless this build carries them (src/edit-mode/marker-flag.ts),
// so no browser file needs site.config.ts to know.
const markerAlias: Record<string, string> = editMarkersFor(siteConfig, process.env) ? { "@/edit-mode/marker-flag": "./src/edit-mode/marker-flag-on.ts" } : {};

// The optional motion layer (site.config.ts `motion`, docs/TEMPLATE.md "H"): each option that is on swaps its flag in, and the
// arrive script's slot too, so a build with an option off has none of its attributes, classes or code.
const motion = motionFor(siteConfig);
const motionAlias: Record<string, string> = {
  ...(motion.heroEntrance ? { "@/motion/hero-flag": "./src/motion/hero-flag-on.ts" } : {}),
  ...(motion.arrive ? { "@/motion/arrive-flag": "./src/motion/arrive-flag-on.ts", "@/motion/arrive-slot": "./src/motion/arrive-slot-on.tsx" } : {}),
  ...(motion.press ? { "@/motion/press-flag": "./src/motion/press-flag-on.ts" } : {}),
};

const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  poweredByHeader: false,
  reactStrictMode: true,
  turbopack: {
    resolveAlias: { ...tagsAlias, ...giftCardAlias, ...bookingAlias, ...giftCodeAlias, ...markerAlias, ...motionAlias },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

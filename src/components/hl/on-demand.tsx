"use client";

import dynamic from "next/dynamic";

// Client components that only some blocks show, loaded through next/dynamic. Every page built from blocks shares one entry
// (the block renderer imports every block), so a static import here put the contact form, Turnstile, the quote builder and
// the rest on every page. Through dynamic(), a page downloads one of these only when it renders it; the HTML is unchanged.
// Next matches each call to its chunk by the literal import() inside dynamic(), so each is written out.

export const ContactForm = dynamic(() => import("./ContactForm").then((m) => m.ContactForm));
export const FormView = dynamic(() => import("./FormView").then((m) => m.FormView));
export const QuoteBuilder = dynamic(() => import("./QuoteBuilder").then((m) => m.QuoteBuilder));
export const CatalogFilters = dynamic(() => import("@/blocks/library/catalog/CatalogFilters").then((m) => m.CatalogFilters));
export const VideoFacade = dynamic(() => import("@/blocks/library/video/VideoFacade").then((m) => m.VideoFacade));
export const AudioFacade = dynamic(() => import("@/blocks/library/episode-list/AudioFacade").then((m) => m.AudioFacade));

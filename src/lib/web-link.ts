/** An address on the web, or one that starts with "//": a link to it leaves the site. The scheme is read in any case, so no such link misses its noopener. */
const WEB_LINK = /^(https?:)?\/\//i;
export const isWebLink = (href: string): boolean => WEB_LINK.test(href);

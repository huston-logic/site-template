/** Words the site's frame and the business-details block announce or show that no page file holds. */
export const chrome = {
  noticeLabel: "Notice",
  footerNavLabel: "Footer",
  /** The logo link's accessible name; the business name comes first so a spoken "go to <name>" matches. */
  logoHomeLabel: (name: string) => `${name}, home`,
  addressHeading: "Address",
  contactHeading: "Contact",
  hoursHeading: "Hours",
  /** Before the last day of an offer, on the page ("Ends December 26"), and, once it has passed, on the editor's stand-in ("Ended December 26: Special offer"). */
  endsWord: "Ends",
  endedWord: "Ended",
  /** The footer's owner sign-in link (editor.signInLink in site.config.ts); it leads to /owner. */
  signInLink: "Site owner? Sign in",
} as const;

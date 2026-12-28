// The words of a request that reaches a person (Edit mode build 13, part C): the email to Huston Logic, the short copy to the
// signed-in owner and the line the screen shows once it has gone. Plain text only. Import-free, so the Worker can share it. What
// an owner typed, and anything read from the site or from the AI, stands only on lines quoted with "> ": never in a subject and
// never inside a sentence.

export interface RequestEmailValues {
  siteName: string;
  siteUrl: string;
  /** The signed-in owner's address. */
  ownerEmail: string;
  /** The owner's own words. */
  words: string;
  /** The page they were on, as a path. */
  page: string;
  /** What was tapped, as the editor names it; "" when nothing was. */
  what: string;
  /** Which one it was, where two things go by the same name: its place on the page; "" when there is none. */
  at: string;
  /** What the AI said was missing; "" when the AI was not asked. */
  missing: string;
  /** The issue's address. */
  issueUrl: string;
}

/** Each line quoted, with no control character left in it. */
export function quoted(text: string): string[] {
  return text.split(/\r\n|[\r\n\u0085\u2028\u2029]/).map((line) => `> ${line.replace(/[\u0000-\u001f\u007f-\u009f]+/g, " ")}`);
}

/** To Huston Logic: everything needed to reply. */
export function teamRequestEmail(values: RequestEmailValues): { subject: string; text: string } {
  return {
    subject: `A request from ${values.siteName}`,
    text: [
      `A request from ${values.siteName}, sent from Edit mode.`,
      "",
      `Site: ${values.siteUrl}`,
      `From: ${values.ownerEmail}`,
      `Issue: ${values.issueUrl}`,
      "",
      "Their words:",
      ...quoted(values.words),
      "",
      "Page:",
      ...quoted(values.page),
      ...(values.what === "" ? [] : ["", "What was tapped:", ...quoted(values.what)]),
      ...(values.at === "" ? [] : ["", "Its place on the page:", ...quoted(values.at)]),
      ...(values.missing === "" ? [] : ["", "What the AI said was missing:", ...quoted(values.missing)]),
      "",
      "Replying to this email writes to the owner.",
    ].join("\n"),
  };
}

/** To the owner: their own words back, and when to expect an answer. */
export function ownerRequestEmail(values: Pick<RequestEmailValues, "siteName" | "words">): { subject: string; text: string } {
  return {
    subject: "Your request reached Huston Logic",
    text: [`You sent this from ${values.siteName}:`, "", ...quoted(values.words), "", "Grant replies within two business days."].join("\n"),
  };
}

/** The line the screen shows once a request has gone. "by email" is said only when an email went. */
export function sentLine(ownerEmail: string, emailed: boolean): string {
  return emailed ? `Sent to Huston Logic. Grant replies within two business days, by email to ${ownerEmail}.` : "Sent to Huston Logic. Grant replies within two business days.";
}

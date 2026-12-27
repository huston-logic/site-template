// The one email that tells Huston Logic a published change was stopped before it went live (Edit mode build 13, 4.4). Plain text
// only. Import-free, so the Worker can share it. The change's title holds the owner's words: it is quoted on a line of its own.

export interface StoppedChangeEmailValues {
  siteName: string;
  siteUrl: string;
  change: number;
  title: string;
  /** One plain line each, such as "a check failed: a11y". */
  reasons: string[];
  /** The pull request. */
  url: string;
  /** The first stopped check, when GitHub names a page for it. */
  checkUrl?: string;
}

export function stoppedChangeEmail(values: StoppedChangeEmailValues): { subject: string; text: string } {
  const title = values.title.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " ");
  return {
    subject: `A change on ${values.siteName} was stopped`,
    text: [
      `A change on ${values.siteName} was stopped before it went live.`,
      "",
      `Site: ${values.siteUrl}`,
      `Change ${values.change}:`,
      `"${title}"`,
      "",
      "Why:",
      ...values.reasons.map((reason) => `- ${reason}`),
      "",
      `Pull request: ${values.url}`,
      ...(values.checkUrl ? [`First stopped check: ${values.checkUrl}`] : []),
    ].join("\n"),
  };
}

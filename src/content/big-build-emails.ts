// The emails of a big build (Edit mode build 13, "Build it for me"). Plain text only. Import-free, so the Worker can share it. The
// owner's words are quoted on a line of their own, in Huston Logic's emails only.

export interface BigBuildEmailValues {
  siteName: string;
  siteUrl: string;
  /** The first words of what the owner asked for. */
  title: string;
  /** The issue's page on GitHub, and the pull request's once there is one. */
  issueUrl: string;
  pullUrl?: string;
  previewUrl?: string;
}
export type BigBuildEmail = { subject: string; text: string };

const oneLine = (text: string): string => text.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " ").trim();

const links = (values: BigBuildEmailValues): string[] => [
  `Site: ${values.siteUrl}`,
  `Request: ${values.issueUrl}`,
  ...(values.pullUrl ? [`Pull request: ${values.pullUrl}`] : []),
  ...(values.previewUrl ? [`Preview: ${values.previewUrl}`] : []),
];
const asked = (values: BigBuildEmailValues): string[] => ["They asked for:", `"${oneLine(values.title)}"`];

/** To Huston Logic: the preview is ready and the owner has been told. */
export function readyForTeam(values: BigBuildEmailValues): BigBuildEmail {
  return {
    subject: `A build on ${values.siteName} is ready`,
    text: [`A build on ${values.siteName} passed its checks, and its preview is ready. The owner has been told and can accept or drop it.`, "", ...asked(values), "", ...links(values)].join("\n"),
  };
}

/** To Huston Logic: the build stopped. `counted` is whether it still counts against the owner's month. */
export function failedForTeam(values: BigBuildEmailValues & { reasons: string[]; counted: boolean }): BigBuildEmail {
  return {
    subject: `A build on ${values.siteName} couldn't finish`,
    text: [
      `A build on ${values.siteName} couldn't finish. Nothing changed on the site${values.counted ? "." : ", and it wasn't counted against the owner's month."}`,
      "",
      ...asked(values),
      "",
      "Why:",
      ...values.reasons.map((reason) => `- ${oneLine(reason)}`),
      "",
      ...links(values),
    ].join("\n"),
  };
}

/** To Huston Logic: the owner accepted it. `next` says who merges it. */
export function acceptedForTeam(values: BigBuildEmailValues & { next: "review" | "merged" | "waiting" }): BigBuildEmail {
  const what = {
    review: "It is waiting for your final look. Merge it to put it live.",
    merged: "It was merged and is going live.",
    waiting: "It goes live by itself once every check allows it.",
  }[values.next];
  return { subject: `A build on ${values.siteName} was accepted`, text: [`The owner of ${values.siteName} accepted a build. ${what}`, "", ...asked(values), "", ...links(values)].join("\n") };
}

/** To Huston Logic: an accepted build that could not be put live by itself. */
export function heldForTeam(values: BigBuildEmailValues & { reasons: string[] }): BigBuildEmail {
  return {
    subject: `An accepted build on ${values.siteName} needs you`,
    text: [`The owner of ${values.siteName} accepted a build, but it could not go live by itself. Nothing changed on the site.`, "", ...asked(values), "", "Why:", ...values.reasons.map((reason) => `- ${oneLine(reason)}`), "", ...links(values)].join("\n"),
  };
}

/** To the owner, once: the preview is ready. */
export function readyForOwner(values: Pick<BigBuildEmailValues, "siteName" | "siteUrl">): BigBuildEmail {
  return {
    subject: "Your preview is ready",
    text: ["Your preview is ready. Open your site's editor to see it.", "", `${values.siteUrl}/owner`, "", "Nothing on your site has changed. In the editor you can open the preview, then accept it or drop it."].join("\n"),
  };
}

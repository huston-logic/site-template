import { readFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";
import { askBox, assets, editorHost, openOwnerDemo, ownerSession, rigs, SITE, type OwnerRig } from "./edit-sheet-support";

// What the specs of the owner's conversation share (edit-mode-chat.spec.ts, edit-mode-chat-holds.spec.ts).
export const PICTURE = readFileSync("public/images/examples/vase-and-pears.jpg");
export type Requests = { requests: Record<string, unknown>[] };
/** The bodies the page sent to one of the ask's routes, in order. */
export function sent(page: Page, route: string): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === `/owner/edit/${route}`) out.push(request.postDataJSON() as Record<string, unknown>);
  });
  return out;
}
export const bar = (page: Page) => page.getByRole("region", { name: "Edit mode" });
export async function open(page: Page, browserName: string, types: string[] = ["photo-text", "faq"], options: Record<string, unknown> = {}): Promise<OwnerRig> {
  const rig = await openOwnerDemo(page, browserName, types, { ai: {}, site: SITE, files: { "public/images/examples/vase-and-pears.jpg": "jpg-bytes" }, ...options });
  // The rig keeps a photo's bytes as they came; its small picture is a real one here.
  await page.route("**/owner/uploads/*/preview", (route) => route.fulfill({ contentType: "image/jpeg", body: PICTURE }));
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await expect(askBox(page)).toBeVisible();
  return rig;
}
export const button = (page: Page, name: string) => editorHost(page).getByRole("button", { name, exact: true });
/** Queues the AI's next answers: each a list of tool calls. */
export async function replies(rig: OwnerRig, ...answers: ((body: unknown) => readonly (readonly [string, unknown])[])[]): Promise<void> {
  const { toolsReply } = (await rigs()) as unknown as { toolsReply(calls: readonly (readonly [string, unknown])[]): Response };
  const queue = (rig as unknown as { queue: ((body: unknown) => Response)[] }).queue;
  for (const answer of answers) queue.push((body) => toolsReply(answer(body)));
}
/** The owner's editor on the site's own Home page, where a page can really be loaded again. */
export async function onHome(page: Page, context: Parameters<typeof ownerSession>[1], browserName: string): Promise<OwnerRig> {
  const rig = await ownerSession(page, context, browserName, undefined, { ai: {}, assets });
  await page.goto("/");
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  return rig;
}

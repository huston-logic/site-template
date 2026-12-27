// Legal owner edits for a test copy of a site: every setting the editor lets an owner change is changed, so a test that
// expects the content the repo happens to hold fails here first, and not on the owner's own pull request.
// Used by scripts/owner-edits.test.mjs (a quick first layer, no browser and no build) beside the busy owner, which taps
// (scripts/busy-owner.mjs); it only ever writes inside the folder it is given.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deriveFromBrand } from "../src/brand/derive.ts";
import { REGISTRY_PATH, registrySource } from "../src/forms/registry.ts";
import { brandGenerated } from "./config-rules.mjs";

const CONTENT = "src/content";
const OWNER_FORM = {
  name: "Newsletter",
  status: "live",
  fields: [{ id: "email", type: "email", label: "Email", required: true }],
  button: "Send me the newsletter",
  thanks: "Thanks. You are on the list.",
};
const OPEN = { opens: "09:00", closes: "17:00" };

const changer = (root) => (file, edit) => {
  const path = join(root, CONTENT, file);
  if (!existsSync(path)) return;
  const data = JSON.parse(readFileSync(path, "utf8"));
  edit(data);
  writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`);
};

/** The edits an owner makes by chat and never by a tap, so the busy owner (scripts/busy-owner.mjs) cannot tap them: the booking settings and a form of the owner's own. */
export function applyChatEdits(root) {
  changer(root)("booking.json", (d) => {
    d.hours.noticeHours = 72;
    d.hours.closed = [{ from: "2027-01-01", to: "2027-01-01" }];
  });
  // A form the owner added, with the registry the editor writes beside it.
  const forms = join(root, CONTENT, "forms");
  writeFileSync(join(forms, "owner-added.json"), `${JSON.stringify(OWNER_FORM, null, 2)}\n`);
  writeFileSync(join(root, REGISTRY_PATH), registrySource(readdirSync(forms).filter((name) => name.endsWith(".json")).map((name) => name.slice(0, -5))));
}

/** Changes the settings files, the brand (unless it is fixed), the home page and one item of each collection under `root`; `config` is its site.config.ts. */
export function applyOwnerEdits(root, config) {
  const change = changer(root);
  applyChatEdits(root);

  change("notice.json", (d) => Object.assign(d, { text: "Closed Friday, January 1, 2027.", endsOn: "2027-01-26" }));
  change("business.json", (d) =>
    Object.assign(d, {
      name: "Edited By The Owner",
      phone: "(303) 555-0142",
      email: "owner@example.com",
      address: ["120 Main Street", "Littleton, CO 80120"],
      hours: { monday: OPEN, tuesday: OPEN, wednesday: OPEN, thursday: OPEN, friday: OPEN, saturday: "closed", sunday: "closed" },
      serviceArea: "Littleton and Denver, Colorado",
      social: [{ network: "instagram", url: "https://www.instagram.com/example/" }],
      specialHours: [{ from: "2027-01-01", to: "2027-01-01", label: "New Year's Day", closed: true }],
    }),
  );
  change("voice.json", (d) => Object.assign(d, { tone: "Warm and plain.", use: "tap, change", avoid: "hype", example: "I fixed it the same day." }));
  change("pages/home.json", (d) => {
    d.title = "A title the owner wrote";
    d.description = "A description the owner wrote for search, in plain words, long enough to say what the business does and for whom.";
  });
  const kinds = join(root, CONTENT, "collections");
  for (const kind of existsSync(kinds) ? readdirSync(kinds) : []) {
    const item = readdirSync(join(kinds, kind)).find((name) => name.endsWith(".json"));
    if (item !== undefined) change(`collections/${kind}/${item}`, (d) => Object.assign(d, { status: "archived" }));
  }

  if (config.fixedBrand === true) return;
  change("brand.json", (d) => {
    d.colors = { ...deriveFromBrand(d.colors, "#7a2e4f"), rust: "#5b3a8c" };
    d.fonts = { display: "sora", body: "lora", accent: "playfair-display" };
  });
  const brand = JSON.parse(readFileSync(join(root, CONTENT, "brand.json"), "utf8"));
  for (const [path, text] of Object.entries(brandGenerated(config, brand))) writeFileSync(join(root, path), text);
}

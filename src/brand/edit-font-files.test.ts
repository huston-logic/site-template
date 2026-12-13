import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { EDIT_FONT_FILES } from "./edit-font-files.ts";
import { CURATED_FONTS, FONT_ROLES } from "./fonts.ts";

test("every curated font in every role has an editor font file with its recorded size and hash", () => {
  const keys: string[] = [];
  for (const role of FONT_ROLES) {
    for (const font of CURATED_FONTS[role]) {
      const key = `${role}-${font.id}`;
      keys.push(key);
      const entry = EDIT_FONT_FILES[key];
      assert.ok(entry, `${key} has no entry; run node scripts/fetch-font-files.mjs --edit`);
      assert.equal(entry.file, `${key}.woff2`);
      const bytes = readFileSync(new URL(`./edit-fonts/${entry.file}`, import.meta.url));
      assert.equal(bytes.length, entry.bytes, key);
      assert.equal(createHash("sha256").update(bytes).digest("hex"), entry.sha256, key);
      assert.equal(bytes.subarray(0, 4).toString("latin1"), "wOF2", key);
    }
  }
  assert.deepEqual(Object.keys(EDIT_FONT_FILES).sort(), keys.sort());
});

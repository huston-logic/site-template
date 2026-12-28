// A client site's content snapshot is the content while only a developer can change it. This runs `npm run check:snapshot` on this
// repository inside `test:worker`, which the required `check` job runs; the rule and when it compares nothing are in scripts/check-snapshot.mjs.
import assert from "node:assert/strict";
import { test } from "node:test";
import { checkThisSite } from "../../scripts/check-snapshot.mjs";

test("this site's content snapshot may stand", () => {
  const { ok, message } = checkThisSite();
  assert.ok(ok, message);
});

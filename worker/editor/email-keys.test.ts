import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (name: string): string => readFileSync(new URL(name, import.meta.url), "utf8");

// A change, request or build number repeats from site to site, and sites may share one Resend account.
test("each of the editor's own emails has a key that starts with the Worker's name", () => {
  const keys: Record<string, RegExp[]> = {
    "./stopped-email.ts": [/`\$\{config\.workerName\}-change-/],
    "./request-email.ts": [/key = `\$\{workerName\}-request-/, /`\$\{key\}-agency`/, /`\$\{key\}-owner`/],
    "./big-email.ts": [/`\$\{workerName\}-build-/],
  };
  for (const [name, wanted] of Object.entries(keys)) {
    const text = read(name);
    assert.equal(text.match(/\bsendEmail\(/g)?.length, name === "./request-email.ts" ? 2 : 1, `${name}: a new email needs its key judged here`);
    for (const key of wanted) assert.match(text, key, name);
  }
});

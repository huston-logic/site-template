import assert from "node:assert/strict";
import { test } from "node:test";
import { withoutTakenOut } from "./edit-mode/ask/service.ts";
import type { EditStateData } from "./edit-mode/drafts.ts";

const text = (pointer: string) => ({ pointer, kind: "text" as const, label: pointer, max: 100, min: 1, required: true, value: "x" });

test("the ask is not offered the words of a list item the owner took out; other items and other blocks keep theirs", () => {
  const data = {
    page: {
      path: "/help",
      blocks: [
        { index: 0, type: "hero", fields: [text("/title")] },
        { index: 1, type: "faq", fields: [text("/heading"), text("/items/0/question"), text("/items/1/question"), text("/items/1/answer"), text("/items/10/question")] },
      ],
    },
    lists: [{ block: 1, pointer: "/items", removed: [1] }],
  } as unknown as EditStateData;
  const blocks = withoutTakenOut(data);
  assert.deepEqual(blocks[0].fields.map((f) => f.pointer), ["/title"]);
  assert.deepEqual(blocks[1].fields.map((f) => f.pointer), ["/heading", "/items/0/question", "/items/10/question"]);
});

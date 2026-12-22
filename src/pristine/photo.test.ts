import assert from "node:assert/strict";
import { test } from "node:test";
import { IMAGE_SHAPES } from "../blocks/schema.ts";
import { scaleFor, shapeRatio, tooSmall } from "./photo.ts";

test("a photo longer than the limit is scaled to it, keeping its shape; a smaller one is left alone", () => {
  assert.deepEqual(scaleFor(6000, 4000), { width: 2000, height: 1333 });
  assert.deepEqual(scaleFor(4000, 6000), { width: 1333, height: 2000 });
  assert.deepEqual(scaleFor(2001, 2001), { width: 2000, height: 2000 });
  assert.equal(scaleFor(2000, 1500), null);
  assert.equal(scaleFor(640, 480), null);
  assert.deepEqual(scaleFor(6000, 4000, 768), { width: 768, height: 512 });
  assert.deepEqual(scaleFor(10_000, 2), { width: 2000, height: 1 }, "never no pixels at all");
});

test("a photo is too small when, cropped to the slot's shape, it has fewer pixels than the slot shows", () => {
  const slot = { width: 600, height: 400 };
  assert.equal(tooSmall({ width: 600, height: 400 }, slot), false, "exactly enough");
  assert.equal(tooSmall({ width: 599, height: 400 }, slot), true);
  assert.equal(tooSmall({ width: 600, height: 399 }, slot), true);
  assert.equal(tooSmall({ width: 3000, height: 300 }, slot), true, "a wide photo loses its sides: only 450 by 300 of it shows");
  assert.equal(tooSmall({ width: 700, height: 2000 }, slot), false, "a tall photo loses its top and bottom");
  assert.equal(tooSmall({ width: 700, height: 467 }, { width: 700, height: 466.66 }), false, "a slot measured in parts of a pixel");
  assert.equal(tooSmall({ width: 10, height: 10 }, { width: 0, height: 0 }), false, "a slot that is not drawn says nothing");
});

test("every shape the site has reads as width over height", () => {
  assert.equal(shapeRatio("3:2"), 1.5);
  assert.equal(shapeRatio("1:1"), 1);
  assert.equal(shapeRatio("4:5"), 0.8);
  for (const shape of IMAGE_SHAPES) assert.ok(shapeRatio(shape) > 0, shape);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { energyOf, pickFocus } from "./focus.ts";

/** A grey picture with a checkered patch (the subject) at the given place, as RGBA pixels. */
function picture(width: number, height: number, patch?: { x: number; y: number; w: number; h: number }): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const inside = patch !== undefined && x >= patch.x && x < patch.x + patch.w && y >= patch.y && y < patch.y + patch.h;
      const value = inside ? ((x + y) % 2 === 0 ? 0 : 255) : 128;
      out.set([value, value, value, 255], (y * width + x) * 4);
    }
  }
  return out;
}
const focus = (width: number, height: number, slot: number, patch?: { x: number; y: number; w: number; h: number }) => pickFocus(energyOf(picture(width, height, patch), width, height), width / height, slot);

test("energy is a grid of edge strength per cell, none in a flat picture", () => {
  const grid = energyOf(picture(48, 48, { x: 0, y: 0, w: 4, h: 4 }), 48, 48);
  assert.equal(grid.length, 12);
  assert.ok(grid.every((row) => row.length === 12));
  assert.ok(grid[0][0] > 100);
  assert.equal(grid[11][11], 0);
  assert.ok(energyOf(picture(48, 48), 48, 48).flat().every((n) => n === 0));
  assert.equal(energyOf(picture(5, 3), 5, 3, 4).length, 4, "fewer pixels than cells is still a whole grid");
  assert.ok(energyOf(picture(5, 3), 5, 3, 4).flat().every((n) => Number.isFinite(n)));
});

test("a see-through picture is judged as it looks on white, not by the colors hidden in it", () => {
  const hidden = picture(24, 24, { x: 0, y: 0, w: 24, h: 24 });
  for (let i = 3; i < hidden.length; i += 4) hidden[i] = 0;
  assert.ok(energyOf(hidden, 24, 24).flat().every((n) => n === 0));
});

test("a tall photo in a wide slot keeps the subject at its top, middle or bottom", () => {
  assert.equal(focus(40, 80, 1.5, { x: 10, y: 0, w: 20, h: 14 }), "top");
  assert.equal(focus(40, 80, 1.5, { x: 10, y: 66, w: 20, h: 14 }), "bottom");
  assert.equal(focus(40, 80, 1.5, { x: 10, y: 33, w: 20, h: 14 }), "center");
});

test("a wide photo in a tall slot keeps the subject at its left, middle or right", () => {
  assert.equal(focus(80, 40, 0.8, { x: 66, y: 10, w: 14, h: 20 }), "right");
  assert.equal(focus(80, 40, 0.8, { x: 0, y: 10, w: 14, h: 20 }), "left");
  assert.equal(focus(80, 40, 0.8, { x: 33, y: 10, w: 14, h: 20 }), "center");
});

test("a flat picture, a hardly busier side and a photo of the slot's own shape stay in the middle", () => {
  assert.equal(focus(40, 80, 1.5), "center");
  const even = Array.from({ length: 12 }, (_, y) => Array.from({ length: 12 }, () => (y < 4 ? 10.05 : 10)));
  assert.equal(pickFocus(even, 0.5, 1.5), "center");
  assert.equal(focus(80, 40, 2.05, { x: 66, y: 10, w: 14, h: 20 }), "center", "within 5% of the slot's shape nothing is cropped worth choosing");
  assert.equal(pickFocus([], 0.5, 1.5), "center");
});

test("a face wins over the busiest part", () => {
  const busyBottom = energyOf(picture(40, 80, { x: 10, y: 66, w: 20, h: 14 }), 40, 80);
  assert.equal(pickFocus(busyBottom, 0.5, 1.5), "bottom");
  assert.equal(pickFocus(busyBottom, 0.5, 1.5, { x: 0.4, y: 0.05, w: 0.2, h: 0.1 }), "top");
  assert.equal(pickFocus(busyBottom, 0.5, 1.5, { x: 0.4, y: 0.45, w: 0.2, h: 0.1 }), "center");
  assert.equal(pickFocus([[0]], 2, 0.8, { x: 0.85, y: 0.4, w: 0.1, h: 0.2 }), "right");
});

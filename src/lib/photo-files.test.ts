import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { photoCopies } from "../site-blocks/photos.ts";
import { photoFile } from "./photo-files.ts";

const ROOT = new URL("../../", import.meta.url).pathname;

/** A lossless WebP of this size. */
function webpOf(width: number, height: number): Uint8Array {
  const bits = (width - 1) | ((height - 1) << 14);
  return Uint8Array.from([
    ...Buffer.from("RIFF"), 26, 0, 0, 0, ...Buffer.from("WEBP"), ...Buffer.from("VP8L"), 10, 0, 0, 0, 0x2f, bits & 255, (bits >> 8) & 255, (bits >> 16) & 255, (bits >> 24) & 255, 0, 0, 0, 0, 0,
  ]);
}

test("photoFile reads the size of a photo that is on the site", () => {
  assert.deepEqual(photoFile("/images/examples/jug-and-cups-card.webp", ROOT), { width: 720, height: 900 });
  const photo = photoFile("/images/examples/jug-and-cups.jpg", ROOT);
  assert.ok(photo.width > 0 && photo.height > 0);
});

test("photoFile reads an uploaded photo (always WebP) and adds the copies the site lists", () => {
  const root = mkdtempSync(join(tmpdir(), "photo-files-"));
  mkdirSync(join(root, "public/images/uploads"), { recursive: true });
  const webp = webpOf(640, 480);
  writeFileSync(join(root, "public/images/uploads/k3x9q2mz.webp"), webp);
  assert.deepEqual(photoFile("/images/uploads/k3x9q2mz.webp", root), { width: 640, height: 480 });

  const small = { src: "/images/uploads/k3x9q2mz-small.webp", width: 320, height: 240 };
  photoCopies["/images/uploads/with-copies.webp"] = { small };
  try {
    writeFileSync(join(root, "public/images/uploads/with-copies.webp"), webp);
    assert.deepEqual(photoFile("/images/uploads/with-copies.webp", root), { width: 640, height: 480, small });
  } finally {
    delete photoCopies["/images/uploads/with-copies.webp"];
  }
});

test("an uploaded photo's phone copy is its small one, with its real size; a missing or broken one is left out", () => {
  const root = mkdtempSync(join(tmpdir(), "photo-files-"));
  mkdirSync(join(root, "public/images/uploads"), { recursive: true });
  const put = (name: string, bytes: Uint8Array | string) => writeFileSync(join(root, "public/images", name), bytes);
  const photo = { width: 1600, height: 1067 };
  for (const name of ["uploads/withcopy", "uploads/nocopies", "uploads/badcopy1", "uploads/listed01", "uploads/phone001", "uploads/not-an-id", "shopfront"]) put(`${name}.webp`, webpOf(1600, 1067));
  for (const name of ["uploads/withcopy", "uploads/listed01", "uploads/phone001", "uploads/not-an-id", "shopfront"]) put(`${name}-small.webp`, webpOf(800, 534));
  put("uploads/badcopy1-small.webp", "not a picture");
  const read = (name: string) => photoFile(`/images/${name}.webp`, root);
  const beside = (name: string) => ({ src: `/images/${name}-small.webp`, width: 800, height: 534 });
  assert.deepEqual(read("uploads/withcopy"), { ...photo, small: beside("uploads/withcopy") });
  for (const name of ["uploads/nocopies", "uploads/badcopy1", "uploads/not-an-id", "shopfront"]) assert.deepEqual(read(name), photo, name);

  // The site's own list wins, and one that gives only a `phone` copy leaves `small` to the file beside the photo.
  const own = { src: "/images/uploads/listed01-640.webp", width: 640, height: 427 };
  photoCopies["/images/uploads/listed01.webp"] = { small: own };
  photoCopies["/images/uploads/phone001.webp"] = { phone: own };
  try {
    assert.deepEqual(read("uploads/listed01"), { ...photo, small: own });
    assert.deepEqual(read("uploads/phone001"), { ...photo, small: beside("uploads/phone001"), phone: own });
  } finally {
    delete photoCopies["/images/uploads/listed01.webp"];
    delete photoCopies["/images/uploads/phone001.webp"];
  }
});

test("a copy is served only when it can be this photo's: the same shape within a rounding pixel, and not wider", () => {
  const root = mkdtempSync(join(tmpdir(), "photo-files-"));
  mkdirSync(join(root, "public/images/uploads"), { recursive: true });
  const cases: [photo: [number, number], copy: [number, number], served: boolean][] = [
    [[1600, 1067], [800, 534], true],
    [[1600, 1067], [800, 533], true],
    [[900, 1600], [640, 1138], true],
    [[720, 1280], [720, 1280], true],
    [[739, 1600], [591, 1280], true],
    [[1600, 1067], [800, 600], false],
    [[1600, 1067], [800, 540], false],
    [[1067, 1600], [800, 534], false],
    [[640, 480], [800, 600], false],
  ];
  for (const [at, [photo, copy, served]] of cases.entries()) {
    const name = `/images/uploads/shape00${at}`;
    writeFileSync(join(root, `public${name}.webp`), webpOf(...photo));
    writeFileSync(join(root, `public${name}-small.webp`), webpOf(...copy));
    assert.equal(photoFile(`${name}.webp`, root).small !== undefined, served, `${photo} and ${copy}`);
  }
});

test("a missing file stops the build and names it", () => {
  assert.throws(() => photoFile("/images/uploads/not-there.webp", ROOT), /photoFile: there is no file public\/images\/uploads\/not-there\.webp/);
});

test("a file that is not a readable picture stops the build and names it", () => {
  const root = mkdtempSync(join(tmpdir(), "photo-files-"));
  mkdirSync(join(root, "public/images"), { recursive: true });
  writeFileSync(join(root, "public/images/notes.png"), "this is not a picture");
  assert.throws(() => photoFile("/images/notes.png", root), /public\/images\/notes\.png is not a JPEG, PNG or WebP picture/);
});

test("an address that is not a public file path is refused", () => {
  for (const bad of ["images/a.jpg", "/images/../secret.jpg", "/images/a.jpg?x=1", "", "/"]) {
    assert.throws(() => photoFile(bad, ROOT), /photoFile: "/, bad);
  }
});

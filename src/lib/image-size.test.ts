import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { imageSize } from "./image-size.ts";

// Small, structurally valid files of known sizes: only the parts a size reader looks at.
const be16 = (n: number): number[] => [(n >> 8) & 255, n & 255];
const be32 = (n: number): number[] => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const le32 = (n: number): number[] => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
const ascii = (s: string): number[] => [...s].map((c) => c.charCodeAt(0));

function png(width: number, height: number): Uint8Array {
  const ihdr = [...be32(width), ...be32(height), 8, 2, 0, 0, 0];
  return Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...be32(13), ...ascii("IHDR"), ...ihdr, 0, 0, 0, 0]);
}

/** A JPEG with a JFIF header, an EXIF-like APP1 segment, a DHT (marker C4, which is not a frame) and then a frame header of `marker`. */
function jpeg(width: number, height: number, marker = 0xc0): Uint8Array {
  const segment = (m: number, payload: number[]) => [0xff, m, ...be16(payload.length + 2), ...payload];
  const jfif = segment(0xe0, [...ascii("JFIF"), 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]);
  const app1 = segment(0xe1, [...ascii("Exif"), 0, 0, 1, 2, 3, 4, 5, 6, 7, 8]);
  const dht = segment(0xc4, [0, ...new Array<number>(16).fill(0), 5]);
  const frame = segment(marker, [8, ...be16(height), ...be16(width), 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
  return Uint8Array.from([0xff, 0xd8, ...jfif, ...app1, ...dht, ...frame, 0xff, 0xda, 0, 2, 0xff, 0xd9]);
}

const riff = (chunks: number[]): Uint8Array => Uint8Array.from([...ascii("RIFF"), ...le32(4 + chunks.length), ...ascii("WEBP"), ...chunks]);
const chunk = (id: string, data: number[]): number[] => [...ascii(id), ...le32(data.length), ...data, ...(data.length % 2 ? [0] : [])];

/** Lossy: a VP8 chunk with a key frame whose size is in the frame header. */
const webpLossy = (width: number, height: number, scale = 0): Uint8Array =>
  riff(chunk("VP8 ", [0x10, 0x02, 0x00, 0x9d, 0x01, 0x2a, width & 255, ((width >> 8) & 0x3f) | (scale << 6), height & 255, ((height >> 8) & 0x3f) | (scale << 6), 0, 0, 0, 0]));

/** Lossless: a VP8L chunk, a signature byte and 14 bits each of width - 1 and height - 1. */
function webpLossless(width: number, height: number): Uint8Array {
  const bits = ((width - 1) & 0x3fff) | (((height - 1) & 0x3fff) << 14);
  return riff(chunk("VP8L", [0x2f, ...le32(bits), 0, 0, 0, 0]));
}

/** Extended: a VP8X header with a 24-bit canvas size, then a (here unreadable) image chunk. */
function webpExtended(width: number, height: number): Uint8Array {
  const w = width - 1;
  const h = height - 1;
  const header = [0x10, 0, 0, 0, w & 255, (w >> 8) & 255, (w >> 16) & 255, h & 255, (h >> 8) & 255, (h >> 16) & 255];
  return riff([...chunk("VP8X", header), ...chunk("VP8 ", new Array<number>(14).fill(0))]);
}

test("a PNG's size is read from its header", () => {
  assert.deepEqual(imageSize(png(1600, 900)), { width: 1600, height: 900 });
  assert.deepEqual(imageSize(png(1, 1)), { width: 1, height: 1 });
});

test("a JPEG's size is read from its frame header, past other segments and the DHT table", () => {
  assert.deepEqual(imageSize(jpeg(1200, 800)), { width: 1200, height: 800 });
  assert.deepEqual(imageSize(jpeg(4000, 3000, 0xc2)), { width: 4000, height: 3000 }, "progressive");
  assert.deepEqual(imageSize(jpeg(65535, 3, 0xc1)), { width: 65535, height: 3 });
});

test("a WebP's size is read for the lossy, lossless and extended forms", () => {
  assert.deepEqual(imageSize(webpLossy(1600, 1200)), { width: 1600, height: 1200 });
  assert.deepEqual(imageSize(webpLossy(720, 900, 1)), { width: 720, height: 900 }, "the scale bits are not part of the size");
  assert.deepEqual(imageSize(webpLossless(1280, 853)), { width: 1280, height: 853 });
  assert.deepEqual(imageSize(webpLossless(16384, 1)), { width: 16384, height: 1 });
  assert.deepEqual(imageSize(webpExtended(5000, 3333)), { width: 5000, height: 3333 });
});

test("the real photos in public/images read at their true size", () => {
  const read = (path: string) => new Uint8Array(readFileSync(new URL(`../../public/images/examples/${path}`, import.meta.url)));
  const card = imageSize(read("jug-and-cups-card.webp"));
  assert.deepEqual(card, { width: 720, height: 900 });
  const photo = imageSize(read("jug-and-cups.jpg"));
  assert.ok(photo && photo.width > 0 && photo.height > 0, JSON.stringify(photo));
});

test("anything that is not a readable JPEG, PNG or WebP is null", () => {
  assert.equal(imageSize(new Uint8Array(0)), null);
  assert.equal(imageSize(Uint8Array.from(ascii("GIF89a....."))), null);
  assert.equal(imageSize(Uint8Array.from(ascii("<svg width='10' height='10'></svg>"))), null);
  assert.equal(imageSize(Uint8Array.from(ascii("%PDF-1.4\n"))), null);
  // Cut short.
  assert.equal(imageSize(png(10, 10).slice(0, 20)), null);
  assert.equal(imageSize(jpeg(10, 10).slice(0, 30)), null);
  assert.equal(imageSize(webpLossy(10, 10).slice(0, 24)), null);
  // A zero size is not a picture.
  assert.equal(imageSize(png(0, 5)), null);
  assert.equal(imageSize(jpeg(0, 5)), null);
  // A JPEG with no frame header at all.
  assert.equal(imageSize(Uint8Array.from([0xff, 0xd8, 0xff, 0xd9])), null);
  // A WebP with an unknown first chunk.
  assert.equal(imageSize(riff(chunk("ALPH", [1, 2, 3, 4]))), null);
});

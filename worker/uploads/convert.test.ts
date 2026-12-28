import assert from "node:assert/strict";
import test from "node:test";
import { convertPhoto } from "./convert.ts";
import { createFakeImages, imagesError } from "./fake-images.ts";
import { isCleanWebp } from "./webp-clean.ts";

const input = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]);
const KB = 1024;

test("the first attempt is used when it fits, with a 480 px JPEG preview", async () => {
  const fake = createFakeImages({ webpSizes: [100 * KB] });
  const result = await convertPhoto(fake.images, input);
  assert.ok(result.ok);
  assert.equal(result.web.length, 100 * KB);
  assert.equal(result.width, 1600);
  assert.equal(result.height, 1200);
  assert.deepEqual(fake.calls, [
    { width: 1600, height: 1600, fit: "scale-down", format: "image/webp", quality: 82 },
    { width: 480, height: 480, fit: "scale-down", format: "image/jpeg", quality: 70 },
    { width: 720, height: 900, fit: "cover", gravity: "center", format: "image/webp", quality: 78 },
    { width: 800, height: 1600, fit: "scale-down", format: "image/webp", quality: 78 },
  ]);
  assert.equal(result.preview[0], 0xff);
});

test("a 720 by 900 cover card is made beside the web file, clean, within 150 KB", async () => {
  const fake = createFakeImages({ webpSizes: [100 * KB], cardSizes: [60 * KB], exif: true });
  const result = await convertPhoto(fake.images, input);
  assert.ok(result.ok);
  assert.equal(result.card.length <= 150 * KB, true);
  assert.ok(isCleanWebp(result.card));
  assert.deepEqual(fake.calls.filter((call) => call.fit === "cover"), [{ width: 720, height: 900, fit: "cover", gravity: "center", format: "image/webp", quality: 78 }]);
});

test("the card quality ladder goes 78, 70, 62 until it fits 150 KB", async () => {
  const fake = createFakeImages({ cardSizes: [200 * KB, 160 * KB, 90 * KB] });
  const result = await convertPhoto(fake.images, input);
  assert.ok(result.ok);
  assert.equal(result.card.length, 90 * KB);
  assert.deepEqual(fake.calls.filter((call) => call.fit === "cover").map((call) => call.quality), [78, 70, 62]);
});

test("a card that never fits makes the photo too_detailed", async () => {
  const result = await convertPhoto(createFakeImages({ cardSizes: [300 * KB] }).images, input);
  assert.deepEqual(result, { ok: false, reason: "too_detailed" });
});

const smallCalls = (fake: ReturnType<typeof createFakeImages>) => fake.calls.filter((call) => call.fit === "scale-down" && call.width !== call.height).map((call) => [call.width, call.height, call.fit, call.quality]);

test("a phone copy at most 800 wide is made after the card, clean, at the first quality within 150 KB", async () => {
  const fake = createFakeImages({ smallSizes: [200 * KB, 160 * KB, 90 * KB], exif: true });
  const result = await convertPhoto(fake.images, input);
  assert.ok(result.ok);
  assert.ok(result.small && isCleanWebp(result.small));
  assert.ok(result.small.length <= 90 * KB);
  assert.deepEqual(smallCalls(fake), [[800, 1600, "scale-down", 78], [800, 1600, "scale-down", 68], [800, 1600, "scale-down", 58]]);
  const first = createFakeImages({ smallSizes: [150 * KB] });
  const fits = await convertPhoto(first.images, input);
  assert.equal(fits.ok && fits.small?.length, 150 * KB);
  assert.equal(smallCalls(first).length, 1);
});

test("no phone copy is a reason to refuse a photo: over the cap, refused, over the month's allowance or broken, the rest is as without it", async () => {
  const whole = await convertPhoto(createFakeImages().images, input);
  assert.ok(whole.ok && whole.small);
  for (const [why, options] of Object.entries({
    "every try over the cap": { smallSizes: [151 * KB] },
    "the transform throws": { smallError: imagesError(9412) },
    "the month's allowance ran out on this step": { smallError: imagesError(9422) },
    "the answer is no WebP": { smallBroken: true },
  })) {
    const result = await convertPhoto(createFakeImages(options).images, input);
    assert.deepEqual(result, { ...whole, small: null }, why);
  }
});

test("the most detailed photo gets one last, smaller try", async () => {
  const fake = createFakeImages({ smallSizes: [300 * KB, 200 * KB, 160 * KB, 120 * KB] });
  const result = await convertPhoto(fake.images, input);
  assert.equal(result.ok && result.small?.length, 120 * KB);
  assert.deepEqual(smallCalls(fake)[3], [640, 1600, "scale-down", 58]);
  const narrow = createFakeImages({ info: { format: "image/jpeg", width: 1200, height: 4000 }, webpSizes: [300 * KB], smallSizes: [200 * KB] });
  const without = await convertPhoto(narrow.images, input);
  assert.ok(without.ok && without.small === null);
  assert.deepEqual(smallCalls(narrow).map((call) => [call[0], call[3]]), [[480, 78], [480, 68], [480, 58]], "never the same try twice");
});

test("a web file at most 800 wide and 150 KB is small enough for a phone; a wider or a heavier one gets its copy, never larger than itself", async () => {
  const LIGHT = [150 * KB];
  const HEAVY = [151 * KB];
  // A detailed 9:16 photo falls to the 1280 rung: 720 wide, and up to 450 KB.
  const FALLS = [500 * KB, 500 * KB, 400 * KB];
  for (const [width, height, webpSizes, asked] of [
    [800, 600, LIGHT, null],
    [400, 300, LIGHT, null],
    [2000, 4000, LIGHT, null],
    [801, 600, LIGHT, [800, 1600]],
    [2000, 4000, HEAVY, [800, 1600]],
    [1848, 4000, HEAVY, [739, 1600]],
    [2160, 3840, FALLS, [720, 1280]],
  ] as const) {
    const fake = createFakeImages({ info: { format: "image/jpeg", width, height }, webpSizes: [...webpSizes] });
    const result = await convertPhoto(fake.images, input);
    assert.ok(result.ok);
    assert.equal(result.small !== null, asked !== null, `${width} by ${height}`);
    assert.deepEqual(smallCalls(fake).map((call) => call.slice(0, 2)), asked === null ? [] : [asked], `${width} by ${height}`);
  }
});

test("the ladder picks the second attempt when the first is too big", async () => {
  const fake = createFakeImages({ webpSizes: [460 * KB, 300 * KB] });
  const result = await convertPhoto(fake.images, input);
  assert.ok(result.ok);
  assert.equal(result.web.length, 300 * KB);
  assert.equal(fake.calls[1].quality, 75);
  assert.equal(fake.calls[1].width, 1600);
});

test("smaller photos keep their size; later rungs report the smaller size", async () => {
  const small = await convertPhoto(createFakeImages({ info: { format: "image/png", width: 800, height: 600 } }).images, input);
  assert.ok(small.ok);
  assert.deepEqual([small.width, small.height], [800, 600]);
  const ladder = await convertPhoto(createFakeImages({ webpSizes: [500 * KB, 500 * KB, 200 * KB] }).images, input);
  assert.ok(ladder.ok);
  assert.deepEqual([ladder.width, ladder.height], [1280, 960]);
});

test("every rung too big is too_detailed", async () => {
  const fake = createFakeImages({ webpSizes: [500 * KB] });
  assert.deepEqual(await convertPhoto(fake.images, input), { ok: false, reason: "too_detailed" });
  assert.deepEqual(fake.calls.map((call) => [call.width, call.quality]), [[1600, 82], [1600, 75], [1280, 72], [1280, 60]]);
});

test("EXIF and XMP in the binding's output are removed", async () => {
  const result = await convertPhoto(createFakeImages({ exif: true, webpSizes: [50 * KB] }).images, input);
  assert.ok(result.ok);
  assert.equal(isCleanWebp(result.web), true);
  assert.doesNotMatch(new TextDecoder("latin1").decode(result.web), /EXIF|GPS-SECRET/);
});

test("svg and binding errors are not_image; error 9422 is quota", async () => {
  assert.deepEqual(await convertPhoto(createFakeImages({ info: { format: "image/svg+xml", width: 1, height: 1 } }).images, input), { ok: false, reason: "not_image" });
  assert.deepEqual(await convertPhoto(createFakeImages({ infoError: imagesError(9412) }).images, input), { ok: false, reason: "not_image" });
  assert.deepEqual(await convertPhoto(createFakeImages({ outputError: imagesError(9422) }).images, input), { ok: false, reason: "quota" });
  assert.deepEqual(await convertPhoto(createFakeImages({ infoError: new Error("ERROR 9422: limit") }).images, input), { ok: false, reason: "quota" });
});

test("a WebP the binding returns broken is damaged", async () => {
  const fake = createFakeImages({ webpSizes: [100 * KB] });
  const broken = {
    ...fake.images,
    input: () => ({
      transform: () => ({ output: async () => ({ image: () => new Blob([new Uint8Array(20)]).stream() }) }),
    }),
  } as unknown as ImagesBinding;
  assert.deepEqual(await convertPhoto(broken, input), { ok: false, reason: "damaged" });
});

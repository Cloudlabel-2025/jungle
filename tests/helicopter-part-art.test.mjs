import test from "node:test";
import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";
import { helicopterPartArt } from "../lib/helicopter-part-art.js";
import { helicopterPart } from "../lib/helicopter-repair.js";

test("32 distinct generated helicopter images are transparent, optimized game assets", async () => {
  assert.equal(helicopterPartArt.length, 32);
  assert.equal(new Set(helicopterPartArt.map((part) => part.src)).size, 32);
  const manifest = JSON.parse(
    await readFile("public/images/helicopter-parts/manifest.json", "utf8"),
  );
  assert.equal(manifest.length, 32);
  for (const part of helicopterPartArt) {
    const path = resolve("public", part.src.slice(1));
    const metadata = await sharp(path).metadata(),
      stats = await sharp(path).stats();
    assert.equal(metadata.width, 512, part.id);
    assert.equal(metadata.height, 512, part.id);
    assert.equal(metadata.format, "webp", part.id);
    assert.equal(metadata.hasAlpha, true, part.id);
    assert.equal(stats.channels[3].min, 0, part.id);
    assert.equal(stats.channels[3].max, 255, part.id);
  }
});
test("all current helicopter rewards map to actual artwork without changing the number of levels", async () => {
  for (const [trail, count] of [
    ["academy", 10],
    ["legacy", 5],
  ])
    for (let level = 1; level <= count; level++) {
      const reward = helicopterPart(level, trail);
      assert.ok(reward.image, `${trail} ${level}`);
      await access(resolve("public", reward.image.slice(1)));
    }
});

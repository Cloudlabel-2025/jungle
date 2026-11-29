import test from "node:test";
import assert from "node:assert/strict";
import {
  defaultAvatar,
  validateAvatar,
  avatarOptions,
  avatarImage,
} from "../lib/avatar.js";
import { stickerSvg } from "../lib/avatar-stickers.js";
import { sculptAvatar } from "../lib/avatar-sculpt.js";
import { disposeExplorer } from "../lib/camp-explorer-3d.js";
import { facialHairStyles } from "../lib/avatar-facial-hair.js";
import {
  avatarHistory,
  editAvatarHistory,
  moveAvatarHistory,
} from "../lib/avatar-history.js";
import { analyseAvatarPhoto } from "../lib/avatar-photo-analysis.js";
import { models } from "../lib/db.js";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";

test("the shipped hair model is the pinned on-device segmentation asset", async () => {
  const model = await readFile(
    new URL(
      "../public/models/selfie_multiclass_256x256.tflite",
      import.meta.url,
    ),
  );
  assert.equal(model.length, 16371837);
  assert.equal(model.toString("ascii", 4, 8), "TFL3");
  assert.equal(
    createHash("sha256").update(model).digest("hex"),
    "c6748b1253a99067ef71f7e26ca71096cd449baefa8f101900ea23016507e0e0",
  );
});

test("older saved avatars gain editable beard settings without changing their selected look", async () => {
  const old = { ...defaultAvatar(), hairColor: "#79533a", facialHair: "beard" };
  delete old.facialHairColor;
  delete old.beardLength;
  delete old.beardDensity;
  const upgraded = validateAvatar(old);
  assert.equal(upgraded.facialHairColor, old.hairColor);
  assert.equal(upgraded.beardLength, 1);
  assert.equal(upgraded.beardDensity, 1);
  for (const [key, value] of Object.entries(old))
    assert.equal(upgraded[key], value);
  const user = new models.User({
    _id: "avatar-compat",
    name: "Explorer",
    role: "GAMER",
    email: "avatar@test.invalid",
    avatar: old,
  });
  await user.validate();
  assert.equal(user.avatar.facialHairColor, old.hairColor);
  for (const invalid of [
    { beardLength: 8 },
    { beardDensity: 0 },
    { facialHairColor: '"/><script>' },
    { photo: "private photo" },
  ])
    assert.throws(() => validateAvatar({ ...defaultAvatar(), ...invalid }));
});

test("all facial-hair styles render across narrow, wide and long faces without mutating saved settings", () => {
  assert.equal(facialHairStyles.length, 16);
  const shapes = [
    { faceWidth: 0.84, faceLength: 1.12, jaw: 0.8 },
    { faceWidth: 1.16, faceLength: 0.88, jaw: 1.18 },
    { faceWidth: 1, faceLength: 1, jaw: 1 },
  ];
  for (const shape of shapes)
    for (const facialHair of avatarOptions.facialHair) {
      const avatar = validateAvatar({
          ...defaultAvatar(),
          ...shape,
          facialHair,
          facialHairColor: "#79533a",
        }),
        before = structuredClone(avatar);
      for (const mood of ["ready", "celebrate", "sad"]) {
        const svg = stickerSvg(avatar, { mood });
        assert.ok(!/undefined|NaN|Infinity/.test(svg));
        if (facialHair !== "none") {
          assert.ok(svg.includes(`data-facial-hair="${facialHair}"`));
          assert.ok(svg.includes("#79533a"));
        }
      }
      assert.ok(!decodeURIComponent(avatarImage(avatar)).includes("undefined"));
      const rig = sculptAvatar(avatar, { detail: false });
      rig.root.traverse((node) => {
        if (node.geometry?.attributes?.position)
          for (const value of node.geometry.attributes.position.array)
            assert.ok(Number.isFinite(value));
      });
      disposeExplorer(rig);
      assert.deepEqual(avatar, before);
    }
});

test("avatar undo/redo restores edits, clears abandoned redo and bounds transient history", () => {
  let history = avatarHistory(defaultAvatar());
  const initial = history.present;
  history = editAvatarHistory(history, (a) => ({ ...a, skin: "#653d2c" }));
  history = editAvatarHistory(history, (a) => ({ ...a, facialHair: "goatee" }));
  history = moveAvatarHistory(history, "undo");
  assert.equal(history.present.facialHair, "none");
  assert.equal(history.present.skin, "#653d2c");
  history = moveAvatarHistory(history, "redo");
  assert.equal(history.present.facialHair, "goatee");
  history = moveAvatarHistory(history, "undo");
  history = editAvatarHistory(history, (a) => ({ ...a, hair: "afro" }));
  assert.equal(history.future.length, 0);
  assert.equal(initial.skin, defaultAvatar().skin);
  for (let i = 0; i < 50; i++)
    history = editAvatarHistory(history, (a) => ({
      ...a,
      beardLength: 0.65 + i * 0.01,
    }));
  assert.equal(history.past.length, 30);
});

function photo({
  long = false,
  cropped = false,
  noHair = false,
  beard = false,
} = {}) {
  const width = 128,
    height = 128,
    categories = new Uint8Array(width * height),
    rgba = new Uint8ClampedArray(width * height * 4),
    confidence = new Float32Array(width * height).fill(0.99);
  const points = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
  points[234] = { x: 0.3, y: 0.5 };
  points[454] = { x: 0.7, y: 0.5 };
  points[10] = { x: 0.5, y: 0.3 };
  points[152] = { x: 0.5, y: 0.8 };
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x,
        nx = x / width,
        ny = y / height;
      let rgb = [200, 220, 240];
      if (nx > 0.3 && nx < 0.7 && ny > 0.3 && ny < 0.8) {
        categories[i] = 3;
        rgb = [174, 117, 79];
        if (beard && ny > 0.62) rgb = [33, 25, 22];
      }
      if (
        !noHair &&
        ((nx > 0.25 && nx < 0.75 && ny > (cropped ? 0 : 0.16) && ny < 0.3) ||
          (long &&
            ((nx > 0.25 && nx < 0.3) || (nx > 0.7 && nx < 0.75)) &&
            ny > 0.3 &&
            ny < 0.98))
      ) {
        categories[i] = 1;
        rgb = [33, 25, 22];
      }
      rgba.set([...rgb, 255], i * 4);
    }
  return {
    width,
    height,
    categories,
    rgba,
    hairConfidence: confidence,
    faceConfidence: confidence,
    points,
  };
}
test("photo suggestions use segmented skin and hair, offer alternatives and keep ambiguous features manual", () => {
  const short = analyseAvatarPhoto(photo());
  assert.equal(short.features.skin, "#ae754f");
  assert.equal(short.features.hairColor, "#211916");
  assert.ok(short.suggestions.hair.includes(short.features.hair));
  assert.equal(short.features.facialHair, undefined);
  const long = analyseAvatarPhoto(photo({ long: true }));
  assert.equal(long.features.hair, "long");
  assert.equal(long.suggestions.hair.length, 3);
  const missing = analyseAvatarPhoto(photo({ noHair: true }));
  assert.equal(missing.features.hair, undefined);
  assert.ok(missing.notes.length);
  const facial = analyseAvatarPhoto(photo({ beard: true }));
  assert.equal(facial.features.facialHair, "shortBoxed");
  assert.equal(facial.features.facialHairColor, "#211916");
  const cropped = analyseAvatarPhoto(photo({ cropped: true }));
  assert.equal(cropped.features.hair, undefined);
  assert.ok(cropped.suggestions.hair.length);
  assert.deepEqual(
    Object.keys(short),
    ["features", "suggestions", "notes"],
    "no photo, mask or landmarks are retained in the result",
  );
});

const median = (values) =>
  values.length
    ? values.sort((a, b) => a - b)[Math.floor(values.length / 2)]
    : null;
const light = (rgb) => rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
const hex = (rgb) =>
  "#" + rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const color = (values) => [0, 1, 2].map((c) => median(values.map((v) => v[c])));

// Shape-based suggestions, not identification. Raw pixels and masks never leave this call.
export function analyseAvatarPhoto({
  width,
  height,
  rgba,
  categories,
  hairConfidence,
  faceConfidence,
  points,
}) {
  const left = Math.min(points[234].x, points[454].x),
    right = Math.max(points[234].x, points[454].x),
    top = points[10].y,
    bottom = points[152].y;
  const fw = right - left,
    fh = bottom - top,
    cx = (left + right) / 2;
  const skin = [],
    hair = [],
    locations = [];
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x,
        nx = x / width,
        ny = y / height;
      if (
        nx < left - fw * 0.6 ||
        nx > right + fw * 0.6 ||
        ny < top - fh * 0.8 ||
        ny > bottom + fh * 0.7
      )
        continue;
      const pixel = [rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]];
      if (
        categories[i] === 3 &&
        (!faceConfidence || faceConfidence[i] > 0.75) &&
        nx > left + fw * 0.12 &&
        nx < right - fw * 0.12 &&
        ny > top + fh * 0.35 &&
        ny < top + fh * 0.78 &&
        !(ny > top + fh * 0.58 && Math.abs(nx - cx) < fw * 0.2)
      )
        skin.push(pixel);
      if (
        categories[i] === 1 &&
        (!hairConfidence || hairConfidence[i] > 0.75) &&
        categories[i - 1] === 1 &&
        categories[i + 1] === 1 &&
        categories[i - width] === 1 &&
        categories[i + width] === 1
      ) {
        hair.push(pixel);
        locations.push([nx, ny]);
      }
    }
  const features = {},
    notes = [],
    suggestions = { hair: [], facialHair: [] };
  if (skin.length >= 24) {
    const tone = color(skin),
      luminance = light(tone);
    if (luminance > 12 && luminance < 249) features.skin = hex(tone);
    else
      notes.push(
        "Lighting made skin matching uncertain. Choose a skin tone below.",
      );
  } else
    notes.push(
      "Skin tone was partly hidden. You can adjust the suggested tone below.",
    );
  if (hair.length >= Math.max(32, width * height * 0.0015)) {
    const tint = color(hair);
    const { minX, maxX, minY, maxY } = locations.reduce(
      (b, [x, y]) => ({
        minX: Math.min(b.minX, x),
        maxX: Math.max(b.maxX, x),
        minY: Math.min(b.minY, y),
        maxY: Math.max(b.maxY, y),
      }),
      { minX: 1, maxX: 0, minY: 1, maxY: 0 },
    );
    const length = (maxY - top) / fh,
      volume = (maxX - minX) / fw,
      heightRatio = (top - minY) / fh;
    const spread = median(hair.map((p) => Math.abs(light(p) - light(tint))));
    const candidates =
      length > 1.15
        ? ["long", "wavy", "butterfly"]
        : length > 0.8
          ? ["bob", "wolf", "shag"]
          : heightRatio < 0.4 && length < 0.42 && volume < 1.28
            ? ["crop", "fade", "buzz"]
            : volume > 1.35 && heightRatio > 0.3
              ? ["afro", "curls", "doublePuffs"]
              : heightRatio > 0.34
                ? ["quiff", "curls", "swept"]
                : spread > 23
                  ? ["curls", "wavy", "crop"]
                  : ["swept", "crop", "sidePart"];
    const cropped = minY < 0.025 || minX < 0.02 || maxX > 0.98;
    suggestions.hair = candidates;
    if (!cropped) features.hair = candidates[0];
    else
      notes.push(
        "Some hair is outside the photo. Compare the suggested styles below.",
      );
    features.hairColor = hex(tint);
    // Facial hair needs clear lower-face contrast with skin; otherwise keep the player's choice.
    if (features.skin) {
      const skinLight = light(color(skin)),
        hairLight = light(tint);
      const zones = { lip: [0, 0], chin: [0, 0] };
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
          const nx = x / width,
            ny = y / height,
            dx = Math.abs(nx - cx) / fw,
            fy = (ny - top) / fh;
          const zone =
            fy > 0.64 && fy < 0.72 && dx < 0.22
              ? "lip"
              : fy > 0.81 && fy < 0.96 && dx < 0.33
                ? "chin"
                : null;
          if (!zone) continue;
          const i = y * width + x;
          if (![1, 3].includes(categories[i])) continue;
          const luminance = light([
            rgba[i * 4],
            rgba[i * 4 + 1],
            rgba[i * 4 + 2],
          ]);
          zones[zone][1]++;
          if (
            skinLight - luminance > Math.max(22, skinLight * 0.24) &&
            Math.abs(luminance - hairLight) < Math.max(40, skinLight * 0.3)
          )
            zones[zone][0]++;
        }
      const ratio = (key) =>
        zones[key][1] > 12 ? zones[key][0] / zones[key][1] : 0;
      if (ratio("chin") > 0.6 && ratio("lip") > 0.45) {
        features.facialHair = "shortBoxed";
        suggestions.facialHair = ["shortBoxed", "beard", "heavyStubble"];
      } else if (ratio("lip") > 0.65 && ratio("chin") < 0.2) {
        features.facialHair = "moustache";
        suggestions.facialHair = ["moustache", "pencil", "handlebar"];
      }
      if (features.facialHair) features.facialHairColor = hex(tint);
    }
  } else
    notes.push(
      "Hair wasn’t clear enough to match. Choose a hairstyle manually.",
    );
  return { features, suggestions, notes };
}

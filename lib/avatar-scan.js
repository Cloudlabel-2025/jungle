import { featuresFromLandmarks } from "./avatar.js";
import { analyseAvatarPhoto } from "./avatar-photo-analysis.js";

export async function scanAvatar(canvas, { onProgress = () => {} } = {}) {
  // Lazy loading keeps the game and manual wardrobe free of the vision runtime.
  onProgress("Reading your face shape…");
  const { FaceLandmarker, FilesetResolver, ImageSegmenter } =
    await import("@mediapipe/tasks-vision");
  const vision = await FilesetResolver.forVisionTasks("/vendor/face/wasm");
  const detector = await FaceLandmarker.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath: "/models/face_landmarker.task",
      delegate: "CPU",
    },
    runningMode: "IMAGE",
    numFaces: 2,
  });
  try {
    const faces = detector.detect(canvas).faceLandmarks;
    const shape = featuresFromLandmarks(faces, canvas.width, canvas.height);
    const points = faces[0],
      ctx = canvas.getContext("2d", { willReadFrequently: true });
    function sample(indices) {
      const colors = indices.flatMap((i) => {
        const p = points[i],
          x = Math.round(p.x * canvas.width),
          y = Math.round(p.y * canvas.height);
        const pixels = ctx.getImageData(
          Math.max(0, x - 3),
          Math.max(0, y - 3),
          7,
          7,
        ).data;
        return Array.from({ length: 49 }, (_, n) => [
          pixels[n * 4],
          pixels[n * 4 + 1],
          pixels[n * 4 + 2],
        ]);
      });
      return [0, 1, 2].map(
        (c) =>
          colors.map((v) => v[c]).sort((a, b) => a - b)[
            Math.floor(colors.length / 2)
          ],
      );
    }
    const skin = sample([50, 280, 101, 330]);
    const luminance = skin[0] * 0.2126 + skin[1] * 0.7152 + skin[2] * 0.0722;
    if (luminance < 12 || luminance > 249)
      throw new Error(
        "The lighting hides facial detail. Try soft, even light and scan again.",
      );
    const hex = (rgb) =>
      "#" + rgb.map((v) => v.toString(16).padStart(2, "0")).join("");
    const features = { ...shape, skin: hex(skin) };
    onProgress("Matching skin tone and hair…");
    await new Promise((resolve) => setTimeout(resolve, 0));
    let segmenter, scaled;
    try {
      segmenter = await ImageSegmenter.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: "/models/selfie_multiclass_256x256.tflite",
          delegate: "CPU",
        },
        runningMode: "IMAGE",
        outputCategoryMask: true,
        outputConfidenceMasks: true,
      });
      let analysis;
      segmenter.segment(canvas, (result) => {
        const mask = result.categoryMask;
        if (!mask) throw Error("Hair mask unavailable.");
        scaled = document.createElement("canvas");
        scaled.width = mask.width;
        scaled.height = mask.height;
        const context = scaled.getContext("2d", { willReadFrequently: true });
        context.drawImage(canvas, 0, 0, mask.width, mask.height);
        analysis = analyseAvatarPhoto({
          width: mask.width,
          height: mask.height,
          rgba: context.getImageData(0, 0, mask.width, mask.height).data,
          categories: mask.getAsUint8Array(),
          hairConfidence: result.confidenceMasks?.[1]?.getAsFloat32Array(),
          faceConfidence: result.confidenceMasks?.[3]?.getAsFloat32Array(),
          points,
        });
      });
      return {
        features: { ...features, ...analysis.features },
        suggestions: analysis.suggestions,
        notes: analysis.notes,
      };
    } catch {
      return {
        features,
        suggestions: { hair: [], facialHair: [] },
        notes: [
          "Hair matching is unavailable. Face shape and skin tone are ready; choose your hair below.",
        ],
      };
    } finally {
      segmenter?.close();
      if (scaled) scaled.width = scaled.height = 0;
    }
  } finally {
    detector.close();
  }
}

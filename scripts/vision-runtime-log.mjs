// Kept self-contained: prepare embeds this function in each local WASM loader.
export function visionRuntimeError(...messages) {
  if (
    messages.length === 1 &&
    typeof messages[0] === "string" &&
    messages[0].trim() ===
      "INFO: Created TensorFlow Lite XNNPACK delegate for CPU."
  ) {
    console.info(...messages);
  } else {
    console.error(...messages);
  }
}

export function patchVisionRuntimeLog(source) {
  const original = "var err = console.error.bind(console);";
  if (!source.includes(original)) {
    throw new Error(
      "The vision WASM logger changed. Update its local log adapter before bundling.",
    );
  }
  return source.replace(
    original,
    `var err = ${visionRuntimeError.toString()};`,
  );
}

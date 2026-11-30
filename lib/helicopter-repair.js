import { helicopterPartImage } from "./helicopter-part-art.js";
const academyParts = [
  [
    "landing-gear",
    "Landing skids",
    "Restore a stable base for the helicopter.",
  ],
  ["airframe", "Airframe", "Rebuild the cabin's supporting frame."],
  ["canopy", "Cockpit canopy", "Protect the crew inside the cockpit."],
  ["controls", "Flight controls", "Reconnect the pilot's controls."],
  ["fuel", "Fuel system", "Restore the fuel supply."],
  ["engine", "Engine", "Bring power back to the helicopter."],
  ["transmission", "Transmission", "Connect engine power to the rotor."],
  ["main-rotor", "Main rotor", "Restore the helicopter's lifting assembly."],
  ["tail-rotor", "Tail rotor", "Restore directional stability."],
  [
    "avionics",
    "Avionics & navigation",
    "Complete the instruments and navigation system.",
  ],
];
const legacyParts = [
  [
    "airframe-kit",
    "Airframe & landing gear",
    "Rebuild the cabin, canopy and landing skids.",
  ],
  [
    "power-kit",
    "Engine & fuel assembly",
    "Restore the engine and fuel supply.",
  ],
  ["rotor-kit", "Main rotor & transmission", "Reconnect the lifting assembly."],
  ["tail-kit", "Tail rotor", "Restore directional stability."],
  [
    "flight-kit",
    "Flight controls & avionics",
    "Complete the controls and navigation instruments.",
  ],
];
export function helicopterPart(number, trail = "academy") {
  const part = (trail === "legacy" ? legacyParts : academyParts)[number - 1];
  return part
    ? {
        id: part[0],
        name: part[1],
        description: part[2],
        levelNumber: number,
        image: helicopterPartImage(part[0]),
      }
    : null;
}
export function helicopterRepairProgress(levels = [], trail = "academy") {
  const total = trail === "legacy" ? 5 : 10;
  const parts = Array.from({ length: total }, (_, index) => {
    const number = index + 1;
    const level = levels.find(
      (row) => row.number === number && row.kind !== "PROJECT",
    );
    return {
      ...helicopterPart(number, trail),
      levelNumber: number,
      levelId: level?._id,
      earned: level?.state === "CLEARED",
      locked: !level || level.state === "LOCKED" || level.canOpen === false,
    };
  });
  const recovered = parts.filter((part) => part.earned).length;
  return {
    parts,
    recovered,
    earned: recovered,
    total,
    ready: recovered === total,
    next: parts.find((part) => !part.earned) || null,
  };
}

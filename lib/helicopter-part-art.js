// Individually generated transparent artwork. Kept separate from progression rules.
export const helicopterPartArt = [
  {
    id: "landing-skids",
    name: "Landing Skids",
    src: "/images/helicopter-parts/landing-skids.webp",
  },
  {
    id: "airframe",
    name: "Airframe",
    src: "/images/helicopter-parts/airframe.webp",
  },
  {
    id: "cockpit-canopy",
    name: "Cockpit Canopy",
    src: "/images/helicopter-parts/cockpit-canopy.webp",
  },
  {
    id: "cyclic-controls",
    name: "Cyclic Controls",
    src: "/images/helicopter-parts/cyclic-controls.webp",
  },
  {
    id: "fuel-tank",
    name: "Fuel Tank",
    src: "/images/helicopter-parts/fuel-tank.webp",
  },
  {
    id: "turboshaft-engine",
    name: "Turboshaft Engine",
    src: "/images/helicopter-parts/turboshaft-engine.webp",
  },
  {
    id: "transmission-gearbox",
    name: "Transmission Gearbox",
    src: "/images/helicopter-parts/transmission-gearbox.webp",
  },
  {
    id: "main-rotor",
    name: "Main Rotor",
    src: "/images/helicopter-parts/main-rotor.webp",
  },
  {
    id: "tail-rotor",
    name: "Tail Rotor",
    src: "/images/helicopter-parts/tail-rotor.webp",
  },
  {
    id: "avionics-panel",
    name: "Avionics Panel",
    src: "/images/helicopter-parts/avionics-panel.webp",
  },
  {
    id: "rotor-hub",
    name: "Rotor Hub",
    src: "/images/helicopter-parts/rotor-hub.webp",
  },
  {
    id: "swashplate",
    name: "Swashplate",
    src: "/images/helicopter-parts/swashplate.webp",
  },
  {
    id: "pitch-link",
    name: "Pitch Link",
    src: "/images/helicopter-parts/pitch-link.webp",
  },
  {
    id: "rotor-mast",
    name: "Rotor Mast",
    src: "/images/helicopter-parts/rotor-mast.webp",
  },
  {
    id: "tail-boom",
    name: "Tail Boom",
    src: "/images/helicopter-parts/tail-boom.webp",
  },
  {
    id: "tail-drive-shaft",
    name: "Tail Drive Shaft",
    src: "/images/helicopter-parts/tail-drive-shaft.webp",
  },
  {
    id: "tail-gearbox",
    name: "Tail Gearbox",
    src: "/images/helicopter-parts/tail-gearbox.webp",
  },
  {
    id: "hydraulic-pump",
    name: "Hydraulic Pump",
    src: "/images/helicopter-parts/hydraulic-pump.webp",
  },
  {
    id: "hydraulic-reservoir",
    name: "Hydraulic Reservoir",
    src: "/images/helicopter-parts/hydraulic-reservoir.webp",
  },
  {
    id: "servo-actuator",
    name: "Servo Actuator",
    src: "/images/helicopter-parts/servo-actuator.webp",
  },
  {
    id: "fuel-pump",
    name: "Fuel Pump",
    src: "/images/helicopter-parts/fuel-pump.webp",
  },
  {
    id: "fuel-filter",
    name: "Fuel Filter",
    src: "/images/helicopter-parts/fuel-filter.webp",
  },
  {
    id: "fuel-valve",
    name: "Fuel Valve",
    src: "/images/helicopter-parts/fuel-valve.webp",
  },
  {
    id: "oil-cooler",
    name: "Oil Cooler",
    src: "/images/helicopter-parts/oil-cooler.webp",
  },
  {
    id: "starter-generator",
    name: "Starter Generator",
    src: "/images/helicopter-parts/starter-generator.webp",
  },
  {
    id: "battery",
    name: "Battery",
    src: "/images/helicopter-parts/battery.webp",
  },
  {
    id: "wiring-harness",
    name: "Wiring Harness",
    src: "/images/helicopter-parts/wiring-harness.webp",
  },
  {
    id: "radio-unit",
    name: "Radio Unit",
    src: "/images/helicopter-parts/radio-unit.webp",
  },
  {
    id: "navigation-antenna",
    name: "Navigation Antenna",
    src: "/images/helicopter-parts/navigation-antenna.webp",
  },
  {
    id: "pilot-seat",
    name: "Pilot Seat",
    src: "/images/helicopter-parts/pilot-seat.webp",
  },
  {
    id: "cabin-door",
    name: "Cabin Door",
    src: "/images/helicopter-parts/cabin-door.webp",
  },
  {
    id: "exhaust-assembly",
    name: "Exhaust Assembly",
    src: "/images/helicopter-parts/exhaust-assembly.webp",
  },
];
const rewardArt = {
  "landing-gear": "landing-skids",
  airframe: "airframe",
  canopy: "cockpit-canopy",
  controls: "cyclic-controls",
  fuel: "fuel-tank",
  engine: "turboshaft-engine",
  transmission: "transmission-gearbox",
  "main-rotor": "main-rotor",
  "tail-rotor": "tail-rotor",
  avionics: "avionics-panel",
  "airframe-kit": "airframe",
  "power-kit": "turboshaft-engine",
  "rotor-kit": "main-rotor",
  "tail-kit": "tail-rotor",
  "flight-kit": "avionics-panel",
};
export function helicopterPartImage(partId) {
  return (
    helicopterPartArt.find((item) => item.id === (rewardArt[partId] || partId))
      ?.src || null
  );
}

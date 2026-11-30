"use client";
import { useState } from "react";
import { Check, LockKeyhole, Cog } from "lucide-react";
import { helicopterPartArt } from "@/lib/helicopter-part-art.js";
const assemblyForPart = {
  "landing-gear": "airframe-kit",
  airframe: "airframe-kit",
  canopy: "airframe-kit",
  controls: "flight-kit",
  fuel: "power-kit",
  engine: "power-kit",
  transmission: "rotor-kit",
  "main-rotor": "rotor-kit",
  "tail-rotor": "tail-kit",
  avionics: "flight-kit",
};

export default function HelicopterRepairBay({ progress, onLevel }) {
  const [catalogueOpen, setCatalogueOpen] = useState(false);
  const has = (id) =>
    progress.parts.some((part) => part.id === id && part.earned);
  const fitted = (id) => has(id) || has(assemblyForPart[id]);
  const part = (id) => ({
    className: fitted(id) ? "is-fitted" : "is-missing",
    "data-part": id,
  });
  return (
    <section
      className={`helicopter-repair-bay${progress.ready ? " is-repaired" : ""}`}
      aria-label="Helicopter repair bay"
    >
      <header>
        <span className="eyebrow">HELICOPTER / REPAIR BAY</span>
        <h3>
          {progress.ready
            ? "Your helicopter is repaired"
            : "Recover parts. Rebuild your way home."}
        </h3>
        <p>
          Complete a team level to recover its helicopter part. Each recovered
          part is fitted automatically.
        </p>
      </header>
      <div className="helicopter-blueprint">
        <svg
          viewBox="0 0 560 260"
          role="img"
          aria-label={`Helicopter repair: ${progress.earned} of ${progress.total} parts fitted`}
        >
          <g {...part("airframe")}>
            <path d="M153 116 Q158 80 205 80 H272 Q322 83 347 129 L359 158 Q339 183 279 183 H192 Q153 181 145 153Z" />
            <path d="M346 128 480 87 485 105 357 161Z" />
          </g>
          <g {...part("landing-gear")}>
            <path d="M173 207H350l23-10M204 182l-7 25m111-25 12 25M161 206l-11-7" />
          </g>
          <g {...part("canopy")}>
            <path d="M269 91q39 5 66 49h-66Zm-15 0v49h-55l6-49Z" />
          </g>
          <g {...part("controls")}>
            <path d="m290 164 3-15 15-5m-24 21h28m-82-12v14h25" />
          </g>
          <g {...part("fuel")}>
            <rect x="167" y="146" width="26" height="26" rx="4" />
            <path d="M173 146v-8h11v8m10 11h10" />
          </g>
          <g {...part("engine")}>
            <rect x="205" y="57" width="62" height="23" rx="7" />
            <path d="M215 64h40m-40 8h40" />
          </g>
          <g {...part("transmission")}>
            <path d="M236 56V36m-13 0h26m-7 43v12" />
            <circle cx="236" cy="48" r="7" />
          </g>
          <g {...part("main-rotor")}>
            <path d="M68 28h359v9H68ZM236 28l-28-10h-91m119 19 28 10h91" />
          </g>
          <g {...part("tail-rotor")}>
            <circle cx="483" cy="98" r="23" />
            <path d="m465 80 36 36m-36 0 36-36m-18 18v-36" />
          </g>
          <g {...part("avionics")}>
            <path d="m315 98 10-23 8 7m-118 34h28m-14-12v24" />
            <circle cx="229" cy="116" r="8" />
          </g>
        </svg>
        <strong>
          {progress.earned} / {progress.total} parts recovered & fitted
        </strong>
        <progress
          max={progress.total}
          value={progress.earned}
          aria-label="Helicopter parts fitted"
        />
      </div>
      {!progress.ready && (
        <p className="helicopter-next-part">
          <Cog size={18} />
          <span>
            Next recovery: <strong>{progress.next.name}</strong> · Level{" "}
            {progress.next.levelNumber}
          </span>
        </p>
      )}
      <ol className="helicopter-parts">
        {progress.parts.map((item) => (
          <li key={item.id} className={item.earned ? "is-earned" : ""}>
            <span className="helicopter-part-art">
              {item.image && (
                <img
                  src={item.image}
                  alt={item.name}
                  width={80}
                  height={80}
                  loading="lazy"
                  decoding="async"
                />
              )}
              <span className="helicopter-part-icon">
                {item.earned ? (
                  <Check size={20} />
                ) : item.locked ? (
                  <LockKeyhole size={19} />
                ) : (
                  <Cog size={19} />
                )}
              </span>
            </span>
            <div>
              <small>LEVEL {item.levelNumber}</small>
              <strong>{item.name}</strong>
              <span>
                {item.earned ? "Recovered & fitted" : item.description}
              </span>
            </div>
            {!item.earned && !item.locked && onLevel && (
              <button className="btn" onClick={() => onLevel(item.levelId)}>
                Open level
              </button>
            )}
          </li>
        ))}
      </ol>
      <details
        className="helicopter-art-catalogue"
        onToggle={(event) => setCatalogueOpen(event.currentTarget.open)}
      >
        <summary>
          <Cog size={18} aria-hidden="true" />
          Workshop parts reference · {helicopterPartArt.length} illustrations
        </summary>
        {catalogueOpen && (
          <div className="helicopter-art-grid">
            {helicopterPartArt.map((item) => (
              <figure key={item.id}>
                <img
                  src={item.src}
                  alt={item.name}
                  width={128}
                  height={128}
                  loading="lazy"
                  decoding="async"
                />
                <figcaption>{item.name}</figcaption>
              </figure>
            ))}
          </div>
        )}
      </details>
      {progress.ready && (
        <p className="callout">
          Every required part is fitted. Your crew has rebuilt the helicopter.
          Project certification still follows the existing CC/MC assessment
          process.
        </p>
      )}
    </section>
  );
}

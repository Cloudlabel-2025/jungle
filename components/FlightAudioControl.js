"use client";
import { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX, SlidersHorizontal } from "lucide-react";
import { collegeStorageKey } from "@/lib/college-fetch.js";
import { audioPreferences, gameAudio } from "@/lib/game-audio.js";

export default function FlightAudioControl({ playerId }) {
  const [prefs, setPrefs] = useState(() => audioPreferences()),
    [open, setOpen] = useState(false),
    [unavailable, setUnavailable] = useState(false);
  const root = useRef(null),
    key = collegeStorageKey(`vow:flight-audio:v1:${playerId}`);
  useEffect(() => {
    let saved;
    try {
      saved = JSON.parse(localStorage.getItem(key));
    } catch {}
    const next = audioPreferences(saved);
    setPrefs(next);
    gameAudio.configure(next);
    const visibility = () => gameAudio.visibility(document.hidden);
    const unlock = () => {
      if (!document.hidden) void gameAudio.unlock();
    };
    document.addEventListener("visibilitychange", visibility);
    document.addEventListener("pointerdown", unlock, { passive: true });
    document.addEventListener("keydown", unlock);
    visibility();
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      document.removeEventListener("pointerdown", unlock);
      document.removeEventListener("keydown", unlock);
      gameAudio.dispose();
    };
  }, [key]);
  useEffect(() => {
    if (!open) return;
    const outside = (event) => {
      if (!root.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
        root.current?.querySelector("[data-audio-settings]")?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  async function change(patch) {
    const next = audioPreferences({ ...prefs, ...patch });
    setPrefs(next);
    gameAudio.configure(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {}
    if (!next.muted) {
      const enabled = await gameAudio.unlock();
      setUnavailable(!enabled);
      if (enabled && prefs.muted) gameAudio.cue("arrival", "kiko");
    }
  }
  return (
    <div className="flight-audio-control" ref={root} data-no-game-sound>
      <button
        type="button"
        className="icon-btn"
        aria-label={prefs.muted ? "Enable game sound" : "Mute game sound"}
        aria-pressed={!prefs.muted}
        title={prefs.muted ? "Enable game sound" : "Mute game sound"}
        onClick={() => change({ muted: !prefs.muted })}
      >
        {prefs.muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
      </button>
      <button
        type="button"
        className="icon-btn flight-audio-settings"
        data-audio-settings
        aria-label="Game sound settings"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <SlidersHorizontal size={15} />
      </button>
      {open && (
        <section
          className="flight-audio-panel"
          aria-label="Game sound settings"
        >
          <strong>Flight audio</strong>
          <p>Original sounds · your preferences</p>
          <label>
            Volume <output>{Math.round(prefs.volume * 100)}%</output>
            <input
              type="range"
              min="0"
              max="100"
              value={Math.round(prefs.volume * 100)}
              onChange={(event) =>
                change({ volume: Number(event.target.value) / 100 })
              }
            />
          </label>
          {[
            ["effects", "Actions & helicopter"],
            ["kiko", "Kiko reactions"],
            ["ambience", "Quiet ambient tones"],
          ].map(([name, label]) => (
            <label key={name} className="flight-audio-option">
              <span>{label}</span>
              <input
                type="checkbox"
                checked={prefs[name]}
                onChange={(event) => change({ [name]: event.target.checked })}
              />
            </label>
          ))}
          <small>
            {unavailable
              ? "Sound could not start. Try the speaker again."
              : prefs.muted
                ? "Sound is muted. Use the speaker to enable it."
                : "Kiko makes short sounds at meaningful moments."}
          </small>
        </section>
      )}
    </div>
  );
}

"use client";
import { useEffect, useRef, useState } from "react";
import { Plus, Save, Pencil, MapPinned } from "lucide-react";
import { Panel, Modal } from "./ui";
import ExpeditionTrail from "./ExpeditionTrail";
import LevelEmblem from "./LevelEmblem";
import LevelManager from "./LevelManager";
import WorkspaceSelect from "./WorkspaceSelect";
import { playerMapLevels } from "@/lib/player-map-levels.js";
import {
  defaultMapPoint,
  missionMapPoint,
  missionMapWidth,
  MAP_MAX_X,
} from "@/lib/mission-map.js";

export default function MapDesigner({ data, act }) {
  const [track, setTrack] = useState("academy");
  const [positions, setPositions] = useState(data.mapLayout?.positions || {});
  const [revision, setRevision] = useState(data.mapLayout?.revision || 0);
  const [dirty, setDirty] = useState(false),
    [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState(null);
  const [workshop, setWorkshop] = useState(null);
  const [horizontalInput, setHorizontalInput] = useState(null);
  const canvas = useRef(null),
    dragging = useRef(null);
  const levels = playerMapLevels(data, { includeDrafts: true, track });
  const allowedIds = new Set(
    [
      ...playerMapLevels(data, { includeDrafts: true, track: "academy" }),
      ...playerMapLevels(data, { includeDrafts: true, track: "legacy" }),
    ].map((l) => l._id),
  );
  const missions = levels.filter((level) => level.kind === "PROJECT");
  const active = levels.find((l) => l._id === selected) || levels[0];
  const index = levels.findIndex((l) => l._id === active._id);
  const point = positions[active._id] || defaultMapPoint(index, active);
  const width = missionMapWidth(levels, positions);
  useEffect(() => {
    if (!dirty) {
      setPositions(data.mapLayout?.positions || {});
      setRevision(data.mapLayout?.revision || 0);
    }
  }, [data.mapLayout?.revision, dirty]);
  function place(id, x, y) {
    setPositions((old) => ({
      ...old,
      [id]: {
        x: Math.round(Math.max(100, Math.min(MAP_MAX_X, x))),
        y: Math.round(Math.max(0, Math.min(100, y)) * 10) / 10,
      },
    }));
    setDirty(true);
  }
  async function save() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await act(
        "map/layout",
        {
          revision,
          positions: {
            ...Object.fromEntries(
              Object.entries(positions).filter(([id]) => allowedIds.has(id)),
            ),
            ...Object.fromEntries(
              levels.map((l, i) => [
                l._id,
                positions[l._id] || defaultMapPoint(i, l),
              ]),
            ),
          },
        },
        "Map layout published. Players will see the updated marker positions.",
      );
      if (result) {
        setRevision(result.revision);
        setDirty(false);
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel
      title="Player map designer"
      kicker="CENTRE COMMAND / MISSION PLACEMENT"
    >
      <div className="map-designer">
        <WorkspaceSelect
          label="Map trail"
          value={track}
          options={[
            { value: "academy", label: "Full-stack expedition · 10 levels" },
            {
              value: "legacy",
              label: "Existing weekly expedition · 5 sprints",
            },
          ]}
          onChange={(value) => {
            setTrack(value);
            setSelected(null);
            setHorizontalInput(null);
          }}
        />
        <div className="map-designer-toolbar">
          <p>
            Arrange the same ten full-stack levels players see on the Phase 2
            map. Existing sprints keep their own saved positions and progress.
            Drag a marker or use arrow keys to position it.
          </p>
          <div className="button-row">
            {track === "legacy" && (
              <button
                className="btn"
                disabled={busy}
                onClick={() => setWorkshop({ create: true })}
              >
                <Plus size={17} /> Create mission
              </button>
            )}
            <button
              className="btn"
              disabled={busy || !dirty}
              onClick={() => {
                setPositions(data.mapLayout?.positions || {});
                setRevision(data.mapLayout?.revision || 0);
                setHorizontalInput(null);
                setDirty(false);
              }}
            >
              Reload saved layout
            </button>
            <button
              className="btn primary"
              onClick={save}
              disabled={busy || !dirty}
            >
              <Save size={17} />
              {busy ? "Publishing…" : "Publish map layout"}
            </button>
          </div>
        </div>
        <div
          className="map-designer-scroll"
          aria-label="Scrollable map placement canvas"
        >
          <div
            ref={canvas}
            className="mission-map-world map-designer-canvas"
            style={{ width: `${width}px` }}
          >
            {track === "academy" && (
              <ExpeditionTrail
                levels={levels}
                positions={positions}
                width={width}
                height={500}
              />
            )}
            <span className="map-designer-safe-area">
              Player header and map title
            </span>
            {levels.map((l, i) => {
              const p = missionMapPoint(l, positions, i, 500);
              return (
                <button
                  key={l._id}
                  type="button"
                  disabled={busy}
                  className={`map-designer-marker ${l._id === active._id ? "selected" : ""}`}
                  style={{ left: `${p.x}px`, top: `${p.y}px` }}
                  aria-label={`Place ${l.name}`}
                  aria-pressed={l._id === active._id}
                  onClick={() => setSelected(l._id)}
                  onKeyDown={(e) => {
                    if (
                      ![
                        "ArrowLeft",
                        "ArrowRight",
                        "ArrowUp",
                        "ArrowDown",
                      ].includes(e.key)
                    )
                      return;
                    e.preventDefault();
                    setSelected(l._id);
                    const old = positions[l._id] || defaultMapPoint(i, l);
                    place(
                      l._id,
                      old.x +
                        (e.key === "ArrowRight"
                          ? 10
                          : e.key === "ArrowLeft"
                            ? -10
                            : 0),
                      old.y +
                        (e.key === "ArrowDown"
                          ? 2
                          : e.key === "ArrowUp"
                            ? -2
                            : 0),
                    );
                  }}
                  onPointerDown={(e) => {
                    if (e.button !== 0 || busy) return;
                    e.preventDefault();
                    e.currentTarget.focus();
                    setSelected(l._id);
                    const rect = canvas.current.getBoundingClientRect();
                    dragging.current = {
                      id: l._id,
                      x: e.clientX - rect.left - p.x,
                      y: e.clientY - rect.top - p.y,
                    };
                    e.currentTarget.setPointerCapture(e.pointerId);
                  }}
                  onPointerMove={(e) => {
                    if (dragging.current?.id !== l._id || !canvas.current)
                      return;
                    const rect = canvas.current.getBoundingClientRect();
                    place(
                      l._id,
                      e.clientX - rect.left - dragging.current.x,
                      ((e.clientY - rect.top - dragging.current.y - 220) /
                        140) *
                        100,
                    );
                  }}
                  onPointerUp={() => {
                    dragging.current = null;
                  }}
                  onPointerCancel={() => {
                    dragging.current = null;
                  }}
                >
                  <LevelEmblem level={l} />
                  <strong>
                    {l.kind === "SPRINT"
                      ? `Level ${l.number} · `
                      : "Custom mission · "}
                    {l.name}
                  </strong>
                  {l.privateDraft && <small>Private draft</small>}
                </button>
              );
            })}
            <span className="map-designer-controls-area">Player controls</span>
          </div>
        </div>
        <div className="map-designer-properties">
          <WorkspaceSelect
            label="Selected level"
            disabled={busy}
            value={active._id}
            onChange={setSelected}
            options={levels.map((level) => ({
              value: level._id,
              label: `${level.kind === "SPRINT" ? `Level ${level.number}` : "Custom mission"} · ${level.name}${level.privateDraft ? " · Draft" : ""}`,
            }))}
          />
          <label>
            Horizontal position
            <input
              type="number"
              min="100"
              max={MAP_MAX_X}
              step="10"
              disabled={busy}
              value={horizontalInput ?? point.x}
              onChange={(e) => {
                setHorizontalInput(e.target.value);
                setDirty(true);
              }}
              onBlur={(e) => {
                const value = e.currentTarget.valueAsNumber;
                if (
                  Number.isFinite(value) &&
                  value >= 100 &&
                  value <= MAP_MAX_X &&
                  value !== point.x
                )
                  place(active._id, value, point.y);
                setHorizontalInput(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  e.currentTarget.blur();
                }
              }}
            />
          </label>
          <label>
            Vertical position
            <input
              type="range"
              disabled={busy}
              min="0"
              max="100"
              value={point.y}
              onChange={(e) =>
                place(active._id, point.x, Number(e.target.value))
              }
            />
            <small>{point.y}% of the playable area</small>
          </label>
          {active.mapMission && (
            <button
              className="btn"
              onClick={() => setWorkshop({ level: active })}
            >
              <Pencil size={16} /> Edit mission
            </button>
          )}
        </div>
        <p className="muted">
          <MapPinned size={15} />{" "}
          {dirty
            ? "Unpublished placement changes."
            : `Published layout · revision ${revision}.`}{" "}
          Moving a marker does not change task order or completion requirements.
          New missions stay private until their task assignments are previewed
          and published.
        </p>
        <details className="map-designer-library">
          <summary>Mission library and private drafts</summary>
          {missions.length ? (
            missions.map((l) => (
              <button
                key={l._id}
                className="btn"
                onClick={() => setWorkshop({ level: l })}
              >
                {l.name}
                {l.privateDraft ? " · Draft" : " · Published"}
              </button>
            ))
          ) : (
            <p>
              No custom missions yet. Create one with a brief, acceptance
              criteria and player tasks.
            </p>
          )}
        </details>
      </div>
      {workshop && (
        <Modal
          title={workshop.create ? "Create map mission" : "Edit map mission"}
          close={() => setWorkshop(null)}
          wide
        >
          <LevelManager
            data={data}
            act={act}
            mapMode
            autoCreate={workshop.create}
            initialLevel={workshop.level}
            onPublished={() => setWorkshop(null)}
          />
        </Modal>
      )}
    </Panel>
  );
}

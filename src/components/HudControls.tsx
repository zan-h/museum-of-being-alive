import type { ReactNode } from 'react';
import { ArrowLeft, Camera, Check, Compass, Plus, RefreshCw, SlidersHorizontal, Sparkles } from 'lucide-react';
import { MEDIUMS, type MediumId, type MediumMeta, type MediumParams } from '../types';
import type { StageTelemetry } from './CanvasStage';

interface HudControlsProps {
  activeMedium: MediumMeta;
  onSelectMedium: (id: MediumId) => void;
  params: MediumParams;
  onChangeParams: (next: MediumParams) => void;
  onResetParams: () => void;
  onResetCamera: () => void;
  onResetSimulation: () => void;
  onSnapshot: () => void;
  snapshotFlash: boolean;
  telemetry: StageTelemetry;
  onSwitchToHallway: () => void;
  exhibitTitle: string;
  editingArtifactLabel: string | null;
  onSaveToExhibit: () => void;
  children?: ReactNode;
}

const GROUP_A = MEDIUMS.filter((m) => m.group === 'A');
const GROUP_B = MEDIUMS.filter((m) => m.group === 'B');

export function HudControls({
  activeMedium,
  onSelectMedium,
  params,
  onChangeParams,
  onResetParams,
  onResetCamera,
  onResetSimulation,
  onSnapshot,
  snapshotFlash,
  telemetry,
  onSwitchToHallway,
  exhibitTitle,
  editingArtifactLabel,
  onSaveToExhibit,
  children,
}: HudControlsProps) {
  const setParam = <K extends keyof MediumParams>(key: K, val: MediumParams[K]) => {
    onChangeParams({ ...params, [key]: val });
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between gap-3 px-4 py-3.5">
      {/* TOP BAR: Museum Wordmark + Grouped 10-Medium Switcher */}
      <header className="pointer-events-none shrink-0 w-full">
        <div className="pointer-events-auto mx-auto max-w-[1440px] bg-black/78 backdrop-blur-md border border-white/15">
          {/* Upper title & telemetry strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-b border-white/12">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-[11px] font-medium tracking-[0.26em] uppercase text-white">
                THE MUSEUM OF BEING ALIVE
              </span>

              {/* Primary Mode Switcher */}
              <div className="flex items-center border border-white/20">
                <button
                  type="button"
                  onClick={onSwitchToHallway}
                  className="flex items-center gap-1 px-2.5 py-1 text-[9px] tracking-[0.18em] uppercase text-white/65 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3 h-3" />
                  <span>EXHIBITS // HALLWAY</span>
                </button>
                <button
                  type="button"
                  className="px-2.5 py-1 text-[9px] tracking-[0.18em] uppercase bg-white text-black font-medium cursor-default"
                >
                  SPECIMEN LAB
                </button>
              </div>

              <button
                type="button"
                onClick={onSaveToExhibit}
                className="flex items-center gap-1.5 px-2.5 py-1 text-[9px] tracking-[0.16em] uppercase border border-white/45 bg-white/[0.08] text-white hover:bg-white hover:text-black transition-colors cursor-pointer"
                title={
                  editingArtifactLabel
                    ? `Update ${editingArtifactLabel} in ${exhibitTitle} and return to Hallway`
                    : `Place this 3D specimen on a new plinth inside ${exhibitTitle}`
                }
              >
                {editingArtifactLabel ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                <span>
                  {editingArtifactLabel
                    ? `SAVE TO ${exhibitTitle} (${editingArtifactLabel})`
                    : `ADD TO ${exhibitTitle}`}
                </span>
              </button>
            </div>

            <div className="flex items-center gap-3 text-[10px] tracking-[0.14em] text-white/50">
              <span>
                <strong className="text-white/85 font-normal">{telemetry.fps}</strong> FPS
              </span>
              <span className="text-white/20">·</span>
              <span className="hidden md:inline">
                GEO <strong className="text-white/80 font-normal">{telemetry.geometries}</strong>
              </span>
              <span className="hidden md:inline text-white/20">·</span>
              <span className="hidden md:inline">
                TEX <strong className="text-white/80 font-normal">{telemetry.textures}</strong>
              </span>
              <span className="hidden xl:inline text-white/20">·</span>
              <span className="hidden xl:inline text-white/40">
                DRAG ORBIT · KEYS 1–0
              </span>
            </div>
          </div>

          {/* Grouped Medium Switcher Tabs (Group A & Group B) */}
          <div className="grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-white/12">
            {/* Group A */}
            <div className="flex flex-col">
              <div className="px-3 py-1 text-[9px] tracking-[0.2em] uppercase text-white/40 border-b border-white/10 flex items-center justify-between">
                <span>GROUP A // LO-FI 3D SPECIMENS &amp; LUCID MEMORY</span>
                <span className="text-white/30">01—05</span>
              </div>
              <div className="grid grid-cols-5 divide-x divide-white/10">
                {GROUP_A.map((m) => {
                  const active = m.id === activeMedium.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onSelectMedium(m.id)}
                      title={`${m.index} — ${m.name}`}
                      className={`px-2 py-2 text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-white text-black'
                          : 'text-white/65 hover:text-white hover:bg-white/[0.06]'
                      }`}
                    >
                      <div
                        className={`text-[9px] tracking-[0.16em] ${
                          active ? 'text-black/65 font-semibold' : 'text-white/35'
                        }`}
                      >
                        {m.index}
                      </div>
                      <div className="text-[10px] tracking-[0.04em] truncate mt-0.5 font-medium">
                        {m.shortName}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Group B */}
            <div className="flex flex-col">
              <div className="px-3 py-1 text-[9px] tracking-[0.2em] uppercase text-white/40 border-b border-white/10 flex items-center justify-between">
                <span>GROUP B // ART-HOUSE GENERATIVE CODE SHADERS</span>
                <span className="text-white/30">06—10</span>
              </div>
              <div className="grid grid-cols-5 divide-x divide-white/10">
                {GROUP_B.map((m) => {
                  const active = m.id === activeMedium.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onSelectMedium(m.id)}
                      title={`${m.index} — ${m.name}`}
                      className={`px-2 py-2 text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-white text-black'
                          : 'text-white/65 hover:text-white hover:bg-white/[0.06]'
                      }`}
                    >
                      <div
                        className={`text-[9px] tracking-[0.16em] ${
                          active ? 'text-black/65 font-semibold' : 'text-white/35'
                        }`}
                      >
                        {m.index}
                      </div>
                      <div className="text-[10px] tracking-[0.04em] truncate mt-0.5 font-medium">
                        {m.shortName}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* MIDDLE FLEX ROW: Left Source Plate & Right Archival Placard (Guaranteed zero overlap at every viewport width) */}
      <div className="pointer-events-none flex-1 min-h-0 flex items-start justify-between gap-4 mx-auto w-full max-w-[1440px]">
        {children}
      </div>

      {/* BOTTOM FLOATING PARAMETER CONTROL BAR */}
      <footer className="pointer-events-none shrink-0 w-full">
        <div className="pointer-events-auto mx-auto max-w-[1160px] bg-black/78 backdrop-blur-md border border-white/15">
          {/* Active medium micro-header & contextual action buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-1.5 border-b border-white/12">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[10px] tracking-[0.16em] text-white/90 font-medium">
                {activeMedium.index} // {activeMedium.name.toUpperCase()}
              </span>
              <span className="hidden md:inline text-[9px] tracking-[0.14em] text-white/40 truncate">
                — {activeMedium.mediumTag}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {activeMedium.hasAsciiToggle && (
                <button
                  type="button"
                  onClick={() => setParam('asciiMode', !params.asciiMode)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 text-[9px] tracking-[0.16em] uppercase border transition-colors cursor-pointer ${
                    params.asciiMode
                      ? 'border-white bg-white text-black font-medium'
                      : 'border-white/25 text-white/75 hover:border-white/60 hover:text-white'
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                  <span>GLYPH MATRIX: {params.asciiMode ? 'ON' : 'OFF'}</span>
                </button>
              )}

              {activeMedium.hasResetSim && (
                <button
                  type="button"
                  onClick={onResetSimulation}
                  className="flex items-center gap-1 px-2 py-1 text-[9px] tracking-[0.15em] uppercase border border-white/20 text-white/70 hover:border-white/60 hover:text-white transition-colors cursor-pointer"
                  title="Re-seed GPU FBO simulation"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>RE-SEED</span>
                </button>
              )}

              <button
                type="button"
                onClick={onResetCamera}
                className="flex items-center gap-1 px-2 py-1 text-[9px] tracking-[0.15em] uppercase border border-white/20 text-white/70 hover:border-white/60 hover:text-white transition-colors cursor-pointer"
                title="Reset Orbit Camera to Head-On View"
              >
                <Compass className="w-3 h-3" />
                <span className="hidden sm:inline">HEAD-ON</span>
              </button>

              <button
                type="button"
                onClick={onResetParams}
                className="flex items-center gap-1 px-2 py-1 text-[9px] tracking-[0.15em] uppercase border border-white/20 text-white/70 hover:border-white/60 hover:text-white transition-colors cursor-pointer"
                title="Reset Parameters to Default"
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span className="hidden sm:inline">DEFAULTS</span>
              </button>

              <button
                type="button"
                onClick={onSnapshot}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-[9px] tracking-[0.16em] uppercase border transition-all cursor-pointer ${
                  snapshotFlash
                    ? 'border-white bg-white text-black'
                    : 'border-white/40 bg-white/[0.06] text-white hover:bg-white hover:text-black'
                }`}
                title="Export High-Res PNG with Archival HUD Overlay"
              >
                <Camera className="w-3 h-3" />
                <span>{snapshotFlash ? 'EXPORTED PNG' : 'SNAPSHOT PNG'}</span>
              </button>
            </div>
          </div>

          {/* 4 Universal Sliders */}
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-white/12">
            {(
              [
                {
                  key: 'lucidity',
                  label: 'LUCIDITY / FOCUS',
                  hint: activeMedium.paramHints.lucidity,
                },
                {
                  key: 'depth',
                  label: 'DEPTH / DISPLACEMENT',
                  hint: activeMedium.paramHints.depth,
                },
                {
                  key: 'mist',
                  label: 'MEMORY MIST / PERSISTENCE',
                  hint: activeMedium.paramHints.mist,
                },
                {
                  key: 'drift',
                  label: 'DRIFT SPEED',
                  hint: activeMedium.paramHints.drift,
                },
              ] as const
            ).map((ctrl) => {
              const value = params[ctrl.key];
              return (
                <label key={ctrl.key} className="block px-3.5 py-2.5 select-none">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[9px] tracking-[0.16em] uppercase text-white/80">
                      {ctrl.label}
                    </span>
                    <span className="text-[10px] tabular-nums text-white/95 font-medium">
                      {value.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={value}
                    onChange={(e) => setParam(ctrl.key, parseFloat(e.target.value))}
                    className="gallery-slider mt-1"
                  />
                  <div className="text-[8.5px] tracking-[0.06em] text-white/38 truncate -mt-0.5">
                    {ctrl.hint}
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      </footer>
    </div>
  );
}

import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Compass,
  ImagePlus,
  Layers,
  Plus,
  Share2,
  Sliders,
  Upload,
} from 'lucide-react';
import { MEDIUMS, type MediumId } from '../types';
import type { ExhibitManifest } from '../exhibits/types';
import type { StageTelemetry } from './CanvasStage';

interface HallwayHudProps {
  exhibits: ExhibitManifest[];
  activeExhibit: ExhibitManifest;
  activeArtifactIdx: number | null;
  atExit: boolean;
  progress: number;
  meters: number;
  telemetry: StageTelemetry;
  onSwitchToLab: () => void;
  onSelectExhibit: (exhibitId: string) => void;
  onJumpToArtifact: (index: number) => void;
  onJumpToEntrance: () => void;
  onJumpToExit: () => void;
  onInspectArtifactInLab: (index: number) => void;
  onCycleArtifactMedium: (index: number, nextMediumId: MediumId) => void;
  onTriggerSwapArtifactPhoto: (index: number) => void;
  onStartNewArtifactInLab: () => void;
  onOpenShareModal: () => void;
  onTriggerImportExhibit: () => void;
}

export function HallwayHud({
  exhibits,
  activeExhibit,
  activeArtifactIdx,
  atExit,
  progress,
  meters,
  telemetry,
  onSwitchToLab,
  onSelectExhibit,
  onJumpToArtifact,
  onJumpToEntrance,
  onJumpToExit,
  onInspectArtifactInLab,
  onCycleArtifactMedium,
  onTriggerSwapArtifactPhoto,
  onStartNewArtifactInLab,
  onOpenShareModal,
  onTriggerImportExhibit,
}: HallwayHudProps) {
  const focusedArtifact =
    activeArtifactIdx !== null ? activeExhibit.artifacts[activeArtifactIdx] ?? null : null;
  const focusedMedium = focusedArtifact
    ? MEDIUMS.find((m) => m.id === focusedArtifact.mediumId) ?? MEDIUMS[0]
    : null;

  const stepMedium = (delta: number) => {
    if (activeArtifactIdx === null || !focusedArtifact) return;
    const curIdx = MEDIUMS.findIndex((m) => m.id === focusedArtifact.mediumId);
    const nextIdx = (curIdx + delta + MEDIUMS.length) % MEDIUMS.length;
    onCycleArtifactMedium(activeArtifactIdx, MEDIUMS[nextIdx].id);
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between gap-3 px-4 py-3.5">
      {/* TOP BAR: Museum Identity, Mode Switcher & Exhibit Wing Selector */}
      <header className="pointer-events-none shrink-0 w-full">
        <div className="pointer-events-auto mx-auto max-w-[1440px] bg-black/78 backdrop-blur-md border border-white/15">
          {/* Upper strip: Wordmark + Mode Switch + Actions + Telemetry */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-b border-white/12">
            <div className="flex items-center gap-3">
              <a href="/#museum" className="text-[11px] font-medium tracking-[0.26em] uppercase text-white hover:underline">
                ← THE MUSEUM OF BEING ALIVE
              </a>

              {/* Primary Mode Switcher */}
              <div className="flex items-center border border-white/20">
                <button
                  type="button"
                  className="px-2.5 py-1 text-[9px] tracking-[0.18em] uppercase bg-white text-black font-medium cursor-default"
                >
                  EXHIBITS // HALLWAY
                </button>
                <button
                  type="button"
                  onClick={onSwitchToLab}
                  className="px-2.5 py-1 text-[9px] tracking-[0.18em] uppercase text-white/65 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
                >
                  SPECIMEN LAB
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="hidden lg:flex items-center gap-2.5 text-[10px] tracking-[0.14em] text-white/45 mr-2">
                <span>
                  <strong className="text-white/85 font-normal">{telemetry.fps}</strong> FPS
                </span>
                <span className="text-white/20">·</span>
                <span>
                  <strong className="text-white/85 font-normal">{meters.toFixed(1)}M</strong> DEPTH
                </span>
                <span className="text-white/20">·</span>
                <span>SCROLL / W-S WALK · DRAG LOOK</span>
              </div>

              <button
                type="button"
                onClick={onStartNewArtifactInLab}
                className="flex items-center gap-1.5 px-2.5 py-1 text-[9px] tracking-[0.16em] uppercase border border-white/25 text-white/80 hover:border-white hover:text-white transition-colors cursor-pointer"
                title="Develop a new 3D specimen in the Lab and place it in this hallway"
              >
                <Plus className="w-3 h-3" />
                <span>ADD ARTIFACT</span>
              </button>

              <button
                type="button"
                onClick={onOpenShareModal}
                className="flex items-center gap-1.5 px-2.5 py-1 text-[9px] tracking-[0.16em] uppercase border border-white/45 bg-white/[0.08] text-white hover:bg-white hover:text-black transition-colors cursor-pointer"
                title="Share link, download .exhibit.json, or export 4:5 exhibition poster"
              >
                <Share2 className="w-3 h-3" />
                <span>SHARE / EXPORT</span>
              </button>
            </div>
          </div>

          {/* Lower strip: Exhibit Picker Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[9px] tracking-[0.2em] uppercase text-white/38 mr-1">
                SELECT EXHIBIT:
              </span>
              {exhibits.map((ex, idx) => {
                const active = ex.id === activeExhibit.id;
                return (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => onSelectExhibit(ex.id)}
                    className={`px-2.5 py-1 text-[9.5px] tracking-[0.14em] uppercase border transition-colors cursor-pointer ${
                      active
                        ? 'bg-white text-black border-white font-medium'
                        : 'border-white/15 text-white/65 hover:text-white hover:border-white/45'
                    }`}
                  >
                    <span className={active ? 'text-black/60 mr-1.5' : 'text-white/35 mr-1.5'}>
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    {ex.title}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={onTriggerImportExhibit}
                className="flex items-center gap-1 px-2 py-1 text-[9px] tracking-[0.14em] uppercase border border-dashed border-white/25 text-white/55 hover:text-white hover:border-white/55 transition-colors cursor-pointer"
                title="Load a shared .exhibit.json manifest into the 3D hallway"
              >
                <Upload className="w-3 h-3" />
                <span>IMPORT .JSON</span>
              </button>
            </div>

            <div className="hidden md:flex items-center gap-2 text-[9.5px] tracking-[0.15em] uppercase text-white/45">
              <span>{activeExhibit.wingCode}</span>
              <span className="text-white/20">//</span>
              <span className="text-white/70">{activeExhibit.subtitle}</span>
              <span className="text-white/20">·</span>
              <span>{activeExhibit.artifacts.length} ARTIFACTS</span>
            </div>
          </div>
        </div>
      </header>

      {/* MIDDLE ROW: Entrance Curatorial Intro (Left) & Proximity Artifact Placard / Exit Card (Right) */}
      <div className="pointer-events-none flex-1 min-h-0 flex items-start justify-between gap-4 mx-auto w-full max-w-[1440px]">
        {/* Left: Entrance Exhibit Statement Card (fades cleanly once walking deeper into wing) */}
        <div className="pointer-events-auto">
          {activeArtifactIdx === null && !atExit && (
            <div className="w-[295px] max-w-[82vw] bg-black/78 backdrop-blur-md border border-white/15 p-4 text-white">
              <div className="flex items-center justify-between text-[9px] tracking-[0.2em] uppercase text-white/45">
                <span>{activeExhibit.wingCode}</span>
                <span>{activeExhibit.year}</span>
              </div>
              <h1 className="text-[17px] tracking-[0.18em] uppercase text-white font-medium mt-2">
                {activeExhibit.title}
              </h1>
              <div className="text-[9.5px] tracking-[0.16em] uppercase text-white/55 mt-0.5">
                {activeExhibit.subtitle}
              </div>
              <p
                className="mt-3 text-[13.5px] leading-relaxed text-white/75 italic"
                style={{ fontFamily: 'var(--font-serif)' }}
              >
                “{activeExhibit.statement}”
              </p>
              <div className="mt-3.5 pt-3 border-t border-white/12 flex items-center justify-between gap-2">
                <span className="text-[8.5px] tracking-[0.14em] uppercase text-white/40">
                  {activeExhibit.curator}
                </span>
                <button
                  type="button"
                  onClick={() => onJumpToArtifact(0)}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 text-[9px] tracking-[0.16em] uppercase bg-white text-black font-medium hover:bg-white/90 transition-colors cursor-pointer"
                >
                  <span>ENTER WING</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right: Active Proximity Artifact Placard OR Exit Threshold Share Card */}
        <div className="pointer-events-auto flex flex-col items-end">
          {focusedArtifact && focusedMedium && activeArtifactIdx !== null && (
            <aside className="w-[318px] max-w-[86vw] bg-black/82 backdrop-blur-md border border-white/18 text-white shadow-2xl">
              {/* Header */}
              <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-white/12">
                <div className="flex items-center gap-2">
                  <span
                    className="w-1.5 h-1.5"
                    style={{ backgroundColor: activeExhibit.architecture.accentColor || '#ffffff' }}
                  />
                  <span className="text-[9.5px] tracking-[0.2em] uppercase text-white/75">
                    {focusedArtifact.chapterLabel} // {focusedArtifact.placard.specimenNumber}
                  </span>
                </div>
                <span className="text-[9px] tracking-[0.14em] text-white/40">
                  {activeArtifactIdx + 1}/{activeExhibit.artifacts.length}
                </span>
              </div>

              <div className="p-3.5 space-y-3">
                <div>
                  <h2 className="text-[14px] tracking-[0.14em] uppercase text-white font-medium">
                    {focusedArtifact.placard.title}
                  </h2>
                  <div className="text-[9px] tracking-[0.12em] text-white/45 mt-1">
                    {focusedArtifact.placard.date} · {focusedArtifact.placard.coordinates}
                  </div>
                </div>

                <p
                  className="text-[13.5px] leading-relaxed text-white/80 italic border-l border-white/20 pl-3"
                  style={{ fontFamily: 'var(--font-serif)' }}
                >
                  “{focusedArtifact.placard.reflection}”
                </p>

                {/* Live Medium Switcher right on the Plinth */}
                <div className="border border-white/12 bg-white/[0.03] px-2.5 py-2">
                  <div className="flex items-center justify-between text-[8.5px] tracking-[0.18em] uppercase text-white/45">
                    <span className="flex items-center gap-1">
                      <Layers className="w-3 h-3" />
                      LIVE 3D MEDIUM ON PLINTH
                    </span>
                    <span>{focusedMedium.index}/10</span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => stepMedium(-1)}
                      className="p-1 border border-white/15 text-white/70 hover:text-white hover:border-white/50 cursor-pointer"
                      title="Previous WebGL Medium"
                    >
                      <ChevronLeft className="w-3 h-3" />
                    </button>
                    <div className="text-center min-w-0">
                      <div className="text-[10px] tracking-[0.1em] uppercase text-white truncate font-medium">
                        {focusedMedium.shortName}
                      </div>
                      <div className="text-[8px] tracking-[0.1em] text-white/40 truncate">
                        {focusedMedium.mediumTag}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => stepMedium(1)}
                      className="p-1 border border-white/15 text-white/70 hover:text-white hover:border-white/50 cursor-pointer"
                      title="Next WebGL Medium"
                    >
                      <ChevronRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Artifact Actions */}
                <div className="grid grid-cols-1 gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onInspectArtifactInLab(activeArtifactIdx)}
                    className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-[9.5px] tracking-[0.16em] uppercase bg-white text-black hover:bg-white/90 transition-colors cursor-pointer font-medium"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span>INSPECT &amp; SCULPT IN LAB</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onTriggerSwapArtifactPhoto(activeArtifactIdx)}
                    className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 text-[9px] tracking-[0.15em] uppercase border border-white/25 text-white/75 hover:border-white hover:text-white transition-colors cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>SWAP PERSONAL PHOTO</span>
                  </button>
                </div>
              </div>
            </aside>
          )}

          {atExit && (
            <aside className="w-[318px] max-w-[86vw] bg-black/84 backdrop-blur-md border border-white/25 text-white p-4 space-y-3 shadow-2xl">
              <div className="text-[9px] tracking-[0.22em] uppercase text-white/50">
                EXIT THRESHOLD // {activeExhibit.wingCode}
              </div>
              <h2 className="text-[15px] tracking-[0.16em] uppercase text-white font-medium">
                {activeExhibit.title} COMPLETE
              </h2>
              <p className="text-[10.5px] leading-relaxed text-white/65">
                Share this walkable 3D hallway with friends, export a 4:5 archival exhibition poster, or download its open-source{' '}
                <code className="text-white">.exhibit.json</code> to fork your own wing.
              </p>
              <div className="grid grid-cols-1 gap-2 pt-1">
                <button
                  type="button"
                  onClick={onOpenShareModal}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-[9.5px] tracking-[0.16em] uppercase bg-white text-black font-medium hover:bg-white/90 transition-colors cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>SHARE / EXPORT POSTER &amp; JSON</span>
                </button>
                <button
                  type="button"
                  onClick={onJumpToEntrance}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 text-[9px] tracking-[0.15em] uppercase border border-white/25 text-white/75 hover:border-white hover:text-white transition-colors cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>WALK FROM ENTRANCE</span>
                </button>
              </div>
            </aside>
          )}
        </div>
      </div>

      {/* BOTTOM IKEDA-STYLE GALLERY DISTANCE TIMELINE & CHAPTER RAIL */}
      <footer className="pointer-events-none shrink-0 w-full">
        <div className="pointer-events-auto mx-auto max-w-[1180px] bg-black/80 backdrop-blur-md border border-white/15">
          {/* Hairline spatial progress bar */}
          <div className="relative h-[3px] w-full bg-white/10 overflow-hidden">
            <div
              className="h-full transition-all duration-100"
              style={{
                width: `${Math.round(progress * 100)}%`,
                backgroundColor: activeExhibit.architecture.accentColor || '#ffffff',
              }}
            />
          </div>

          <div className="flex items-center overflow-x-auto divide-x divide-white/10">
            <button
              type="button"
              onClick={onJumpToEntrance}
              className={`shrink-0 px-3 py-2 text-left transition-colors cursor-pointer ${
                activeArtifactIdx === null && !atExit
                  ? 'bg-white text-black'
                  : 'text-white/60 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <div className="text-[8.5px] tracking-[0.16em] opacity-65">00M</div>
              <div className="text-[9.5px] tracking-[0.12em] uppercase font-medium">ENTRANCE</div>
            </button>

            {activeExhibit.artifacts.map((art, idx) => {
              const active = activeArtifactIdx === idx;
              const med = MEDIUMS.find((m) => m.id === art.mediumId);
              return (
                <button
                  key={art.id}
                  type="button"
                  onClick={() => onJumpToArtifact(idx)}
                  className={`flex-1 min-w-[112px] px-2.5 py-2 text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-white text-black'
                      : 'text-white/65 hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[8.5px] tracking-[0.14em] opacity-65">
                    <span>{art.chapterLabel}</span>
                    <span>{med?.index ?? '01'}</span>
                  </div>
                  <div className="text-[9.5px] tracking-[0.06em] uppercase truncate mt-0.5 font-medium">
                    {art.placard.title}
                  </div>
                </button>
              );
            })}

            <button
              type="button"
              onClick={onJumpToExit}
              className={`shrink-0 px-3 py-2 text-left transition-colors cursor-pointer ${
                atExit
                  ? 'bg-white text-black'
                  : 'text-white/60 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <div className="text-[8.5px] tracking-[0.16em] opacity-65">PORTAL</div>
              <div className="text-[9.5px] tracking-[0.12em] uppercase font-medium">EXIT // SHARE</div>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

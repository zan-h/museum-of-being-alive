import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_PARAMS,
  DEFAULT_PLACARD,
  MEDIUMS,
  type MediumId,
  type MediumParams,
  type PlacardData,
  type SpecimenMaps,
} from './types';
import { createDefaultSpecimenMaps, loadSpecimenFromFile } from './utils/imageProcessor';
import { exportArchivalSnapshot } from './utils/snapshot';
import { CanvasStage, type CanvasStageHandle, type StageTelemetry } from './components/CanvasStage';
import { HudControls } from './components/HudControls';
import { SourcePhotoCard } from './components/SourcePhotoCard';
import { MuseumPlacard } from './components/MuseumPlacard';
import { HallwayStage, type HallwayStageHandle } from './components/HallwayStage';
import { HallwayHud } from './components/HallwayHud';
import { ExhibitShareModal } from './components/ExhibitShareModal';
import { PRESET_EXHIBITS, cloneExhibit } from './exhibits/presets';
import { resolveArtifactSourceToMaps } from './exhibits/proceduralPlates';
import {
  compressImageFileToDataUrl,
  decodeExhibitFromWindowHash,
  parseExhibitJson,
} from './exhibits/serialization';
import { isClip, isSculpture } from './exhibits/types';
import type { ArtifactSource, ExhibitArtifact, ExhibitManifest } from './exhibits/types';

type AppMode = 'hallway' | 'lab';

export default function App() {
  // Check if user opened a shared `#exhibit=...` URL hash
  const initialExhibitsState = useMemo(() => {
    const presets = PRESET_EXHIBITS.map(cloneExhibit);
    const shared = decodeExhibitFromWindowHash();
    if (shared) {
      return {
        list: [shared, ...presets],
        activeId: shared.id,
      };
    }
    return {
      list: presets,
      activeId: presets[0].id, // Defaults to "2026 WRAPPED"
    };
  }, []);

  const [mode, setMode] = useState<AppMode>('hallway');
  const [exhibits, setExhibits] = useState<ExhibitManifest[]>(initialExhibitsState.list);
  const [activeExhibitId, setActiveExhibitId] = useState<string>(initialExhibitsState.activeId);

  // Hallway live navigation state
  const [hallwayArtifactIdx, setHallwayArtifactIdx] = useState<number | null>(null);
  const [hallwayAtExit, setHallwayAtExit] = useState(false);
  const [hallwayProgress, setHallwayProgress] = useState(0);
  const [hallwayMeters, setHallwayMeters] = useState(0);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [pendingSwapIdx, setPendingSwapIdx] = useState<number | null>(null);
  const [pendingJumpIdx, setPendingJumpIdx] = useState<number | null>(null);

  // Specimen Lab state (full 10-medium creative-coding studio)
  const [activeMediumId, setActiveMediumId] = useState<MediumId>('faceted-relic');
  const [params, setParams] = useState<MediumParams>(DEFAULT_PARAMS);
  const [placard, setPlacard] = useState<PlacardData>(DEFAULT_PLACARD);
  const [labSource, setLabSource] = useState<ArtifactSource>({
    kind: 'procedural',
    plateId: 'park-tricycle',
  });
  const [editingArtifactIdx, setEditingArtifactIdx] = useState<number | null>(null);
  const [placardOpen, setPlacardOpen] = useState(false);
  const [isDefaultSpecimen, setIsDefaultSpecimen] = useState(true);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [snapshotFlash, setSnapshotFlash] = useState(false);
  const [telemetry, setTelemetry] = useState<StageTelemetry>({
    fps: 60,
    geometries: 0,
    textures: 0,
    calls: 0,
  });

  // Lazily construct default procedural child-on-tricycle specimen maps once
  const [maps, setMaps] = useState<SpecimenMaps>(() => createDefaultSpecimenMaps());
  const mapsRef = useRef<SpecimenMaps>(maps);
  mapsRef.current = maps;

  const labStageRef = useRef<CanvasStageHandle | null>(null);
  const hallwayStageRef = useRef<HallwayStageHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const swapPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const importExhibitInputRef = useRef<HTMLInputElement | null>(null);

  const activeExhibit = useMemo(
    () => exhibits.find((e) => e.id === activeExhibitId) ?? exhibits[0],
    [exhibits, activeExhibitId]
  );

  const activeMedium = useMemo(
    () => MEDIUMS.find((m) => m.id === activeMediumId) ?? MEDIUMS[0],
    [activeMediumId]
  );

  const editingArtifactLabel =
    editingArtifactIdx !== null
      ? activeExhibit.artifacts[editingArtifactIdx]?.chapterLabel ?? null
      : null;

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  // Dispose active specimen maps on final unmount
  useEffect(() => {
    return () => {
      mapsRef.current.dispose();
    };
  }, []);

  // When returning to Hallway after editing/adding an artifact, smoothly frame that plinth
  useEffect(() => {
    if (mode === 'hallway' && pendingJumpIdx !== null) {
      const idx = pendingJumpIdx;
      setPendingJumpIdx(null);
      const timer = window.setTimeout(() => {
        hallwayStageRef.current?.jumpToArtifact(idx);
      }, 120);
      return () => window.clearTimeout(timer);
    }
  }, [mode, pendingJumpIdx, activeExhibit]);

  const replaceMaps = useCallback((nextMaps: SpecimenMaps, isDefault: boolean) => {
    setMaps((prev) => {
      queueMicrotask(() => prev.dispose());
      return nextMaps;
    });
    setIsDefaultSpecimen(isDefault);
  }, []);

  const handleFileSelected = useCallback(
    async (file: File) => {
      if (!file.type.startsWith('image/')) {
        showToast('Please upload a JPG, PNG, or WebP photograph.');
        return;
      }
      try {
        const [nextMaps, compactDataUrl] = await Promise.all([
          loadSpecimenFromFile(file),
          compressImageFileToDataUrl(file, 640),
        ]);
        replaceMaps(nextMaps, false);
        setLabSource({
          kind: 'dataUrl',
          dataUrl: compactDataUrl,
          fileName: file.name,
        });
        const cleanTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').toUpperCase();
        setPlacard((prev) => ({
          ...prev,
          title: cleanTitle || prev.title,
        }));
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to process uploaded image.');
      }
    },
    [replaceMaps, showToast]
  );

  const handleResetDefault = useCallback(() => {
    const fresh = createDefaultSpecimenMaps();
    replaceMaps(fresh, true);
    setLabSource({ kind: 'procedural', plateId: 'park-tricycle' });
    setPlacard(DEFAULT_PLACARD);
  }, [replaceMaps]);

  // Helper to mutate active exhibit cleanly
  const updateActiveExhibit = useCallback(
    (updater: (ex: ExhibitManifest) => ExhibitManifest) => {
      setExhibits((prev) => prev.map((e) => (e.id === activeExhibitId ? updater(e) : e)));
    },
    [activeExhibitId]
  );

  // Open an existing Hallway artifact inside the full 10-medium Specimen Lab
  const handleInspectArtifactInLab = useCallback(
    async (index: number) => {
      const art = activeExhibit.artifacts[index];
      if (!art) return;
      try {
        if (isClip(art.mediumId) || isSculpture(art.mediumId)) {
          showToast('Edit this work in the room creator at /create.');
          return;
        }
        const nextMaps = await resolveArtifactSourceToMaps(art.source);
        replaceMaps(nextMaps, art.source.kind === 'procedural' && art.source.plateId === 'park-tricycle');
        setActiveMediumId(art.mediumId);
        setParams({ ...art.params });
        setPlacard({ ...art.placard });
        setLabSource(art.source);
        setEditingArtifactIdx(index);
        setMode('lab');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to load artifact into Lab.');
      }
    },
    [activeExhibit, replaceMaps, showToast]
  );

  // Start sculpting a brand-new specimen in the Lab to append to the hallway
  const handleStartNewArtifactInLab = useCallback(() => {
    setEditingArtifactIdx(null);
    const nextNum = String(activeExhibit.artifacts.length + 1).padStart(2, '0');
    setPlacard({
      ...DEFAULT_PLACARD,
      specimenNumber: `ARTIFACT // ${nextNum}`,
    });
    setMode('lab');
  }, [activeExhibit.artifacts.length]);

  // Save current Lab sculpture back onto its Hallway plinth (or append a new plinth!)
  const handleSaveLabToExhibit = useCallback(() => {
    if (editingArtifactIdx !== null && activeExhibit.artifacts[editingArtifactIdx]) {
      const targetIdx = editingArtifactIdx;
      updateActiveExhibit((ex) => ({
        ...ex,
        artifacts: ex.artifacts.map((art, i) =>
          i === targetIdx
            ? {
                ...art,
                mediumId: activeMediumId,
                params: { ...params },
                placard: { ...placard },
                source: labSource,
              }
            : art
        ),
      }));
      setEditingArtifactIdx(null);
      setPendingJumpIdx(targetIdx);
      setMode('hallway');
      showToast(`UPDATED ${activeExhibit.artifacts[targetIdx].chapterLabel} IN ${activeExhibit.title}`);
    } else {
      const nextIdx = activeExhibit.artifacts.length;
      const num = String(nextIdx + 1).padStart(2, '0');
      const newArtifact: ExhibitArtifact = {
        id: `art-custom-${Date.now()}`,
        chapterLabel: `${num} // NEW`,
        mediumId: activeMediumId,
        params: { ...params },
        placard: {
          ...placard,
          specimenNumber: `ARTIFACT // ${num}`,
        },
        source: labSource,
      };
      updateActiveExhibit((ex) => ({
        ...ex,
        artifacts: [...ex.artifacts, newArtifact],
      }));
      setPendingJumpIdx(nextIdx);
      setMode('hallway');
      showToast(`ADDED ARTIFACT ${num} TO ${activeExhibit.title}`);
    }
  }, [
    editingArtifactIdx,
    activeExhibit,
    updateActiveExhibit,
    activeMediumId,
    params,
    placard,
    labSource,
    showToast,
  ]);

  // Cycle a plinth's live 3D medium right inside the hallway
  const handleCycleArtifactMedium = useCallback(
    (index: number, nextMediumId: MediumId) => {
      updateActiveExhibit((ex) => ({
        ...ex,
        artifacts: ex.artifacts.map((art, i) =>
          i === index ? { ...art, mediumId: nextMediumId } : art
        ),
      }));
      setPendingJumpIdx(index);
    },
    [updateActiveExhibit]
  );

  // Swap a hallway artifact's photograph directly without leaving the corridor
  const handleSwapArtifactPhotoFile = useCallback(
    async (index: number, file: File) => {
      if (!file.type.startsWith('image/')) {
        showToast('Please select a JPG, PNG, or WebP photograph.');
        return;
      }
      try {
        const compactDataUrl = await compressImageFileToDataUrl(file, 640);
        const cleanTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').toUpperCase();
        updateActiveExhibit((ex) => ({
          ...ex,
          artifacts: ex.artifacts.map((art, i) =>
            i === index
              ? {
                  ...art,
                  source: {
                    kind: 'dataUrl',
                    dataUrl: compactDataUrl,
                    fileName: file.name,
                  },
                  placard: {
                    ...art.placard,
                    title: cleanTitle || art.placard.title,
                  },
                }
              : art
          ),
        }));
        setPendingJumpIdx(index);
        showToast(`MOUNTED ${file.name.toUpperCase()} ON PLINTH ${String(index + 1).padStart(2, '0')}`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to load photograph.');
      }
    },
    [updateActiveExhibit, showToast]
  );

  // Import a portable open-source .exhibit.json manifest directly into the hallway
  const handleImportExhibitFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const imported = parseExhibitJson(text);
        setExhibits((prev) => [imported, ...prev.filter((e) => e.id !== imported.id)]);
        setActiveExhibitId(imported.id);
        setHallwayArtifactIdx(null);
        setHallwayAtExit(false);
        setShareModalOpen(false);
        setMode('hallway');
        showToast(`IMPORTED EXHIBIT: ${imported.title.toUpperCase()}`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Invalid .exhibit.json file.');
      }
    },
    [showToast]
  );

  // Global drag-and-drop: supports dropping photos (in Lab or onto active hallway plinth) OR `.exhibit.json`!
  useEffect(() => {
    let dragCounter = 0;
    const onDragEnter = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      dragCounter++;
      setIsDraggingFile(true);
    };
    const onDragOver = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
    };
    const onDragLeave = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      dragCounter = Math.max(0, dragCounter - 1);
      if (dragCounter === 0) setIsDraggingFile(false);
    };
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      dragCounter = 0;
      setIsDraggingFile(false);
      const file = e.dataTransfer?.files?.[0];
      if (!file) return;

      if (file.name.toLowerCase().endsWith('.json') || file.type === 'application/json') {
        void handleImportExhibitFile(file);
      } else if (mode === 'hallway' && hallwayArtifactIdx !== null) {
        void handleSwapArtifactPhotoFile(hallwayArtifactIdx, file);
      } else {
        setMode('lab');
        void handleFileSelected(file);
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [mode, hallwayArtifactIdx, handleFileSelected, handleSwapArtifactPhotoFile, handleImportExhibitFile]);

  // Keyboard shortcuts in Specimen Lab (1-9, 0 for 10, [ / ] to step mediums)
  useEffect(() => {
    if (mode !== 'lab') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (e.key >= '1' && e.key <= '9') {
        const idx = parseInt(e.key, 10) - 1;
        if (MEDIUMS[idx]) setActiveMediumId(MEDIUMS[idx].id);
      } else if (e.key === '0') {
        setActiveMediumId(MEDIUMS[9].id);
      } else if (e.key === '[' || e.key === ']') {
        const curIdx = MEDIUMS.findIndex((m) => m.id === activeMediumId);
        const delta = e.key === ']' ? 1 : -1;
        const nextIdx = (curIdx + delta + MEDIUMS.length) % MEDIUMS.length;
        setActiveMediumId(MEDIUMS[nextIdx].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, activeMediumId]);

  const handleSnapshot = useCallback(() => {
    const canvas = labStageRef.current?.getCanvas();
    if (!canvas) return;
    exportArchivalSnapshot(canvas, activeMedium, params, placard);
    setSnapshotFlash(true);
    window.setTimeout(() => setSnapshotFlash(false), 1200);
  }, [activeMedium, params, placard]);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-black text-white">
      {/* Hidden native file inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleFileSelected(file);
          e.target.value = '';
        }}
      />
      <input
        ref={swapPhotoInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && pendingSwapIdx !== null) {
            void handleSwapArtifactPhotoFile(pendingSwapIdx, file);
          }
          setPendingSwapIdx(null);
          e.target.value = '';
        }}
      />
      <input
        ref={importExhibitInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleImportExhibitFile(file);
          e.target.value = '';
        }}
      />

      {/* Active Full-Bleed WebGL Viewport: Walkable 3D Digital Hallway OR 10-Medium Specimen Lab */}
      {mode === 'hallway' ? (
        <HallwayStage
          ref={hallwayStageRef}
          exhibit={activeExhibit}
          onActiveArtifactChange={(idx, atExit) => {
            setHallwayArtifactIdx(idx);
            setHallwayAtExit(atExit);
          }}
          onReachExitPortal={() => setShareModalOpen(true)}
          onProgressChange={(prog, m) => {
            setHallwayProgress(prog);
            setHallwayMeters(m);
          }}
          onTelemetry={setTelemetry}
        />
      ) : (
        <CanvasStage
          ref={labStageRef}
          activeMedium={activeMediumId}
          maps={maps}
          params={params}
          onTelemetry={setTelemetry}
        />
      )}

      {/* Minimalist Gallery Archival Hairline Crosshairs & Vertical Index Ticks */}
      <div className="pointer-events-none fixed inset-0 z-10">
        <div className="absolute top-3 left-3 w-3 h-3 border-t border-l border-white/35" />
        <div className="absolute top-3 right-3 w-3 h-3 border-t border-r border-white/35" />
        <div className="absolute bottom-3 left-3 w-3 h-3 border-b border-l border-white/35" />
        <div className="absolute bottom-3 right-3 w-3 h-3 border-b border-r border-white/35" />

        <div className="hidden md:flex fixed right-2 top-1/2 -translate-y-1/2 flex-col items-end gap-2 opacity-30">
          {Array.from({ length: 19 }).map((_, idx) => (
            <span
              key={idx}
              className={`block h-px bg-white ${idx % 3 === 0 ? 'w-2.5' : 'w-1'}`}
            />
          ))}
        </div>
      </div>

      {/* Mode-Specific Archival HUD */}
      {mode === 'hallway' ? (
        <HallwayHud
          exhibits={exhibits}
          activeExhibit={activeExhibit}
          activeArtifactIdx={hallwayArtifactIdx}
          atExit={hallwayAtExit}
          progress={hallwayProgress}
          meters={hallwayMeters}
          telemetry={telemetry}
          onSwitchToLab={() => {
            setEditingArtifactIdx(null);
            setMode('lab');
          }}
          onSelectExhibit={(id) => {
            setActiveExhibitId(id);
            setHallwayArtifactIdx(null);
            setHallwayAtExit(false);
          }}
          onJumpToArtifact={(idx) => hallwayStageRef.current?.jumpToArtifact(idx)}
          onJumpToEntrance={() => hallwayStageRef.current?.jumpToEntrance()}
          onJumpToExit={() => hallwayStageRef.current?.jumpToExit()}
          onInspectArtifactInLab={(idx) => void handleInspectArtifactInLab(idx)}
          onCycleArtifactMedium={handleCycleArtifactMedium}
          onTriggerSwapArtifactPhoto={(idx) => {
            setPendingSwapIdx(idx);
            swapPhotoInputRef.current?.click();
          }}
          onStartNewArtifactInLab={handleStartNewArtifactInLab}
          onOpenShareModal={() => setShareModalOpen(true)}
          onTriggerImportExhibit={() => importExhibitInputRef.current?.click()}
        />
      ) : (
        <HudControls
          activeMedium={activeMedium}
          onSelectMedium={setActiveMediumId}
          params={params}
          onChangeParams={setParams}
          onResetParams={() => setParams(DEFAULT_PARAMS)}
          onResetCamera={() => labStageRef.current?.resetCamera()}
          onResetSimulation={() => labStageRef.current?.resetSimulation()}
          onSnapshot={handleSnapshot}
          snapshotFlash={snapshotFlash}
          telemetry={telemetry}
          onSwitchToHallway={() => {
            setEditingArtifactIdx(null);
            setMode('hallway');
          }}
          exhibitTitle={activeExhibit.title}
          editingArtifactLabel={editingArtifactLabel}
          onSaveToExhibit={handleSaveLabToExhibit}
        >
          <SourcePhotoCard
            maps={maps}
            isDefault={isDefaultSpecimen}
            onTriggerUpload={() => fileInputRef.current?.click()}
            onResetDefault={handleResetDefault}
          />

          <MuseumPlacard
            open={placardOpen}
            onToggle={() => setPlacardOpen((v) => !v)}
            placard={placard}
            onChange={setPlacard}
            activeMedium={activeMedium}
          />
        </HudControls>
      )}

      {/* Open-Source Share / Export / Fork Modal */}
      <ExhibitShareModal
        open={shareModalOpen}
        exhibit={activeExhibit}
        onClose={() => setShareModalOpen(false)}
        onTriggerImportJson={() => importExhibitInputRef.current?.click()}
        onUpdateExhibitMeta={(patch) =>
          updateActiveExhibit((ex) => ({
            ...ex,
            ...patch,
          }))
        }
      />

      {/* Archival Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-40 px-4 py-2 bg-black/92 border border-white/40 text-[10px] tracking-[0.14em] uppercase text-white flex items-center gap-3 shadow-xl">
          <span>{toastMsg}</span>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="text-white/60 hover:text-white cursor-pointer"
          >
            [OK]
          </button>
        </div>
      )}

      {/* Drag-and-Drop Upload Overlay (Photos or .exhibit.json) */}
      {isDraggingFile && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-8">
          <div className="relative w-full max-w-md border border-white/40 p-10 text-center">
            <span className="absolute -top-2 -left-2 w-4 h-4 border-t border-l border-white" />
            <span className="absolute -top-2 -right-2 w-4 h-4 border-t border-r border-white" />
            <span className="absolute -bottom-2 -left-2 w-4 h-4 border-b border-l border-white" />
            <span className="absolute -bottom-2 -right-2 w-4 h-4 border-b border-r border-white" />
            <div className="text-[10px] tracking-[0.26em] uppercase text-white/55">
              THE MUSEUM OF BEING ALIVE
            </div>
            <div className="mt-3 text-sm tracking-[0.18em] uppercase text-white">
              DROP PHOTOGRAPH OR .EXHIBIT.JSON
            </div>
            <div className="mt-2 text-[10px] tracking-[0.12em] text-white/45">
              JPG · PNG · WEBP DIGITIZES SPECIMEN  //  .EXHIBIT.JSON OPENS SHARED HALLWAY
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

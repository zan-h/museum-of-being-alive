import { PanelRightClose, PanelRightOpen } from 'lucide-react';
import type { MediumMeta, PlacardData } from '../types';

interface MuseumPlacardProps {
  open: boolean;
  onToggle: () => void;
  placard: PlacardData;
  onChange: (next: PlacardData) => void;
  activeMedium: MediumMeta;
}

export function MuseumPlacard({
  open,
  onToggle,
  placard,
  onChange,
  activeMedium,
}: MuseumPlacardProps) {
  const updateField = <K extends keyof PlacardData>(key: K, value: PlacardData[K]) => {
    onChange({ ...placard, [key]: value });
  };

  return (
    <div className="pointer-events-auto flex flex-col items-end h-full min-h-0">
      {/* Toggle tab when closed */}
      {!open ? (
        <button
          type="button"
          onClick={onToggle}
          className="flex items-center gap-2 px-3 py-2 bg-black/78 backdrop-blur-md border border-white/15 hover:border-white/45 text-[10px] tracking-[0.18em] uppercase text-white/80 hover:text-white transition-colors cursor-pointer"
          title="Open Museum Placard Drawer"
        >
          <PanelRightOpen className="w-3.5 h-3.5 text-white/65" />
          <span>PLACARD // {placard.specimenNumber.replace('SPECIMEN // ', '')}</span>
        </button>
      ) : (
        <aside className="w-[300px] max-w-[86vw] max-h-full flex flex-col bg-black/82 backdrop-blur-md border border-white/15 text-white shadow-2xl">
          {/* Drawer Header */}
          <div className="shrink-0 flex items-center justify-between px-3.5 py-2.5 border-b border-white/15">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 bg-white/80" />
              <span className="text-[10px] tracking-[0.2em] uppercase text-white/75">
                ARCHIVAL PLACARD
              </span>
            </div>
            <button
              type="button"
              onClick={onToggle}
              className="text-white/50 hover:text-white transition-colors p-0.5 cursor-pointer"
              title="Collapse Placard Drawer"
            >
              <PanelRightClose className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-3.5 space-y-3.5 overflow-y-auto min-h-0">
            {/* Specimen Header Banner */}
            <div className="border-b border-white/12 pb-3">
              <div className="text-[10px] tracking-[0.2em] text-white/50 uppercase">
                {placard.specimenNumber} — {placard.title || 'UNTITLED'}
              </div>
              <input
                type="text"
                value={placard.title}
                onChange={(e) => updateField('title', e.target.value)}
                aria-label="Specimen Title"
                placeholder="SPECIMEN TITLE"
                className="mt-1.5 w-full bg-transparent text-[15px] tracking-[0.12em] uppercase text-white font-medium border-b border-transparent focus:border-white/40 focus:outline-none pb-0.5 transition-colors"
              />
            </div>

            {/* Auto-updating Medium Tag */}
            <div className="space-y-1">
              <div className="text-[9px] tracking-[0.2em] uppercase text-white/40">
                ACTIVE MEDIUM // {activeMedium.index}
              </div>
              <div className="px-2.5 py-2 border border-white/15 bg-white/[0.03] text-[10px] tracking-[0.12em] text-white/90 leading-relaxed">
                {activeMedium.mediumTag}
              </div>
              <div className="text-[9px] text-white/45 leading-relaxed pt-0.5">
                {activeMedium.description}
              </div>
            </div>

            {/* Editable Date & Coordinates */}
            <div className="grid grid-cols-1 gap-2.5 border-t border-white/12 pt-3">
              <label className="block">
                <span className="block text-[9px] tracking-[0.2em] uppercase text-white/40 mb-1">
                  TIMESTAMP // DATE
                </span>
                <input
                  type="text"
                  value={placard.date}
                  onChange={(e) => updateField('date', e.target.value)}
                  className="w-full bg-white/[0.02] border border-white/15 focus:border-white/50 px-2 py-1.5 text-[11px] tracking-[0.06em] text-white/90 focus:outline-none transition-colors"
                />
              </label>

              <label className="block">
                <span className="block text-[9px] tracking-[0.2em] uppercase text-white/40 mb-1">
                  SPATIAL COORDINATES
                </span>
                <input
                  type="text"
                  value={placard.coordinates}
                  onChange={(e) => updateField('coordinates', e.target.value)}
                  className="w-full bg-white/[0.02] border border-white/15 focus:border-white/50 px-2 py-1.5 text-[11px] tracking-[0.06em] text-white/90 focus:outline-none transition-colors"
                />
              </label>
            </div>

            {/* Editable Memory Reflection */}
            <div className="border-t border-white/12 pt-3">
              <label className="block">
                <span className="block text-[9px] tracking-[0.2em] uppercase text-white/40 mb-1.5">
                  CURATORIAL REFLECTION
                </span>
                <textarea
                  rows={4}
                  value={placard.reflection}
                  onChange={(e) => updateField('reflection', e.target.value)}
                  placeholder="Why this moment made me feel alive..."
                  className="w-full bg-white/[0.02] border border-white/15 focus:border-white/50 px-2.5 py-2 text-[11px] leading-relaxed text-white/85 placeholder:text-white/30 focus:outline-none resize-none transition-colors"
                />
              </label>
            </div>

            {/* Reference Line */}
            <div className="border-t border-white/10 pt-2.5 flex items-center justify-between text-[9px] tracking-[0.12em] text-white/38 uppercase">
              <span>REF // {activeMedium.reference}</span>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}

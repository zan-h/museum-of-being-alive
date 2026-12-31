import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, RotateCcw, Upload } from 'lucide-react';
import type { SpecimenMaps } from '../types';

interface SourcePhotoCardProps {
  maps: SpecimenMaps;
  isDefault: boolean;
  onTriggerUpload: () => void;
  onResetDefault: () => void;
}

type PreviewLayer = 'source' | 'depth' | 'edges';

function renderFloatMapToDataUrl(data: Float32Array, width: number, height: number): string {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(width, height);
  for (let i = 0; i < data.length; i++) {
    const v = Math.max(0, Math.min(255, Math.round(data[i] * 255)));
    img.data[i * 4 + 0] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL('image/png');
}

export function SourcePhotoCard({
  maps,
  isDefault,
  onTriggerUpload,
  onResetDefault,
}: SourcePhotoCardProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [layer, setLayer] = useState<PreviewLayer>('source');

  const depthPreviewUrl = useMemo(() => {
    if (layer !== 'depth') return null;
    return renderFloatMapToDataUrl(maps.raw.depth, maps.width, maps.height);
  }, [layer, maps]);

  const edgePreviewUrl = useMemo(() => {
    if (layer !== 'edges') return null;
    return renderFloatMapToDataUrl(maps.raw.edges, maps.width, maps.height);
  }, [layer, maps]);

  const activeSrc =
    layer === 'depth' && depthPreviewUrl
      ? depthPreviewUrl
      : layer === 'edges' && edgePreviewUrl
        ? edgePreviewUrl
        : maps.sourceUrl;

  return (
    <div className="pointer-events-auto w-[204px] bg-black/78 backdrop-blur-md border border-white/15 text-white select-none">
      {/* Header bar */}
      <div className="flex items-center justify-between px-2.5 py-2 border-b border-white/15">
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="flex items-center gap-1.5 text-[10px] tracking-[0.18em] uppercase text-white/80 hover:text-white transition-colors cursor-pointer"
          aria-expanded={!collapsed}
        >
          <span className="inline-block w-1.5 h-1.5 bg-white/75" />
          <span>SPECIMEN SOURCE</span>
        </button>
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="text-white/50 hover:text-white transition-colors p-0.5 cursor-pointer"
          title={collapsed ? 'Expand reference plate' : 'Collapse reference plate'}
        >
          {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        </button>
      </div>

      {!collapsed && (
        <div className="p-2.5 space-y-2">
          {/* Reference image plate with subtle corner ticks */}
          <div className="relative bg-black border border-white/15 overflow-hidden aspect-square flex items-center justify-center">
            <img
              src={activeSrc}
              alt="Specimen Source Reference"
              className="w-full h-full object-contain"
              draggable={false}
            />
            <span className="pointer-events-none absolute top-1 left-1 w-2 h-2 border-t border-l border-white/45" />
            <span className="pointer-events-none absolute top-1 right-1 w-2 h-2 border-t border-r border-white/45" />
            <span className="pointer-events-none absolute bottom-1 left-1 w-2 h-2 border-b border-l border-white/45" />
            <span className="pointer-events-none absolute bottom-1 right-1 w-2 h-2 border-b border-r border-white/45" />
          </div>

          {/* Computed map channel selector (RGB / DEPTH / SOBEL) */}
          <div className="grid grid-cols-3 border border-white/15 divide-x divide-white/15 text-[9px] tracking-[0.14em] uppercase">
            {(['source', 'depth', 'edges'] as PreviewLayer[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setLayer(m)}
                className={`py-1 transition-colors cursor-pointer ${
                  layer === m
                    ? 'bg-white text-black font-medium'
                    : 'text-white/55 hover:text-white hover:bg-white/5'
                }`}
              >
                {m === 'source' ? 'RGB' : m === 'depth' ? 'DEPTH' : 'SOBEL'}
              </button>
            ))}
          </div>

          {/* File metadata */}
          <div className="flex items-center justify-between text-[9px] text-white/45 tracking-[0.08em]">
            <span className="truncate max-w-[125px]" title={maps.label}>
              {maps.label}
            </span>
            <span>
              {maps.width}×{maps.height}
            </span>
          </div>

          {/* Upload / Reset controls */}
          <div className="flex gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={onTriggerUpload}
              className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 text-[10px] tracking-[0.14em] uppercase border border-white/25 hover:border-white/70 hover:bg-white/10 text-white/90 transition-colors cursor-pointer"
            >
              <Upload className="w-3 h-3" />
              <span>Upload</span>
            </button>
            {!isDefault && (
              <button
                type="button"
                onClick={onResetDefault}
                className="px-2 py-1.5 border border-white/15 hover:border-white/50 text-white/65 hover:text-white transition-colors cursor-pointer"
                title="Restore default tricycle park specimen"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

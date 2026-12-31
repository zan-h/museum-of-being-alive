import { useMemo, useState } from 'react';
import { Check, Copy, Download, FileJson, Image as ImageIcon, Link2, Upload, X } from 'lucide-react';
import type { ExhibitManifest } from '../exhibits/types';
import {
  buildExhibitShareUrl,
  downloadExhibitJson,
  exportExhibitPosterPng,
  serializeExhibitToJson,
} from '../exhibits/serialization';

interface ExhibitShareModalProps {
  open: boolean;
  exhibit: ExhibitManifest;
  onClose: () => void;
  onTriggerImportJson: () => void;
  onUpdateExhibitMeta: (patch: Partial<Pick<ExhibitManifest, 'title' | 'subtitle' | 'curator' | 'year' | 'statement'>>) => void;
}

export function ExhibitShareModal({
  open,
  exhibit,
  onClose,
  onTriggerImportJson,
  onUpdateExhibitMeta,
}: ExhibitShareModalProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [exportingPoster, setExportingPoster] = useState(false);
  const [posterDone, setPosterDone] = useState(false);

  const shareInfo = useMemo(() => (open ? buildExhibitShareUrl(exhibit) : null), [open, exhibit]);
  const manifestPreview = useMemo(() => {
    if (!open) return '';
    // Keep preview clean if embedded dataUrls exist
    const previewObj = {
      ...exhibit,
      artifacts: exhibit.artifacts.map((a) => ({
        ...a,
        source:
          a.source.kind === 'dataUrl'
            ? { kind: 'dataUrl', fileName: a.source.fileName, dataUrl: '<embedded-jpeg-base64>' }
            : a.source,
      })),
    };
    return serializeExhibitToJson(previewObj as ExhibitManifest);
  }, [open, exhibit]);

  if (!open || !shareInfo) return null;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareInfo.url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Fallback select
    }
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(serializeExhibitToJson(exhibit));
      setCopiedJson(true);
      window.setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      // Ignore
    }
  };

  const handleExportPoster = async () => {
    setExportingPoster(true);
    try {
      await exportExhibitPosterPng(exhibit);
      setPosterDone(true);
      window.setTimeout(() => setPosterDone(false), 2000);
    } finally {
      setExportingPoster(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/82 backdrop-blur-md flex items-center justify-center p-4">
      <div className="relative w-full max-w-[780px] max-h-[88vh] flex flex-col bg-black border border-white/25 text-white shadow-2xl">
        {/* Corner crosshairs */}
        <span className="pointer-events-none absolute -top-1.5 -left-1.5 w-3 h-3 border-t border-l border-white/80" />
        <span className="pointer-events-none absolute -top-1.5 -right-1.5 w-3 h-3 border-t border-r border-white/80" />
        <span className="pointer-events-none absolute -bottom-1.5 -left-1.5 w-3 h-3 border-b border-l border-white/80" />
        <span className="pointer-events-none absolute -bottom-1.5 -right-1.5 w-3 h-3 border-b border-r border-white/80" />

        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-5 py-3.5 border-b border-white/15">
          <div>
            <div className="text-[9px] tracking-[0.22em] uppercase text-white/45">
              OPEN-SOURCE EXHIBIT MANIFEST // v1.0
            </div>
            <div className="text-[13px] tracking-[0.16em] uppercase text-white mt-0.5 font-medium">
              SHARE, EXPORT &amp; FORK — {exhibit.title}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-white/55 hover:text-white border border-white/15 hover:border-white/50 transition-colors cursor-pointer"
            title="Close Share Drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5 overflow-y-auto min-h-0">
          {/* Curatorial Identity Editor */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border border-white/12 p-3.5 bg-white/[0.02]">
            <label className="block">
              <span className="block text-[8.5px] tracking-[0.18em] uppercase text-white/45 mb-1">
                EXHIBIT TITLE
              </span>
              <input
                type="text"
                value={exhibit.title}
                onChange={(e) => onUpdateExhibitMeta({ title: e.target.value })}
                className="w-full bg-black border border-white/18 focus:border-white/60 px-2.5 py-1.5 text-[11px] tracking-[0.08em] text-white outline-none"
              />
            </label>
            <label className="block">
              <span className="block text-[8.5px] tracking-[0.18em] uppercase text-white/45 mb-1">
                SUBTITLE
              </span>
              <input
                type="text"
                value={exhibit.subtitle}
                onChange={(e) => onUpdateExhibitMeta({ subtitle: e.target.value })}
                className="w-full bg-black border border-white/18 focus:border-white/60 px-2.5 py-1.5 text-[11px] tracking-[0.06em] text-white outline-none"
              />
            </label>
            <label className="block">
              <span className="block text-[8.5px] tracking-[0.18em] uppercase text-white/45 mb-1">
                CURATOR CREDIT
              </span>
              <input
                type="text"
                value={exhibit.curator}
                onChange={(e) => onUpdateExhibitMeta({ curator: e.target.value })}
                className="w-full bg-black border border-white/18 focus:border-white/60 px-2.5 py-1.5 text-[11px] tracking-[0.06em] text-white outline-none"
              />
            </label>
          </div>

          {/* 3 Viral & Open-Source Share Channels */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* 1. Social Poster PNG */}
            <div className="border border-white/15 p-3.5 flex flex-col justify-between gap-3 bg-white/[0.02]">
              <div>
                <div className="flex items-center gap-1.5 text-[9px] tracking-[0.18em] uppercase text-white/50">
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>VIRAL ARTIFACT</span>
                </div>
                <div className="text-[11px] tracking-[0.12em] uppercase text-white mt-1.5 font-medium">
                  EXHIBITION POSTER PNG
                </div>
                <p className="text-[10px] leading-relaxed text-white/50 mt-1">
                  Exports a 4:5 (1400×1750) archival contact sheet of your {exhibit.artifacts.length} works ready for X, Instagram, or Stories.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleExportPoster()}
                disabled={exportingPoster}
                className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-[9.5px] tracking-[0.16em] uppercase bg-white text-black hover:bg-white/90 transition-colors cursor-pointer font-medium disabled:opacity-50"
              >
                {posterDone ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                <span>
                  {exportingPoster ? 'RENDERING...' : posterDone ? 'POSTER SAVED' : 'EXPORT POSTER PNG'}
                </span>
              </button>
            </div>

            {/* 2. Portable .exhibit.json */}
            <div className="border border-white/15 p-3.5 flex flex-col justify-between gap-3 bg-white/[0.02]">
              <div>
                <div className="flex items-center gap-1.5 text-[9px] tracking-[0.18em] uppercase text-white/50">
                  <FileJson className="w-3.5 h-3.5" />
                  <span>OPEN-SOURCE BUNDLE</span>
                </div>
                <div className="text-[11px] tracking-[0.12em] uppercase text-white mt-1.5 font-medium">
                  .EXHIBIT.JSON FILE
                </div>
                <p className="text-[10px] leading-relaxed text-white/50 mt-1">
                  Self-contained portable manifest (includes uploaded photos, mediums &amp; placards). Fork in GitHub or DM to friends.
                </p>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => downloadExhibitJson(exhibit)}
                  className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-2 text-[9.5px] tracking-[0.14em] uppercase border border-white/40 hover:bg-white hover:text-black transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>DOWNLOAD</span>
                </button>
                <button
                  type="button"
                  onClick={onTriggerImportJson}
                  className="flex items-center justify-center gap-1 px-2.5 py-2 text-[9.5px] tracking-[0.14em] uppercase border border-white/25 text-white/75 hover:border-white hover:text-white transition-colors cursor-pointer"
                  title="Import another .exhibit.json file"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>IMPORT</span>
                </button>
              </div>
            </div>

            {/* 3. Instant URL Hash Share */}
            <div className="border border-white/15 p-3.5 flex flex-col justify-between gap-3 bg-white/[0.02]">
              <div>
                <div className="flex items-center gap-1.5 text-[9px] tracking-[0.18em] uppercase text-white/50">
                  <Link2 className="w-3.5 h-3.5" />
                  <span>ZERO-BACKEND LINK</span>
                </div>
                <div className="text-[11px] tracking-[0.12em] uppercase text-white mt-1.5 font-medium">
                  SHAREABLE WING URL
                </div>
                <p className="text-[10px] leading-relaxed text-white/50 mt-1">
                  Encodes your curated hallway directly into the URL hash so anyone with the link opens this exact wing.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-[9.5px] tracking-[0.16em] uppercase border border-white/40 hover:bg-white hover:text-black transition-colors cursor-pointer"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink ? 'LINK COPIED' : 'COPY SHARE LINK'}</span>
              </button>
            </div>
          </div>

          {shareInfo.strippedCustomPhotos && (
            <div className="px-3.5 py-2 border border-amber-300/30 bg-amber-200/[0.05] text-[10px] text-amber-100/85">
              NOTE: This wing includes locally uploaded photographs. To share custom photos intact, use{' '}
              <strong className="font-medium text-white">DOWNLOAD .EXHIBIT.JSON</strong> or host images in a forked static repo.
            </div>
          )}

          {/* Live Manifest Preview */}
          <div className="border border-white/15">
            <div className="flex items-center justify-between px-3.5 py-2 border-b border-white/12 bg-white/[0.03]">
              <span className="text-[9px] tracking-[0.18em] uppercase text-white/55">
                MANIFEST PREVIEW // {exhibit.slug}.exhibit.json
              </span>
              <button
                type="button"
                onClick={() => void handleCopyJson()}
                className="flex items-center gap-1 text-[9px] tracking-[0.14em] uppercase text-white/65 hover:text-white cursor-pointer"
              >
                {copiedJson ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copiedJson ? 'COPIED JSON' : 'COPY JSON'}</span>
              </button>
            </div>
            <pre className="p-3.5 text-[10px] leading-relaxed text-white/70 max-h-[190px] overflow-auto bg-black">
              {manifestPreview}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}

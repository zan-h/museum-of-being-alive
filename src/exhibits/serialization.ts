import { DEFAULT_PARAMS, MEDIUMS, type MediumId } from '../types';
import { VALID_MEDIUM_IDS, VALID_PLATES } from './parse';
import { getProceduralPlatePreviewUrl } from './proceduralPlates';
import { isClip, isSculpture, type ExhibitArtifact, type ExhibitManifest, type ProceduralPlateId } from './types';

function clamp01(v: unknown, fallback: number): number {
  const n = typeof v === 'number' ? v : Number(v);
  if (Number.isNaN(n)) return fallback;
  return Math.max(0, Math.min(1, n));
}

/**
 * Downscales any raw uploaded image DataURL to a crisp archival JPEG so portable
 * `.exhibit.json` files stay lightweight and shareable without a backend.
 */
export function compressImageFileToDataUrl(file: File, maxDim = 640): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(64, Math.round(img.naturalWidth * scale));
        const h = Math.max(64, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.onerror = () => reject(new Error('Unsupported image format'));
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export function serializeExhibitToJson(exhibit: ExhibitManifest): string {
  return JSON.stringify(exhibit, null, 2);
}

export function downloadExhibitJson(exhibit: ExhibitManifest): void {
  const json = serializeExhibitToJson(exhibit);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const slug =
    exhibit.slug
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'exhibit';
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug}.exhibit.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parseExhibitJson(rawText: string): ExhibitManifest {
  const parsed = JSON.parse(rawText) as Partial<ExhibitManifest>;
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.artifacts)) {
    throw new Error('Invalid .exhibit.json: missing artifacts array.');
  }
  // The legacy lab only handles a single image and the original 3D treatments.
  if (parsed.captionStyle || parsed.cover || parsed.soundtrack?.length || parsed.artifacts.length > 16) {
    throw new Error('Open this room in /create to preserve room settings, media and all exhibits.');
  }
  if (parsed.schemaVersion === '1.1' || parsed.schemaVersion === '1.2' || parsed.artifacts.some(work =>
    isClip(work?.mediumId) || isSculpture(work?.mediumId) || work?.parallax || work?.installation ||
    (work?.source && typeof work.source === 'object' && ('clip' in work.source || 'additionalPhotos' in work.source))
  )) {
    throw new Error('Open this file in /create. The specimen lab supports single photos with the original ten treatments.');
  }
  if (parsed.artifacts.length === 0) {
    throw new Error('Exhibit manifest must contain at least one artifact.');
  }

  const artifacts: ExhibitArtifact[] = parsed.artifacts.slice(0, 16).map((item, idx) => {
    const mediumId: MediumId = VALID_MEDIUM_IDS.has(String(item?.mediumId))
      ? (item.mediumId as MediumId)
      : 'faceted-relic';

    let source = item?.source;
    if (!source || typeof source !== 'object') {
      source = { kind: 'procedural', plateId: 'alpine-dawn' };
    } else if (source.kind === 'procedural') {
      const pid = VALID_PLATES.has(source.plateId) ? source.plateId : 'alpine-dawn';
      source = { kind: 'procedural', plateId: pid as ProceduralPlateId };
    } else if (source.kind === 'dataUrl' && typeof source.dataUrl === 'string') {
      source = {
        kind: 'dataUrl',
        dataUrl: source.dataUrl,
        fileName: String(source.fileName || `ARTIFACT-${idx + 1}.JPG`),
      };
    } else if (source.kind === 'url' && typeof source.url === 'string') {
      source = {
        kind: 'url',
        url: source.url,
        label: String(source.label || `ARTIFACT ${idx + 1}`),
      };
    } else {
      source = { kind: 'procedural', plateId: 'alpine-dawn' };
    }

    return {
      id: String(item?.id || `art-imported-${idx + 1}`),
      chapterLabel: String(item?.chapterLabel || `${String(idx + 1).padStart(2, '0')} // WORK`),
      mediumId,
      params: {
        lucidity: clamp01(item?.params?.lucidity, DEFAULT_PARAMS.lucidity),
        depth: clamp01(item?.params?.depth, DEFAULT_PARAMS.depth),
        mist: clamp01(item?.params?.mist, DEFAULT_PARAMS.mist),
        drift: clamp01(item?.params?.drift, DEFAULT_PARAMS.drift),
        asciiMode: Boolean(item?.params?.asciiMode ?? true),
      },
      placard: {
        specimenNumber: String(
          item?.placard?.specimenNumber || `ARTIFACT // ${String(idx + 1).padStart(2, '0')}`
        ),
        title: String(item?.placard?.title || `UNTITLED ${idx + 1}`),
        date: String(item?.placard?.date ?? ''),
        coordinates: String(item?.placard?.coordinates ?? ''),
        reflection: String(item?.placard?.reflection || ''),
      },
      source,
    };
  });

  const title = String(parsed.title || 'SHARED EXHIBIT').slice(0, 64);
  const slug =
    String(parsed.slug || title)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'shared-exhibit';

  return {
    schemaVersion: '1.0',
    id: String(parsed.id || `imported-${Date.now()}`),
    slug,
    title,
    subtitle: String(parsed.subtitle ?? '').slice(0, 96),
    curator: String(parsed.curator ?? '').slice(0, 64),
    year: String(parsed.year ?? '').slice(0, 12),
    wingCode: String(parsed.wingCode || 'WING // SHARED').slice(0, 32),
    statement: String(parsed.statement || '').slice(0, 360),
    architecture: {
      accentColor:
        typeof parsed.architecture?.accentColor === 'string'
          ? parsed.architecture.accentColor
          : '#f3d5a5',
      fogDensity: clamp01(parsed.architecture?.fogDensity, 0.042),
      floorCode: String(parsed.architecture?.floorCode || `WING // ${slug.toUpperCase()}`).slice(
        0,
        36
      ),
    },
    artifacts,
  };
}

/**
 * Encodes a lightweight exhibit manifest into a URL hash (`#exhibit=...`).
 * For exhibits with embedded user dataUrls, replaces inline binaries with a fallback procedural plate
 * in the URL hash and signals `strippedCustomPhotos: true` so the UI recommends `.exhibit.json`.
 */
export function buildExhibitShareUrl(exhibit: ExhibitManifest): {
  url: string;
  strippedCustomPhotos: boolean;
} {
  let strippedCustomPhotos = Boolean(exhibit.cover || exhibit.soundtrack?.length);
  const fallbackPlates: ProceduralPlateId[] = [
    'alpine-dawn',
    'kyoto-rain',
    'rooftop-2am',
    'coastal-highway',
    'botanical-glasshouse',
    'winter-pier',
  ];

  const compact: ExhibitManifest = {
    ...exhibit,
    cover: undefined,
    soundtrack: undefined,
    artifacts: exhibit.artifacts.map((art, i) => {
      if (art.source.kind === 'dataUrl') {
        strippedCustomPhotos = true;
        return {
          ...art,
          source: { kind: 'procedural', plateId: fallbackPlates[i % fallbackPlates.length] },
        };
      }
      return art;
    }),
  };

  const json = JSON.stringify(compact);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  const base = `${window.location.origin}${window.location.pathname}`;
  return {
    url: `${base}#exhibit=${b64}`,
    strippedCustomPhotos,
  };
}

export function decodeExhibitFromWindowHash(): ExhibitManifest | null {
  try {
    const hash = window.location.hash;
    if (!hash || !hash.startsWith('#exhibit=')) return null;
    const raw = hash.slice('#exhibit='.length).replace(/-/g, '+').replace(/_/g, '/');
    const pad = raw.length % 4 === 0 ? '' : '='.repeat(4 - (raw.length % 4));
    const binary = atob(raw + pad);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const text = new TextDecoder().decode(bytes);
    return parseExhibitJson(text);
  } catch {
    return null;
  }
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/**
 * Exports a share-ready 4:5 (1400×1750) Archival Exhibition Contact Sheet Poster PNG
 * designed for sharing a curated "2026 Wrapped" wing on social feeds.
 */
export async function exportExhibitPosterPng(exhibit: ExhibitManifest): Promise<string> {
  const width = 1400;
  const height = 1750;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // 1. Pitch-black gallery void
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, width, height);

  // Subtle radial overhead museum wash
  const wash = ctx.createRadialGradient(width * 0.5, 220, 40, width * 0.5, 420, 900);
  wash.addColorStop(0, 'rgba(255, 255, 255, 0.06)');
  wash.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, width, height);

  // 2. Outer archival hairline border & corner crosshairs
  const pad = 56;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);

  const tick = 24;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.lineWidth = 2;
  for (const [cx, cy] of [
    [pad, pad],
    [width - pad, pad],
    [pad, height - pad],
    [width - pad, height - pad],
  ]) {
    ctx.beginPath();
    ctx.moveTo(cx - tick * 0.5, cy);
    ctx.lineTo(cx + tick * 0.5, cy);
    ctx.moveTo(cx, cy - tick * 0.5);
    ctx.lineTo(cx, cy + tick * 0.5);
    ctx.stroke();
  }

  // 3. Top Header Typography
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.font = '400 17px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('THE MUSEUM OF BEING ALIVE  //  EXHIBITION CATALOGUE', pad + 34, pad + 32);

  ctx.textAlign = 'right';
  ctx.fillText(`${exhibit.wingCode}  ·  ${exhibit.year}`, width - pad - 34, pad + 32);

  // Hairline divider
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.beginPath();
  ctx.moveTo(pad + 34, pad + 72);
  ctx.lineTo(width - pad - 34, pad + 72);
  ctx.stroke();

  // Giant exhibition title
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '500 58px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(exhibit.title.toUpperCase(), pad + 34, pad + 96);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.font = '400 20px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(exhibit.subtitle.toUpperCase(), pad + 34, pad + 170);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.font = '400 15px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(
    `CURATOR: ${exhibit.curator.toUpperCase()}   //   ${exhibit.artifacts.length} 3D WEBGL SPECIMENS`,
    pad + 34,
    pad + 206
  );

  // 4. Artifact Contact Sheet Grid (up to 6 featured plates)
  const items = exhibit.artifacts.slice(0, 6);
  const cols = items.length <= 4 ? 2 : 3;
  const rows = Math.ceil(items.length / cols);
  const gridX = pad + 34;
  const gridY = pad + 265;
  const gridW = width - (pad + 34) * 2;
  const gridH = height - gridY - pad - 155;
  const gapX = 28;
  const gapY = 36;
  const cellW = (gridW - gapX * (cols - 1)) / cols;
  const cellH = (gridH - gapY * (rows - 1)) / rows;
  const imgH = Math.min(cellW * 0.92, cellH - 108);

  for (let i = 0; i < items.length; i++) {
    const art = items[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = gridX + col * (cellW + gapX);
    const y = gridY + row * (cellH + gapY);

    // Card frame
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, cellW, cellH);

    // Load preview image
    const srcUrl =
      art.source.kind === 'procedural'
        ? getProceduralPlatePreviewUrl(art.source.plateId)
        : art.source.kind === 'dataUrl'
          ? art.source.dataUrl
          : art.source.url;

    try {
      const img = await loadImageElement(srcUrl);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 10, y + 10, cellW - 20, imgH);
      ctx.clip();
      const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
      const boxAspect = (cellW - 20) / imgH;
      let dw = cellW - 20;
      let dh = imgH;
      let dx = x + 10;
      let dy = y + 10;
      if (aspect > boxAspect) {
        dw = imgH * aspect;
        dx = x + 10 - (dw - (cellW - 20)) * 0.5;
      } else {
        dh = (cellW - 20) / aspect;
        dy = y + 10 - (dh - imgH) * 0.5;
      }
      ctx.drawImage(img, dx, dy, dw, dh);
      ctx.restore();
    } catch {
      ctx.fillStyle = '#111111';
      ctx.fillRect(x + 10, y + 10, cellW - 20, imgH);
    }

    // Subtle dark scanline overlay on contact plate
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    for (let sy = y + 10; sy < y + 10 + imgH; sy += 6) {
      ctx.fillRect(x + 10, sy, cellW - 20, 1);
    }

    // Metadata footer per artifact
    const metaY = y + imgH + 22;
    const med = MEDIUMS.find((m) => m.id === art.mediumId);
    ctx.fillStyle = exhibit.architecture.accentColor || '#f3d5a5';
    ctx.font = '500 13px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(art.chapterLabel.toUpperCase(), x + 12, metaY);

    ctx.fillStyle = '#ffffff';
    ctx.font = '500 16px "JetBrains Mono", ui-monospace, monospace';
    const titleStr = art.placard.title.toUpperCase().slice(0, cols === 3 ? 22 : 34);
    ctx.fillText(titleStr, x + 12, metaY + 22);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.font = '400 12px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(
      `MEDIUM ${med?.index ?? '01'} // ${(med?.shortName ?? art.mediumId).toUpperCase()}`,
      x + 12,
      metaY + 48
    );

    ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.font = '400 11px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(art.placard.date, x + 12, metaY + 68);
  }

  // 5. Bottom Colophon
  const footY = height - pad - 105;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.beginPath();
  ctx.moveTo(pad + 34, footY);
  ctx.lineTo(width - pad - 34, footY);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.font = '400 15px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('WALK THIS 3D DIGITAL HALLWAY  //  OPEN-SOURCE EXHIBIT MANIFEST v1.0', pad + 34, footY + 24);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.font = '400 13px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(
    'FORK OR IMPORT .EXHIBIT.JSON TO CURATE YOUR OWN 2026 WRAPPED WING',
    pad + 34,
    footY + 52
  );

  const dataUrl = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `museum-of-being-alive_${exhibit.slug}_poster.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return dataUrl;
}

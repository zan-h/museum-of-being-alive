import type { MediumMeta, MediumParams, PlacardData } from '../types';

/**
 * Captures the live WebGL canvas (rendered with preserveDrawingBuffer: true)
 * and composites a gallery-grade archival HUD frame onto a high-res PNG export.
 */
export function exportArchivalSnapshot(
  webglCanvas: HTMLCanvasElement,
  medium: MediumMeta,
  params: MediumParams,
  placard: PlacardData
): string {
  const width = webglCanvas.width;
  const height = webglCanvas.height;

  const out = document.createElement('canvas');
  out.width = width;
  out.height = height;
  const ctx = out.getContext('2d')!;

  // 1. Copy pitch-black base + WebGL artwork
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(webglCanvas, 0, 0, width, height);

  const scale = Math.max(1, Math.min(width, height) / 900);
  const pad = Math.round(36 * scale);
  const tick = Math.round(18 * scale);

  // 2. Subtle hairline archival perimeter border & corner crosshairs
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = Math.max(1, scale);
  ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);

  // Corner crosshairs
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.lineWidth = Math.max(1, 1.2 * scale);
  const corners = [
    [pad, pad],
    [width - pad, pad],
    [pad, height - pad],
    [width - pad, height - pad],
  ];
  for (const [cx, cy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx - tick * 0.5, cy);
    ctx.lineTo(cx + tick * 0.5, cy);
    ctx.moveTo(cx, cy - tick * 0.5);
    ctx.lineTo(cx, cy + tick * 0.5);
    ctx.stroke();
  }

  // Vertical index ticks along right edge
  const rightX = width - pad - Math.round(10 * scale);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  const tickCount = 24;
  for (let i = 0; i <= tickCount; i++) {
    const ty = pad + Math.round(90 * scale) + (i / tickCount) * (height - pad * 2 - Math.round(180 * scale));
    const len = i % 4 === 0 ? 12 * scale : 5 * scale;
    ctx.beginPath();
    ctx.moveTo(rightX - len, ty);
    ctx.lineTo(rightX, ty);
    ctx.stroke();
  }

  // 3. Monospace archival HUD metadata typography
  const monoSm = `${Math.round(11 * scale)}px "JetBrains Mono", ui-monospace, monospace`;
  const monoMd = `500 ${Math.round(13 * scale)}px "JetBrains Mono", ui-monospace, monospace`;

  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
  ctx.font = monoSm;
  ctx.fillText('THE MUSEUM OF BEING ALIVE // ARCHIVAL LAB', pad + 16 * scale, pad + 14 * scale);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.font = monoMd;
  ctx.fillText(
    `${placard.specimenNumber} — ${placard.title.toUpperCase()}`,
    pad + 16 * scale,
    pad + 33 * scale
  );

  // Top-right: Active medium tag
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.font = monoSm;
  ctx.fillText(`MEDIUM ${medium.index} // GROUP ${medium.group}`, width - pad - 16 * scale, pad + 14 * scale);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.font = monoMd;
  ctx.fillText(medium.mediumTag, width - pad - 16 * scale, pad + 33 * scale);

  // Bottom-left: Date & Coordinates
  ctx.textBaseline = 'bottom';
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.font = monoSm;
  ctx.fillText(
    `${placard.date}  ·  ${placard.coordinates}`,
    pad + 16 * scale,
    height - pad - 14 * scale
  );

  // Bottom-right: Parameter snapshot telemetry
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.fillText(
    `LUC ${params.lucidity.toFixed(2)}  ·  DEP ${params.depth.toFixed(2)}  ·  MST ${params.mist.toFixed(2)}  ·  DRF ${params.drift.toFixed(2)}`,
    width - pad - 16 * scale,
    height - pad - 14 * scale
  );

  const dataUrl = out.toDataURL('image/png');

  // Trigger clean file download
  const slug = placard.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || 'specimen';
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `museum-of-being-alive_${medium.index}-${medium.id}_${slug}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  return dataUrl;
}

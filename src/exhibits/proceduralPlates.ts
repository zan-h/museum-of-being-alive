import type { SpecimenMaps } from '../types';
import { generateDefaultSpecimenCanvas } from '../utils/defaultImage';
import { processImageSourceToMaps } from '../utils/imageProcessor';
import type { ArtifactSource, ProceduralPlateId } from './types';

function makeRng(seedStart: number) {
  let seed = seedStart >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function addFilmGrainAndVignette(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  rand: () => number,
  grainAmp = 14,
  vignetteStrength = 0.52
) {
  // Subtle archival 16mm vignette
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.48, w * 0.22, w * 0.5, h * 0.5, w * 0.74);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(0.7, 'rgba(0,0,0,0.16)');
  vig.addColorStop(1, `rgba(0,0,0,${vignetteStrength})`);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // Crisp photographic grain
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * grainAmp;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
}

/** 01 // ALPINE DAWN — Sharp crystalline alpine peak silhouetted against glowing morning halo */
function renderAlpineDawn(size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const w = size;
  const h = size;
  const rand = makeRng(20260118);

  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0.0, '#070a12');
  sky.addColorStop(0.36, '#1a273d');
  sky.addColorStop(0.62, '#99adc6');
  sky.addColorStop(0.78, '#f7e5c8');
  sky.addColorStop(1.0, '#12161f');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Rising sun halo behind the summit
  const sun = ctx.createRadialGradient(w * 0.52, h * 0.45, 0, w * 0.52, h * 0.45, w * 0.42);
  sun.addColorStop(0, 'rgba(255, 252, 240, 0.98)');
  sun.addColorStop(0.28, 'rgba(255, 228, 190, 0.72)');
  sun.addColorStop(0.62, 'rgba(176, 200, 232, 0.22)');
  sun.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);

  // Distant atmospheric ridge
  ctx.fillStyle = '#36465d';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.72);
  ctx.lineTo(w * 0.18, h * 0.5);
  ctx.lineTo(w * 0.34, h * 0.58);
  ctx.lineTo(w * 0.54, h * 0.38);
  ctx.lineTo(w * 0.76, h * 0.55);
  ctx.lineTo(w, h * 0.46);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // Iconic central sunlit & shaded faceted peak
  ctx.beginPath();
  ctx.moveTo(w * 0.08, h * 0.85);
  ctx.lineTo(w * 0.33, h * 0.46);
  ctx.lineTo(w * 0.5, h * 0.21);
  ctx.lineTo(w * 0.69, h * 0.48);
  ctx.lineTo(w * 0.94, h * 0.85);
  ctx.closePath();
  const peakDark = ctx.createLinearGradient(w * 0.2, h * 0.2, w * 0.55, h * 0.82);
  peakDark.addColorStop(0, '#101520');
  peakDark.addColorStop(1, '#263244');
  ctx.fillStyle = peakDark;
  ctx.fill();

  // Bright eastern snow face catching dawn light
  ctx.beginPath();
  ctx.moveTo(w * 0.5, h * 0.21);
  ctx.lineTo(w * 0.56, h * 0.41);
  ctx.lineTo(w * 0.67, h * 0.48);
  ctx.lineTo(w * 0.84, h * 0.76);
  ctx.lineTo(w * 0.53, h * 0.68);
  ctx.lineTo(w * 0.47, h * 0.45);
  ctx.closePath();
  const snowLit = ctx.createLinearGradient(w * 0.5, h * 0.2, w * 0.78, h * 0.75);
  snowLit.addColorStop(0, '#fff7e8');
  snowLit.addColorStop(0.55, '#d5e2f2');
  snowLit.addColorStop(1, '#5d728e');
  ctx.fillStyle = snowLit;
  ctx.fill();

  // Razor snow ridge rim highlight
  ctx.strokeStyle = 'rgba(255, 250, 236, 0.92)';
  ctx.lineWidth = w * 0.006;
  ctx.beginPath();
  ctx.moveTo(w * 0.33, h * 0.46);
  ctx.lineTo(w * 0.5, h * 0.21);
  ctx.lineTo(w * 0.67, h * 0.48);
  ctx.stroke();

  // Valley mist band
  const mist = ctx.createLinearGradient(0, h * 0.63, 0, h * 0.88);
  mist.addColorStop(0, 'rgba(225, 236, 248, 0)');
  mist.addColorStop(0.45, 'rgba(225, 236, 248, 0.48)');
  mist.addColorStop(1, 'rgba(14, 18, 28, 0.92)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, h * 0.62, w, h * 0.38);

  // Foreground dark alpine ridge & solitary hiker silhouette
  ctx.fillStyle = '#090b10';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.84);
  ctx.quadraticCurveTo(w * 0.35, h * 0.77, w * 0.62, h * 0.86);
  ctx.lineTo(w, h * 0.81);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // Pine silhouettes along left edge
  for (let i = 0; i < 14; i++) {
    const px = w * (0.04 + i * 0.072 + (rand() - 0.5) * 0.02);
    const py = h * (0.83 + (rand() - 0.5) * 0.04);
    const ph = w * (0.045 + rand() * 0.055);
    ctx.beginPath();
    ctx.moveTo(px, py - ph);
    ctx.lineTo(px - ph * 0.26, py);
    ctx.lineTo(px + ph * 0.26, py);
    ctx.closePath();
    ctx.fill();
  }

  addFilmGrainAndVignette(ctx, w, h, rand, 13, 0.45);
  return c;
}

/** 02 // KYOTO RAIN — Luminous Torii archway & umbrella figure reflected in rain-slicked alley */
function renderKyotoRain(size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const w = size;
  const h = size;
  const rand = makeRng(20260322);

  // Wet indigo night mist backdrop
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.46, w * 0.02, w * 0.5, h * 0.5, w * 0.72);
  bg.addColorStop(0.0, '#ffd8a8');
  bg.addColorStop(0.24, '#d15a3b');
  bg.addColorStop(0.55, '#251a24');
  bg.addColorStop(1.0, '#07080d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Receding perspective Torii gates
  for (let i = 4; i >= 0; i--) {
    const t = i / 4;
    const scale = 0.34 + (1 - t) * 0.62;
    const gw = w * 0.56 * scale;
    const gh = h * 0.56 * scale;
    const cx = w * 0.5;
    const baseY = h * (0.64 + (1 - t) * 0.09);
    const alpha = 0.22 + (1 - t) * 0.78;
    const col = i === 0 ? '#180c0d' : `rgba(${Math.round(190 - t * 90)}, ${Math.round(52 - t * 18)}, ${Math.round(42 - t * 12)}, ${alpha})`;

    ctx.fillStyle = col;
    const postW = gw * 0.085;
    // Left & right pillars
    ctx.fillRect(cx - gw * 0.42, baseY - gh, postW, gh);
    ctx.fillRect(cx + gw * 0.42 - postW, baseY - gh, postW, gh);
    // Lower lintel (nuki)
    ctx.fillRect(cx - gw * 0.5, baseY - gh * 0.82, gw, gh * 0.065);
    // Upper curved lintel (kasagi)
    ctx.beginPath();
    ctx.moveTo(cx - gw * 0.62, baseY - gh * 0.99);
    ctx.quadraticCurveTo(cx, baseY - gh * 0.9, cx + gw * 0.62, baseY - gh * 0.99);
    ctx.lineTo(cx + gw * 0.57, baseY - gh * 0.9);
    ctx.quadraticCurveTo(cx, baseY - gh * 0.83, cx - gw * 0.57, baseY - gh * 0.9);
    ctx.closePath();
    ctx.fill();

    // Warm rim highlight on inner edges of front gate
    if (i === 0) {
      ctx.fillStyle = 'rgba(255, 198, 134, 0.85)';
      ctx.fillRect(cx - gw * 0.42 + postW - 3, baseY - gh * 0.82, 3, gh * 0.82);
      ctx.fillRect(cx + gw * 0.42 - postW, baseY - gh * 0.82, 3, gh * 0.82);
    }
  }

  // Hanging paper lanterns casting golden glows
  const lanterns = [
    [0.24, 0.44],
    [0.76, 0.44],
    [0.35, 0.51],
    [0.65, 0.51],
  ];
  for (const [lx, ly] of lanterns) {
    const glow = ctx.createRadialGradient(w * lx, h * ly, 2, w * lx, h * ly, w * 0.14);
    glow.addColorStop(0, 'rgba(255, 246, 210, 0.95)');
    glow.addColorStop(0.35, 'rgba(255, 148, 72, 0.45)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(w * lx - w * 0.15, h * ly - w * 0.15, w * 0.3, w * 0.3);
  }

  // Wet stone ground + vertical light reflections
  const ground = ctx.createLinearGradient(0, h * 0.68, 0, h);
  ground.addColorStop(0, 'rgba(34, 18, 22, 0.88)');
  ground.addColorStop(0.4, 'rgba(18, 12, 18, 0.94)');
  ground.addColorStop(1, '#06070a');
  ctx.fillStyle = ground;
  ctx.fillRect(0, h * 0.68, w, h * 0.32);

  for (let i = 0; i < 42; i++) {
    const rx = w * (0.2 + rand() * 0.6);
    const ry = h * (0.7 + rand() * 0.28);
    const rw = w * (0.015 + rand() * 0.08);
    const alpha = (1 - Math.abs(rx / w - 0.5) * 1.9) * (0.18 + rand() * 0.38);
    if (alpha > 0) {
      ctx.fillStyle = rand() > 0.4 ? `rgba(255, 212, 148, ${alpha})` : `rgba(235, 92, 62, ${alpha})`;
      ctx.fillRect(rx - rw * 0.5, ry, rw, 2.5);
    }
  }

  // Solitary silhouette with umbrella walking through central light
  ctx.fillStyle = '#09070a';
  const ux = w * 0.5;
  const uy = h * 0.54;
  ctx.beginPath();
  ctx.arc(ux, uy, w * 0.115, Math.PI * 1.04, Math.PI * 1.96);
  ctx.closePath();
  ctx.fill();
  // Coat silhouette
  ctx.beginPath();
  ctx.moveTo(ux - w * 0.032, uy + h * 0.02);
  ctx.lineTo(ux + w * 0.032, uy + h * 0.02);
  ctx.lineTo(ux + w * 0.048, h * 0.78);
  ctx.lineTo(ux - w * 0.048, h * 0.78);
  ctx.closePath();
  ctx.fill();

  // Umbrella rim light
  ctx.strokeStyle = 'rgba(255, 240, 210, 0.92)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(ux, uy, w * 0.115, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();

  // Diagonal silver rain streaks
  ctx.strokeStyle = 'rgba(235, 242, 255, 0.24)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 160; i++) {
    const rx = rand() * w;
    const ry = rand() * h;
    const len = 14 + rand() * 26;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - len * 0.18, ry + len);
    ctx.stroke();
  }

  addFilmGrainAndVignette(ctx, w, h, rand, 15, 0.55);
  return c;
}

/** 03 // ROOFTOP 2AM — Nocturnal skyline grid, glowing spire & brutalist parapet */
function renderRooftop2am(size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const w = size;
  const h = size;
  const rand = makeRng(20260509);

  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.78);
  sky.addColorStop(0.0, '#04060b');
  sky.addColorStop(0.45, '#0f1c2e');
  sky.addColorStop(0.75, '#2b4764');
  sky.addColorStop(1.0, '#96c0d8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Sodium/cyan haze cloud band
  const glow = ctx.createRadialGradient(w * 0.5, h * 0.64, 10, w * 0.5, h * 0.64, w * 0.55);
  glow.addColorStop(0, 'rgba(182, 232, 255, 0.72)');
  glow.addColorStop(0.45, 'rgba(92, 146, 198, 0.28)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Skyline architectural towers
  const towers = [
    { x: 0.04, bw: 0.14, bh: 0.44 },
    { x: 0.16, bw: 0.13, bh: 0.56 },
    { x: 0.28, bw: 0.11, bh: 0.49 },
    { x: 0.41, bw: 0.18, bh: 0.68, spire: true },
    { x: 0.58, bw: 0.13, bh: 0.58 },
    { x: 0.7, bw: 0.14, bh: 0.5 },
    { x: 0.83, bw: 0.15, bh: 0.42 },
  ];

  for (const t of towers) {
    const bx = t.x * w;
    const bw = t.bw * w;
    const bh = t.bh * h;
    const by = h * 0.84 - bh;
    ctx.fillStyle = '#090d14';
    ctx.fillRect(bx, by, bw, bh);

    // Subtle tower edge rim
    ctx.strokeStyle = 'rgba(175, 224, 255, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, by, bw, bh);

    // Spire beacon
    if (t.spire) {
      const sx = bx + bw * 0.5;
      ctx.strokeStyle = '#d6eeff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(sx, by);
      ctx.lineTo(sx, by - h * 0.14);
      ctx.stroke();

      const beacon = ctx.createRadialGradient(sx, by - h * 0.14, 1, sx, by - h * 0.14, w * 0.08);
      beacon.addColorStop(0, 'rgba(255, 240, 210, 1)');
      beacon.addColorStop(0.35, 'rgba(255, 118, 96, 0.55)');
      beacon.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = beacon;
      ctx.fillRect(sx - w * 0.08, by - h * 0.22, w * 0.16, w * 0.16);
    }

    // Crisp luminous window rows
    const cols = Math.max(3, Math.floor(bw / 11));
    const rows = Math.max(8, Math.floor(bh / 14));
    for (let r = 1; r < rows - 1; r++) {
      const bandActive = rand() > 0.25;
      for (let col = 1; col < cols - 1; col++) {
        if (bandActive && rand() > 0.42) {
          const wx = bx + (col / cols) * bw;
          const wy = by + (r / rows) * bh;
          ctx.fillStyle = rand() > 0.35 ? 'rgba(235, 246, 255, 0.88)' : 'rgba(255, 206, 138, 0.85)';
          ctx.fillRect(wx, wy, Math.max(3, bw / cols - 4), 4.5);
        }
      }
    }
  }

  // Brutalist foreground rooftop parapet + railing lines
  ctx.fillStyle = '#05070a';
  ctx.fillRect(0, h * 0.8, w, h * 0.2);
  ctx.strokeStyle = 'rgba(210, 236, 255, 0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.8);
  ctx.lineTo(w, h * 0.8);
  ctx.moveTo(0, h * 0.74);
  ctx.lineTo(w, h * 0.74);
  ctx.stroke();

  addFilmGrainAndVignette(ctx, w, h, rand, 14, 0.46);
  return c;
}

/** 04 // COASTAL HIGHWAY — Pacific headland, molten sun track over water, windswept cypress */
function renderCoastalHighway(size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const w = size;
  const h = size;
  const rand = makeRng(20260719);

  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.62);
  sky.addColorStop(0.0, '#1c2438');
  sky.addColorStop(0.38, '#90615d');
  sky.addColorStop(0.76, '#f2b179');
  sky.addColorStop(1.0, '#fff4d6');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Low golden sun disk + atmospheric bloom
  const sunX = w * 0.56;
  const sunY = h * 0.49;
  const sunHalo = ctx.createRadialGradient(sunX, sunY, w * 0.03, sunX, sunY, w * 0.45);
  sunHalo.addColorStop(0, 'rgba(255, 253, 240, 1)');
  sunHalo.addColorStop(0.18, 'rgba(255, 224, 158, 0.85)');
  sunHalo.addColorStop(0.55, 'rgba(235, 134, 92, 0.25)');
  sunHalo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sunHalo;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#fffdf4';
  ctx.beginPath();
  ctx.arc(sunX, sunY, w * 0.068, 0, Math.PI * 2);
  ctx.fill();

  // Ocean plane
  const sea = ctx.createLinearGradient(0, h * 0.56, 0, h);
  sea.addColorStop(0, '#c88462');
  sea.addColorStop(0.25, '#3b4256');
  sea.addColorStop(0.75, '#161b26');
  sea.addColorStop(1, '#090b10');
  ctx.fillStyle = sea;
  ctx.fillRect(0, h * 0.56, w, h * 0.44);

  // Shimmering horizontal solar wave reflections
  for (let i = 0; i < 90; i++) {
    const t = i / 90;
    const wy = h * (0.57 + t * 0.4);
    const spread = w * (0.06 + t * 0.28);
    const segW = w * (0.04 + (1 - t) * 0.11 + rand() * 0.05);
    const wx = sunX + (rand() - 0.5) * spread - segW * 0.5;
    ctx.fillStyle = `rgba(255, 238, 198, ${(1 - t * 0.6) * (0.28 + rand() * 0.55)})`;
    ctx.fillRect(wx, wy, segW, 1.5 + t * 2.5);
  }

  // Sweeping dark coastal cliff headland on left
  ctx.fillStyle = '#0e0c0e';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.58);
  ctx.quadraticCurveTo(w * 0.24, h * 0.55, w * 0.42, h * 0.72);
  ctx.quadraticCurveTo(w * 0.28, h * 0.85, w * 0.14, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // Sculptural cypress tree silhouetted against the sun halo
  ctx.strokeStyle = '#0b090a';
  ctx.lineWidth = w * 0.022;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w * 0.22, h * 0.65);
  ctx.quadraticCurveTo(w * 0.25, h * 0.48, w * 0.34, h * 0.36);
  ctx.stroke();

  const canopy = [
    [0.24, 0.38, 0.095, 0.032],
    [0.35, 0.33, 0.125, 0.036],
    [0.42, 0.37, 0.085, 0.028],
    [0.29, 0.43, 0.085, 0.026],
  ];
  ctx.fillStyle = '#0c0a0b';
  for (const [cx, cy, rx, ry] of canopy) {
    ctx.beginPath();
    ctx.ellipse(w * cx, h * cy, w * rx, h * ry, -0.08, 0, Math.PI * 2);
    ctx.fill();
  }

  // Luminous curving coastal highway ribbon along cliff edge
  ctx.strokeStyle = 'rgba(255, 232, 186, 0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(w * 0.02, h * 0.96);
  ctx.quadraticCurveTo(w * 0.28, h * 0.77, w * 0.36, h * 0.69);
  ctx.stroke();

  addFilmGrainAndVignette(ctx, w, h, rand, 13, 0.45);
  return c;
}

/** 05 // BOTANICAL GLASSHOUSE — Sunlit Victorian iron dome & organic fern silhouettes */
function renderBotanicalGlasshouse(size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const w = size;
  const h = size;
  const rand = makeRng(20261011);

  const bg = ctx.createRadialGradient(w * 0.5, h * 0.36, w * 0.03, w * 0.5, h * 0.45, w * 0.72);
  bg.addColorStop(0.0, '#f8fff2');
  bg.addColorStop(0.28, '#c8e4cb');
  bg.addColorStop(0.62, '#3d6152');
  bg.addColorStop(1.0, '#0a120f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Radiating glasshouse dome ribs
  ctx.strokeStyle = 'rgba(18, 28, 24, 0.72)';
  const cx = w * 0.5;
  const cy = h * 0.56;
  for (let r = 1; r <= 6; r++) {
    ctx.lineWidth = r === 6 ? 5 : 2.2;
    ctx.beginPath();
    ctx.arc(cx, cy, w * (0.09 * r), Math.PI, Math.PI * 2);
    ctx.stroke();
  }
  for (let a = 0; a <= 12; a++) {
    const ang = Math.PI + (a / 12) * Math.PI;
    ctx.lineWidth = a % 3 === 0 ? 3.5 : 1.6;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(ang) * w * 0.65, cy + Math.sin(ang) * w * 0.65);
    ctx.stroke();
  }

  // Lush botanical palm fronds & monstera silhouettes curving toward center light
  const drawFrond = (ox: number, oy: number, angle: number, length: number, leaves: number) => {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(angle);
    ctx.strokeStyle = '#0b1612';
    ctx.fillStyle = '#0e1d17';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(length * 0.5, -length * 0.12, length, 0);
    ctx.stroke();
    for (let i = 1; i <= leaves; i++) {
      const t = i / leaves;
      const px = length * t;
      const py = -Math.sin(t * Math.PI) * length * 0.08;
      const lw = length * 0.24 * (1 - t * 0.58);
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(px, py + side * lw * 0.45, lw * 0.52, lw * 0.14, side * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  };

  drawFrond(w * 0.05, h * 0.94, -0.78, w * 0.58, 12);
  drawFrond(w * 0.95, h * 0.94, -Math.PI + 0.78, w * 0.58, 12);
  drawFrond(w * 0.16, h * 0.99, -1.12, w * 0.46, 10);
  drawFrond(w * 0.84, h * 0.99, -Math.PI + 1.12, w * 0.46, 10);
  drawFrond(w * 0.48, h * 1.0, -1.52, w * 0.42, 9);

  // Diagonal sunlit humidity rays
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 5; i++) {
    const gx = w * (0.25 + i * 0.13);
    const ray = ctx.createLinearGradient(gx, 0, gx + w * 0.18, h * 0.85);
    ray.addColorStop(0, 'rgba(245, 255, 232, 0.28)');
    ray.addColorStop(1, 'rgba(245, 255, 232, 0)');
    ctx.fillStyle = ray;
    ctx.beginPath();
    ctx.moveTo(gx - 22, 0);
    ctx.lineTo(gx + 26, 0);
    ctx.lineTo(gx + w * 0.22, h * 0.88);
    ctx.lineTo(gx + w * 0.1, h * 0.88);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  addFilmGrainAndVignette(ctx, w, h, rand, 13, 0.48);
  return c;
}

/** 06 // WINTER PIER — Converging pier beneath huge luminous moon over obsidian mirror water */
function renderWinterPier(size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const w = size;
  const h = size;
  const rand = makeRng(20261231);

  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.56);
  sky.addColorStop(0, '#05060b');
  sky.addColorStop(0.55, '#121827');
  sky.addColorStop(1, '#323e54');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Giant low luminous moon & silver corona
  const mx = w * 0.5;
  const my = h * 0.34;
  const corona = ctx.createRadialGradient(mx, my, w * 0.08, mx, my, w * 0.44);
  corona.addColorStop(0, 'rgba(255, 252, 244, 0.95)');
  corona.addColorStop(0.28, 'rgba(218, 228, 248, 0.46)');
  corona.addColorStop(0.65, 'rgba(116, 138, 178, 0.12)');
  corona.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = corona;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#fcfaf4';
  ctx.beginPath();
  ctx.arc(mx, my, w * 0.115, 0, Math.PI * 2);
  ctx.fill();

  // Mirror ocean
  const water = ctx.createLinearGradient(0, h * 0.55, 0, h);
  water.addColorStop(0, '#222b3d');
  water.addColorStop(0.4, '#0c1018');
  water.addColorStop(1, '#040508');
  ctx.fillStyle = water;
  ctx.fillRect(0, h * 0.55, w, h * 0.45);

  // Silver moon reflection pillar on water
  for (let i = 0; i < 85; i++) {
    const t = i / 85;
    const ry = h * (0.56 + t * 0.42);
    const rw = w * (0.16 - t * 0.04 + (rand() - 0.5) * 0.08);
    ctx.fillStyle = `rgba(242, 246, 255, ${(1 - t * 0.55) * (0.3 + rand() * 0.45)})`;
    ctx.fillRect(mx - rw * 0.5, ry, rw, 2);
  }

  // Perspective wooden pier deck converging toward the moon
  ctx.fillStyle = '#090b0f';
  ctx.beginPath();
  ctx.moveTo(w * 0.12, h);
  ctx.lineTo(w * 0.42, h * 0.58);
  ctx.lineTo(w * 0.58, h * 0.58);
  ctx.lineTo(w * 0.88, h);
  ctx.closePath();
  ctx.fill();

  // Moonlit plank seams & side bollards
  ctx.strokeStyle = 'rgba(220, 232, 252, 0.45)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 16; i++) {
    const t = Math.pow(i / 15, 1.55);
    const py = h * (0.585 + t * 0.41);
    const halfW = w * (0.08 + t * 0.3);
    ctx.beginPath();
    ctx.moveTo(mx - halfW, py);
    ctx.lineTo(mx + halfW, py);
    ctx.stroke();

    if (i % 3 === 0) {
      const postH = 14 + t * 34;
      const postW = 4 + t * 8;
      ctx.fillStyle = '#08090d';
      ctx.fillRect(mx - halfW - postW * 0.5, py - postH, postW, postH);
      ctx.fillRect(mx + halfW - postW * 0.5, py - postH, postW, postH);
    }
  }

  // Solitary figure standing at the end of the pier gazing into the moon
  ctx.fillStyle = '#06070a';
  ctx.beginPath();
  ctx.arc(mx, h * 0.485, w * 0.022, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(mx - w * 0.028, h * 0.515);
  ctx.lineTo(mx + w * 0.028, h * 0.515);
  ctx.lineTo(mx + w * 0.036, h * 0.66);
  ctx.lineTo(mx - w * 0.036, h * 0.66);
  ctx.closePath();
  ctx.fill();

  addFilmGrainAndVignette(ctx, w, h, rand, 13, 0.52);
  return c;
}

/** 07 // SUBWAY TRANSIT — Ikeda-esque vanishing-point brutalist light tunnel */
function renderSubwayTransit(size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const w = size;
  const h = size;
  const rand = makeRng(20260400);

  ctx.fillStyle = '#040507';
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.5;

  // Central blinding tunnel portal glow
  const portal = ctx.createRadialGradient(cx, cy, 4, cx, cy, w * 0.42);
  portal.addColorStop(0, '#ffffff');
  portal.addColorStop(0.22, 'rgba(210, 232, 255, 0.78)');
  portal.addColorStop(0.55, 'rgba(72, 92, 118, 0.2)');
  portal.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = portal;
  ctx.fillRect(0, 0, w, h);

  // Perspective concentric architectural tunnel ribs
  for (let i = 1; i <= 14; i++) {
    const t = Math.pow(i / 14, 1.85);
    const rw = w * (0.08 + t * 0.94);
    const rh = h * (0.08 + t * 0.94);
    ctx.strokeStyle = `rgba(235, 244, 255, ${0.14 + (1 - t) * 0.65})`;
    ctx.lineWidth = 1.5 + t * 3;
    ctx.strokeRect(cx - rw * 0.5, cy - rh * 0.5, rw, rh);

    // Overhead fluorescent light bar inside each rib
    ctx.fillStyle = `rgba(255, 255, 255, ${0.55 + (1 - t) * 0.45})`;
    ctx.fillRect(cx - rw * 0.22, cy - rh * 0.48, rw * 0.44, Math.max(2, 5 * t));
  }

  // Diagonal architectural perspective seams
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1.5;
  const corners = [
    [0, 0],
    [w, 0],
    [0, h],
    [w, h],
  ];
  for (const [x, y] of corners) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(cx, cy);
    ctx.stroke();
  }

  // Speed streaks of passing train headlights
  ctx.strokeStyle = 'rgba(255, 220, 172, 0.72)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(w * 0.04, h * 0.72);
  ctx.lineTo(cx - w * 0.05, cy + h * 0.04);
  ctx.moveTo(w * 0.96, h * 0.72);
  ctx.lineTo(cx + w * 0.05, cy + h * 0.04);
  ctx.stroke();

  addFilmGrainAndVignette(ctx, w, h, rand, 16, 0.54);
  return c;
}

export const PROCEDURAL_PLATE_LABELS: Record<ProceduralPlateId, string> = {
  'park-tricycle': 'PARK TRICYCLE // PROCEDURAL PLATE',
  'alpine-dawn': 'ALPINE DAWN // PROCEDURAL PLATE',
  'kyoto-rain': 'KYOTO RAIN // PROCEDURAL PLATE',
  'rooftop-2am': 'ROOFTOP 02:14 // PROCEDURAL PLATE',
  'coastal-highway': 'PACIFIC HEADLAND // PROCEDURAL PLATE',
  'botanical-glasshouse': 'GLASSHOUSE DOME // PROCEDURAL PLATE',
  'winter-pier': 'WINTER PIER // PROCEDURAL PLATE',
  'subway-transit': 'TRANSIT TUNNEL // PROCEDURAL PLATE',
};

const plateDataUrlCache = new Map<ProceduralPlateId, string>();

export function generateProceduralPlateCanvas(
  plateId: ProceduralPlateId,
  size = 512
): HTMLCanvasElement {
  switch (plateId) {
    case 'park-tricycle':
      return generateDefaultSpecimenCanvas(size);
    case 'alpine-dawn':
      return renderAlpineDawn(size);
    case 'kyoto-rain':
      return renderKyotoRain(size);
    case 'rooftop-2am':
      return renderRooftop2am(size);
    case 'coastal-highway':
      return renderCoastalHighway(size);
    case 'botanical-glasshouse':
      return renderBotanicalGlasshouse(size);
    case 'winter-pier':
      return renderWinterPier(size);
    case 'subway-transit':
      return renderSubwayTransit(size);
  }
}

export function getProceduralPlatePreviewUrl(plateId: ProceduralPlateId): string {
  const cached = plateDataUrlCache.get(plateId);
  if (cached) return cached;
  const canvas = generateProceduralPlateCanvas(plateId, 384);
  const url = canvas.toDataURL('image/jpeg', 0.86);
  plateDataUrlCache.set(plateId, url);
  return url;
}

/**
 * Resolve any ExhibitArtifact source (procedural plate, embedded dataUrl, or external URL)
 * into full WebGL SpecimenMaps (RGB, luminance, depth estimation, Sobel edges).
 */
export async function resolveArtifactSourceToMaps(
  source: ArtifactSource,
  { preview = false } = {}
): Promise<SpecimenMaps> {
  if (source.kind === 'procedural') {
    // Visitor rigs use only the maps. Keep the full PNG for the Lab and exports.
    const canvas = generateProceduralPlateCanvas(source.plateId, preview ? 320 : 512);
    const dataUrl = preview ? '' : canvas.toDataURL('image/png');
    return processImageSourceToMaps(canvas, PROCEDURAL_PLATE_LABELS[source.plateId], dataUrl);
  }

  const url = source.kind === 'dataUrl' ? source.dataUrl : source.url;
  const label = source.kind === 'dataUrl' ? source.fileName.toUpperCase() : source.label.toUpperCase();

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        resolve(processImageSourceToMaps(img, label, url));
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error(`Unable to load artifact source: ${label}`));
    img.src = url;
  });
}

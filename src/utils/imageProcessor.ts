import * as THREE from 'three';
import type { SpecimenMaps } from '../types';
import { generateDefaultSpecimenCanvas } from './defaultImage';

const MAX_DIMENSION = 512;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Separable box blur (fast, smooth depth transitions) */
function blurFloatMap(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  const tmp = new Float32Array(w * h);
  const dst = new Float32Array(w * h);

  // Horizontal pass
  for (let y = 0; y < h; y++) {
    const rowOffset = y * w;
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let count = 0;
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(w - 1, x + radius);
      for (let k = x0; k <= x1; k++) {
        sum += src[rowOffset + k];
        count++;
      }
      tmp[rowOffset + x] = sum / count;
    }
  }

  // Vertical pass
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      let sum = 0;
      let count = 0;
      const y0 = Math.max(0, y - radius);
      const y1 = Math.min(h - 1, y + radius);
      for (let k = y0; k <= y1; k++) {
        sum += tmp[k * w + x];
        count++;
      }
      dst[y * w + x] = sum / count;
    }
  }

  return dst;
}

/**
 * Create a DataTexture stored bottom-to-top (flipY = false) so UV (0,0)=bottom-left
 * matches CanvasTexture (flipY = true) identically across all WebGL implementations.
 */
function createDataTextureFromRGBA(
  data: Uint8Array,
  width: number,
  height: number
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.flipY = false;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function processImageSourceToMaps(
  source: HTMLImageElement | HTMLCanvasElement,
  label: string,
  sourceUrl?: string
): SpecimenMaps {
  const srcW = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const srcH = source instanceof HTMLImageElement ? source.naturalHeight : source.height;

  // Normalize dimensions within MAX_DIMENSION while preserving aspect ratio
  const scale = Math.min(1, MAX_DIMENSION / Math.max(srcW, srcH));
  const width = Math.max(64, Math.round((srcW * scale) / 2) * 2);
  const height = Math.max(64, Math.round((srcH * scale) / 2) * 2);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(source, 0, 0, width, height);

  const imgData = ctx.getImageData(0, 0, width, height);
  const rgba = imgData.data;
  const count = width * height;

  const luminance = new Float32Array(count);
  const edges = new Float32Array(count);
  const gradX = new Float32Array(count);
  const gradY = new Float32Array(count);

  // 1. Compute luminance + border mean luminance (for backlit silhouette awareness)
  let borderSum = 0;
  let borderCount = 0;
  let centerSum = 0;
  let centerCount = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const p = idx * 4;
      const r = rgba[p] / 255;
      const g = rgba[p + 1] / 255;
      const b = rgba[p + 2] / 255;
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      luminance[idx] = lum;

      const nx = (x / (width - 1)) * 2 - 1;
      const ny = (y / (height - 1)) * 2 - 1;
      const dist = Math.hypot(nx, ny);
      if (dist > 0.78) {
        borderSum += lum;
        borderCount++;
      } else if (dist < 0.42) {
        centerSum += lum;
        centerCount++;
      }
    }
  }

  const borderMean = borderCount > 0 ? borderSum / borderCount : 0.35;
  const centerMean = centerCount > 0 ? centerSum / centerCount : 0.5;
  // Detect dark-subject-on-bright-backdrop vs bright-subject-on-dark-backdrop
  const isBacklitSilhouette = centerMean < borderMean + 0.05;

  // 2. Sobel 3x3 edge detection on luminance
  for (let y = 0; y < height; y++) {
    const ym = Math.max(0, y - 1);
    const yp = Math.min(height - 1, y + 1);
    for (let x = 0; x < width; x++) {
      const xm = Math.max(0, x - 1);
      const xp = Math.min(width - 1, x + 1);

      const tl = luminance[ym * width + xm];
      const tc = luminance[ym * width + x];
      const tr = luminance[ym * width + xp];
      const ml = luminance[y * width + xm];
      const mr = luminance[y * width + xp];
      const bl = luminance[yp * width + xm];
      const bc = luminance[yp * width + x];
      const br = luminance[yp * width + xp];

      const gx = -tl - 2 * ml - bl + tr + 2 * mr + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      const mag = Math.min(1, Math.hypot(gx, gy) * 1.45);

      const idx = y * width + x;
      edges[idx] = mag;
      gradX[idx] = Math.max(-1, Math.min(1, gx));
      gradY[idx] = Math.max(-1, Math.min(1, gy));
    }
  }

  // Smooth edge envelope to help foreground silhouette relief stand out cleanly
  const softEdges = blurFloatMap(edges, width, height, 4);

  // 3. Depth estimation approximation:
  // Combines luminance, vertical gradient (ground closer -> sky farther),
  // radial center weighting, and silhouette foreground salience.
  const rawDepth = new Float32Array(count);
  for (let y = 0; y < height; y++) {
    const vTopDown = y / (height - 1); // 0 = top (far sky), 1 = bottom (near ground)
    const verticalGrad = Math.pow(vTopDown, 0.85);

    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const u = x / (width - 1);
      const nx = (u - 0.5) * 2;
      const ny = (vTopDown - 0.54) * 2; // slight subject bias toward lower-center
      const radial = Math.exp(-(nx * nx + ny * ny) / 0.68);

      const lum = luminance[idx];
      // Foreground salience: dark silhouetted figures against bright halos OR bright subjects on dark backgrounds
      const darkSubjectCue = smoothstep(0.55, 0.14, lum) * radial;
      const contrastCue = Math.abs(lum - borderMean);
      const lumTerm = isBacklitSilhouette
        ? 0.48 * darkSubjectCue + 0.25 * lum + 0.27 * contrastCue
        : 0.62 * lum + 0.38 * contrastCue;

      rawDepth[idx] = clamp01(
        0.44 * lumTerm + 0.28 * radial + 0.20 * verticalGrad + 0.16 * softEdges[idx]
      );
    }
  }

  // Smooth depth map in 2 passes for clean sculptural Z-displacement
  const depthPass1 = blurFloatMap(rawDepth, width, height, 3);
  const depthSmoothed = blurFloatMap(depthPass1, width, height, 2);

  // Normalize depth range to [0.04..0.98] while preserving subtle original micro-relief
  let dMin = 1;
  let dMax = 0;
  for (let i = 0; i < count; i++) {
    const v = depthSmoothed[i] * 0.82 + rawDepth[i] * 0.18;
    depthSmoothed[i] = v;
    if (v < dMin) dMin = v;
    if (v > dMax) dMax = v;
  }
  const dSpan = Math.max(0.001, dMax - dMin);
  for (let i = 0; i < count; i++) {
    depthSmoothed[i] = 0.04 + ((depthSmoothed[i] - dMin) / dSpan) * 0.94;
  }

  // 4. Pack WebGL textures (bottom-to-top for DataTextures so UV matches CanvasTexture!)
  const lumBytes = new Uint8Array(count * 4);
  const depthBytes = new Uint8Array(count * 4);
  const edgeBytes = new Uint8Array(count * 4);

  for (let dstY = 0; dstY < height; dstY++) {
    const srcY = height - 1 - dstY; // flip to match OpenGL UV v=0 bottom
    for (let x = 0; x < width; x++) {
      const srcIdx = srcY * width + x;
      const dstP = (dstY * width + x) * 4;

      const lByte = Math.round(clamp01(luminance[srcIdx]) * 255);
      lumBytes[dstP] = lByte;
      lumBytes[dstP + 1] = lByte;
      lumBytes[dstP + 2] = lByte;
      lumBytes[dstP + 3] = 255;

      const dByte = Math.round(clamp01(depthSmoothed[srcIdx]) * 255);
      depthBytes[dstP] = dByte;
      depthBytes[dstP + 1] = dByte;
      depthBytes[dstP + 2] = dByte;
      depthBytes[dstP + 3] = 255;

      const eByte = Math.round(clamp01(edges[srcIdx]) * 255);
      const gxByte = Math.round(clamp01(gradX[srcIdx] * 0.5 + 0.5) * 255);
      const gyByte = Math.round(clamp01(-gradY[srcIdx] * 0.5 + 0.5) * 255); // flipped Y derivative
      const seByte = Math.round(clamp01(softEdges[srcIdx]) * 255);
      edgeBytes[dstP] = eByte;
      edgeBytes[dstP + 1] = gxByte;
      edgeBytes[dstP + 2] = gyByte;
      edgeBytes[dstP + 3] = seByte;
    }
  }

  const colorTexture = new THREE.CanvasTexture(canvas);
  colorTexture.colorSpace = THREE.SRGBColorSpace;
  colorTexture.wrapS = THREE.ClampToEdgeWrapping;
  colorTexture.wrapT = THREE.ClampToEdgeWrapping;
  colorTexture.minFilter = THREE.LinearFilter;
  colorTexture.magFilter = THREE.LinearFilter;
  colorTexture.needsUpdate = true;

  const luminanceTexture = createDataTextureFromRGBA(lumBytes, width, height);
  const depthTexture = createDataTextureFromRGBA(depthBytes, width, height);
  const edgeTexture = createDataTextureFromRGBA(edgeBytes, width, height);

  const finalSourceUrl = sourceUrl ?? canvas.toDataURL('image/png');
  const id = `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  return {
    id,
    sourceUrl: finalSourceUrl,
    label,
    width,
    height,
    aspect: width / height,
    colorTexture,
    luminanceTexture,
    depthTexture,
    edgeTexture,
    raw: {
      width,
      height,
      rgba,
      luminance,
      depth: depthSmoothed,
      edges,
      gradX,
      gradY,
    },
    dispose: () => {
      colorTexture.dispose();
      luminanceTexture.dispose();
      depthTexture.dispose();
      edgeTexture.dispose();
    },
  };
}

export function createDefaultSpecimenMaps(): SpecimenMaps {
  const defaultCanvas = generateDefaultSpecimenCanvas(768);
  const sourceUrl = defaultCanvas.toDataURL('image/png');
  return processImageSourceToMaps(defaultCanvas, 'PARK TRICYCLE // PROCEDURAL PLATE', sourceUrl);
}

export function loadSpecimenFromFile(file: File): Promise<SpecimenMaps> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onload = () => {
        try {
          const maps = processImageSourceToMaps(img, file.name.toUpperCase(), dataUrl);
          resolve(maps);
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => reject(new Error('Unsupported or corrupted image file'));
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Sample a top-down Float32Array map using OpenGL UV coordinates (u: 0..1 left-right, v: 0..1 bottom-top)
 */
export function sampleFloatMapUV(
  map: Float32Array,
  width: number,
  height: number,
  u: number,
  v: number
): number {
  const x = clamp01(u) * (width - 1);
  const y = clamp01(1 - v) * (height - 1);
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(width - 1, x0 + 1);
  const y1 = Math.min(height - 1, y0 + 1);
  const fx = x - x0;
  const fy = y - y0;

  const v00 = map[y0 * width + x0];
  const v10 = map[y0 * width + x1];
  const v01 = map[y1 * width + x0];
  const v11 = map[y1 * width + x1];

  return (v00 * (1 - fx) + v10 * fx) * (1 - fy) + (v01 * (1 - fx) + v11 * fx) * fy;
}

/**
 * Compute world-space plane dimensions fitted comfortably inside the 3D gallery stage
 */
export function getGalleryPlaneSize(aspect: number, maxDim = 2.45): { w: number; h: number } {
  if (aspect >= 1) {
    return { w: maxDim, h: maxDim / aspect };
  }
  return { w: maxDim * aspect, h: maxDim };
}

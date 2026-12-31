import * as THREE from 'three';
import type { MediumContext, MediumInstance } from '../types';
import { getGalleryPlaneSize, sampleFloatMapUV } from '../utils/imageProcessor';
import { createCornerBrackets, disposeObject3D } from '../utils/dispose';
import { NOISE_GLSL } from '../shaders/common';

/**
 * MEDIUM 04 // LIDAR STIPPLED POINT-CLOUD SCAN
 * 48,400+ glowing white/silver THREE.Points converted from image depth & luminance,
 * suspended in pitch black, breathing with spatial telemetry waves and scattering on cursor perturbation.
 */
export function createLidarCloudMedium(ctx: MediumContext): MediumInstance {
  const { scene, maps } = ctx;
  const root = new THREE.Group();
  scene.add(root);

  const sharedTextures = new Set<THREE.Texture>([
    maps.colorTexture,
    maps.luminanceTexture,
    maps.depthTexture,
    maps.edgeTexture,
  ]);

  const { w, h } = getGalleryPlaneSize(maps.aspect, 2.45);

  // Stratified 220 x 220 = 48,400 points (exceeds 40,000+ requirement cleanly at 60fps!)
  const cols = 220;
  const rows = 220;
  const count = cols * rows;

  const positions = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const tones = new Float32Array(count * 4); // x: lum, y: depth, z: edge, w: seed

  let idx = 0;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      // Micro-jittered LiDAR sampling pattern so there is no harsh Moiré grid aliasing
      const jx = (Math.random() - 0.5) / cols;
      const jy = (Math.random() - 0.5) / rows;
      const u = Math.max(0, Math.min(1, (col + 0.5) / cols + jx));
      const v = Math.max(0, Math.min(1, (row + 0.5) / rows + jy));

      const lum = sampleFloatMapUV(maps.raw.luminance, maps.width, maps.height, u, v);
      const depth = sampleFloatMapUV(maps.raw.depth, maps.width, maps.height, u, v);
      const edge = sampleFloatMapUV(maps.raw.edges, maps.width, maps.height, u, v);

      positions[idx * 3 + 0] = (u - 0.5) * w;
      positions[idx * 3 + 1] = (v - 0.5) * h;
      positions[idx * 3 + 2] = 0;

      uvs[idx * 2 + 0] = u;
      uvs[idx * 2 + 1] = v;

      tones[idx * 4 + 0] = lum;
      tones[idx * 4 + 1] = depth;
      tones[idx * 4 + 2] = edge;
      tones[idx * 4 + 3] = Math.random();
      idx++;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aUv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('aTone', new THREE.BufferAttribute(tones, 4));

  const uniforms = {
    uColorMap: { value: maps.colorTexture },
    uTime: { value: 0 },
    uLucidity: { value: 0.65 },
    uDepth: { value: 0.62 },
    uMist: { value: 0.48 },
    uDrift: { value: 0.45 },
    uPointer3D: { value: new THREE.Vector3(99, 99, 0) },
    uPointerActive: { value: 0 },
    uPointerSpeed: { value: 0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      ${NOISE_GLSL}
      attribute vec2 aUv;
      attribute vec4 aTone; // lum, depth, edge, seed

      uniform float uTime;
      uniform float uLucidity;
      uniform float uDepth;
      uniform float uMist;
      uniform float uDrift;
      uniform vec3 uPointer3D;
      uniform float uPointerActive;
      uniform float uPointerSpeed;
      uniform float uPixelRatio;

      varying vec2 vUv;
      varying float vLum;
      varying float vEdge;
      varying float vDepth;
      varying float vScatter;
      varying float vScanGlow;

      void main() {
        vUv = aUv;
        float lum = aTone.x;
        float dep = aTone.y;
        float edge = aTone.z;
        float seed = aTone.w;

        vLum = lum;
        vEdge = edge;
        vDepth = dep;

        vec3 p = position;
        // Z-elevation from depth + crisp contour lift along silhouette edges
        p.z = (dep - 0.44) * (0.18 + uDepth * 1.05) + edge * 0.12 * uDepth;

        // Smooth lucidity dispersion: razor-sharp LiDAR reconstruction at high lucidity,
        // dissolving poetically into a cosmic point cloud as lucidity decreases
        float t = uTime * (0.22 + uDrift * 0.85);
        float disperse = pow(1.0 - uLucidity, 1.85) * 0.42;
        vec3 driftDir = vec3(
          snoise(vec3(p.xy * 1.45, t * 0.35 + seed * 3.0)),
          snoise(vec3(p.xy * 1.45 + 13.7, t * 0.35 + seed * 3.0)),
          snoise(vec3(p.xy * 1.25 + 29.1, t * 0.35))
        );
        p += driftDir * (0.005 + disperse * (0.45 + (1.0 - edge) * 0.85));

        // Gentle organic spatial breathing wave
        p.z += sin(t * 1.2 + p.x * 2.0 - p.y * 1.5) * (0.015 + uDrift * 0.03);

        // Cursor repulsion & ethereal scatter vortex (activates only when pointer interacts)
        vec3 delta = p - uPointer3D;
        float dXY = length(delta.xy);
        float radius = 0.28 + uMist * 0.14;
        float influence = exp(-(dXY * dXY) / (radius * radius * 0.42)) * uPointerActive;
        float burst = influence * (0.14 + uPointerSpeed * 0.38);
        vec2 dir2 = dXY > 0.001 ? normalize(delta.xy) : vec2(cos(seed * 6.28), sin(seed * 6.28));
        vec2 perp = vec2(-dir2.y, dir2.x);
        p.xy += (dir2 * 0.68 + perp * 0.45 * (seed - 0.5)) * burst;
        p.z += influence * (0.18 + (seed - 0.5) * 0.42) * (0.4 + uPointerSpeed);
        vScatter = influence;

        // Subtle periodic LiDAR laser rangefinder pulse sweeping vertically
        float scanLineY = (fract(uTime * (0.12 + uDrift * 0.22)) - 0.5) * 2.8;
        vScanGlow = exp(-pow((p.y - scanLineY) * 10.0, 2.0));

        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        float toneSize = mix(1.4, 3.2, lum * 0.62 + edge * 0.55);
        float baseSize = toneSize + uMist * 1.0 + vScanGlow * 0.85 + influence * 1.2;
        gl_PointSize = clamp(baseSize * uPixelRatio * (3.15 / max(0.6, -mvPos.z)), 1.1, 11.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uColorMap;
      uniform float uLucidity;
      uniform float uMist;

      varying vec2 vUv;
      varying float vLum;
      varying float vEdge;
      varying float vDepth;
      varying float vScatter;
      varying float vScanGlow;

      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0) discard;

        // Crisp stippled laser point core + soft silver mist halo
        float core = smoothstep(0.68, 0.0, d);
        float halo = exp(-d * d * mix(6.0, 2.5, uMist)) * (0.28 + uMist * 0.55);

        vec3 srcCol = texture2D(uColorMap, vUv).rgb;
        // Archival silver-white LiDAR stippling with subtle photographic tonal warmth
        vec3 silver = mix(vec3(0.74, 0.80, 0.88), vec3(1.0, 0.99, 0.97), vDepth * 0.6 + vEdge * 0.4);
        vec3 col = mix(silver, mix(silver, srcCol * 1.32 + 0.16, 0.48), uLucidity);
        // Highlight silhouette contours crisply in luminous white-silver
        col += vec3(0.92, 0.96, 1.0) * (vEdge * 0.55 + vScanGlow * 0.28 + vScatter * 0.45);

        // Preserve stark silhouette contrast: bright park light + luminous contour edges pop sharply
        float lumSignal = smoothstep(0.06, 0.92, vLum);
        float visibility = max(lumSignal * 0.95, vEdge * 1.15);
        float alpha = (core * 0.88 + halo * 0.36) * (0.05 + visibility * 0.78 + vScanGlow * 0.12);

        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.96));
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  root.add(points);

  // Archival telemetry bounding corners around the LiDAR scan volume
  const brackets = createCornerBrackets(w + 0.24, h + 0.24, 1.15, 0.14, 0xffffff, 0.35);
  root.add(brackets);

  const raycaster = new THREE.Raycaster();
  const hitPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const hitPoint = new THREE.Vector3();
  const smoothPointer = new THREE.Vector3(99, 99, 0);
  let smoothSpeed = 0;
  let pointerActive = 0;
  let lastPtrX = 0;
  let lastPtrY = 0;
  let hasMovedPointer = false;

  return {
    update: (dt, elapsed, params, pointer, pointerVel, camera) => {
      uniforms.uTime.value = elapsed;
      uniforms.uLucidity.value = params.lucidity;
      uniforms.uDepth.value = params.depth;
      uniforms.uMist.value = params.mist;
      uniforms.uDrift.value = params.drift;

      const moved = Math.hypot(pointer.x - lastPtrX, pointer.y - lastPtrY) > 0.0015;
      if (moved) {
        hasMovedPointer = true;
        lastPtrX = pointer.x;
        lastPtrY = pointer.y;
      }

      // Engage scatter smoothly while actively perturbing with cursor, then settle back to pristine scan
      const targetActive = hasMovedPointer ? (moved ? 1.0 : Math.max(0, pointerActive - dt * 0.45)) : 0.0;
      pointerActive += (targetActive - pointerActive) * Math.min(1, dt * 8);
      uniforms.uPointerActive.value = pointerActive;

      if (hasMovedPointer) {
        raycaster.setFromCamera(pointer, camera);
        if (raycaster.ray.intersectPlane(hitPlane, hitPoint)) {
          const inv = root.matrixWorld.clone().invert();
          hitPoint.applyMatrix4(inv);
          const lerp = 1 - Math.exp(-Math.min(0.1, dt) * 14);
          if (smoothPointer.x > 50) {
            smoothPointer.copy(hitPoint);
          } else {
            smoothPointer.lerp(hitPoint, lerp);
          }
        }
      }
      const speedTarget = Math.min(2.0, pointerVel.length() * 8.0);
      smoothSpeed += (speedTarget - smoothSpeed) * Math.min(1, dt * 8);

      uniforms.uPointer3D.value.copy(smoothPointer);
      uniforms.uPointerSpeed.value = smoothSpeed;
    },
    dispose: () => {
      scene.remove(root);
      disposeObject3D(root, sharedTextures);
    },
  };
}

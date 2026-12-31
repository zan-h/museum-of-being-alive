import * as THREE from 'three';
import type { MediumContext, MediumInstance } from '../types';
import { getGalleryPlaneSize } from '../utils/imageProcessor';
import { createCornerBrackets, disposeObject3D } from '../utils/dispose';

/**
 * MEDIUM 06 // RUTT-ETRA SCANLINE RELIEF (ANALOG VIDEO SYNTHESIS)
 * 210 horizontal 3D THREE.Line contour strips displaced along the Z-axis by pixel luminance,
 * layered across R/G/B CRT phosphor passes with smooth analog wave drift, depth fog fade,
 * and chromatic aberration split.
 */
export function createRuttEtraMedium(ctx: MediumContext): MediumInstance {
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
  const LINE_COUNT = 210;
  const COLS = 196;

  // Shared uniforms updated every frame
  const sharedUniforms = {
    uColorMap: { value: maps.colorTexture },
    uLumMap: { value: maps.luminanceTexture },
    uDepthMap: { value: maps.depthTexture },
    uEdgeMap: { value: maps.edgeTexture },
    uTime: { value: 0 },
    uLucidity: { value: 0.65 },
    uDepth: { value: 0.62 },
    uMist: { value: 0.48 },
    uDrift: { value: 0.45 },
    uPointer: { value: new THREE.Vector2(0, 0) },
    uPointerSpeed: { value: 0 },
  };

  const makeChannelMaterial = (channelTint: THREE.Vector3, channelShift: number) =>
    new THREE.ShaderMaterial({
      uniforms: {
        ...sharedUniforms,
        uChannelTint: { value: channelTint },
        uChannelShift: { value: channelShift },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec2 aUv;
        uniform sampler2D uLumMap;
        uniform sampler2D uDepthMap;
        uniform sampler2D uEdgeMap;
        uniform float uTime;
        uniform float uLucidity;
        uniform float uDepth;
        uniform float uMist;
        uniform float uDrift;
        uniform vec2 uPointer;
        uniform float uPointerSpeed;
        uniform float uChannelShift;

        varying vec2 vUv;
        varying float vLum;
        varying float vEdge;
        varying float vDepthFade;

        void main() {
          float splitScale = (0.002 + uMist * 0.011 + uPointerSpeed * 0.012) * uChannelShift;
          vec2 sampleUv = clamp(aUv + vec2(splitScale, splitScale * 0.25), 0.001, 0.999);
          vUv = sampleUv;

          float lum = texture2D(uLumMap, sampleUv).r;
          float dep = texture2D(uDepthMap, sampleUv).r;
          float edge = texture2D(uEdgeMap, sampleUv).r;
          vLum = lum;
          vEdge = edge;

          // Analog Rutt-Etra voltage deflection: luminance drives Z-elevation + subtle Y modulation
          float speed = 0.4 + uDrift * 2.1;
          float wave1 = sin(aUv.x * 7.5 + aUv.y * 12.0 - uTime * speed) * 0.025;
          float wave2 = cos(aUv.y * 28.0 + uTime * speed * 0.7) * 0.012;
          float analogNoise = (1.0 - uLucidity) * (wave1 * 3.8 + wave2 * 2.8);

          // Cursor electromagnetic yoke deflection
          vec2 pWorld = uPointer * vec2(1.25, 1.25);
          float cDist = length(position.xy - pWorld);
          float yoke = exp(-cDist * cDist * 4.5);

          vec3 pos = position;
          pos.x += uChannelShift * (0.005 + uMist * 0.022 + uPointerSpeed * 0.03);
          pos.y += (lum - 0.5) * 0.035 * uDepth + analogNoise * 0.35;

          float zSignal = mix(lum, lum * 0.65 + dep * 0.35, 0.45);
          pos.z = (zSignal - 0.38) * (0.18 + uDepth * 1.15)
                + wave1 * (0.4 + uDrift)
                + analogNoise
                + yoke * (0.28 + uPointerSpeed * 0.35)
                + uChannelShift * 0.015 * uMist;

          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          // Smooth CRT depth fog fade
          vDepthFade = smoothstep(-5.8, -1.5, mvPos.z);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uColorMap;
        uniform vec3 uChannelTint;
        uniform float uLucidity;
        uniform float uMist;

        varying vec2 vUv;
        varying float vLum;
        varying float vEdge;
        varying float vDepthFade;

        void main() {
          vec3 srcCol = texture2D(uColorMap, vUv).rgb;
          // Pure silver/white phosphor modulated by channel mask + optional warm color hint
          vec3 phosphor = mix(vec3(0.95), srcCol * 1.25 + 0.12, uLucidity * 0.45) * uChannelTint;

          // Suppress dim outer scan noise while keeping high-luminance & silhouette contours glowing
          float signal = max(vLum * 0.92, vEdge * 0.85);
          float edgeFade = smoothstep(0.0, 0.05, vUv.x) * smoothstep(0.0, 0.05, 1.0 - vUv.x);
          float alpha = (0.12 + signal * 0.82) * edgeFade * vDepthFade * (0.68 + uMist * 0.32);

          gl_FragColor = vec4(phosphor * (0.65 + signal * 0.7), clamp(alpha, 0.0, 0.98));
        }
      `,
    });

  // 3 additive RGB phosphor channel materials (sum to crisp white/silver when aligned)
  const matR = makeChannelMaterial(new THREE.Vector3(1.0, 0.14, 0.16), -1.0);
  const matG = makeChannelMaterial(new THREE.Vector3(0.14, 1.0, 0.24), 0.0);
  const matB = makeChannelMaterial(new THREE.Vector3(0.16, 0.32, 1.0), 1.0);

  // Build 210 genuine horizontal THREE.Line contour strips (sharing row geometry across R/G/B)
  const rowGeometries: THREE.BufferGeometry[] = [];
  for (let row = 0; row < LINE_COUNT; row++) {
    const v = row / (LINE_COUNT - 1);
    const y = (v - 0.5) * h;

    const positions = new Float32Array(COLS * 3);
    const uvs = new Float32Array(COLS * 2);

    for (let col = 0; col < COLS; col++) {
      const u = col / (COLS - 1);
      positions[col * 3 + 0] = (u - 0.5) * w;
      positions[col * 3 + 1] = y;
      positions[col * 3 + 2] = 0;
      uvs[col * 2 + 0] = u;
      uvs[col * 2 + 1] = v;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aUv', new THREE.BufferAttribute(uvs, 2));
    rowGeometries.push(geo);

    root.add(new THREE.Line(geo, matR));
    root.add(new THREE.Line(geo, matG));
    root.add(new THREE.Line(geo, matB));
  }

  // Minimalist oscilloscope corner brackets
  const brackets = createCornerBrackets(w + 0.26, h + 0.26, 0.72, 0.13, 0xffffff, 0.32);
  root.add(brackets);

  let smoothVel = 0;

  return {
    update: (dt, elapsed, params, pointer, pointerVel) => {
      sharedUniforms.uTime.value = elapsed;
      sharedUniforms.uLucidity.value = params.lucidity;
      sharedUniforms.uDepth.value = params.depth;
      sharedUniforms.uMist.value = params.mist;
      sharedUniforms.uDrift.value = params.drift;
      sharedUniforms.uPointer.value.copy(pointer);

      const targetVel = Math.min(2.0, pointerVel.length() * 6.0);
      smoothVel += (targetVel - smoothVel) * Math.min(1, dt * 8);
      sharedUniforms.uPointerSpeed.value = smoothVel;

      // Subtle CRT cathode screen slight angle sway
      root.rotation.y = Math.sin(elapsed * 0.22 * (0.5 + params.drift)) * 0.09 + pointer.x * 0.1;
      root.rotation.x = -pointer.y * 0.06;
    },
    dispose: () => {
      scene.remove(root);
      for (const g of rowGeometries) g.dispose();
      matR.dispose();
      matG.dispose();
      matB.dispose();
      disposeObject3D(root, sharedTextures);
    },
  };
}

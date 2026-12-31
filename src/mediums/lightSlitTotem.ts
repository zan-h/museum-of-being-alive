import * as THREE from 'three';
import type { MediumContext, MediumInstance } from '../types';
import { getGalleryPlaneSize } from '../utils/imageProcessor';
import { disposeObject3D } from '../utils/dispose';
import { NOISE_GLSL } from '../shaders/common';

/**
 * MEDIUM 05 // SUSPENDED FROSTED-GLASS LIGHT-SLIT TOTEM (TURRELL / ELIASSON STYLE)
 * 24 spaced translucent frosted-acrylic panes slicing the image's luminance & depth bands
 * in 3D Z-depth, with shifting volumetric light shafts and colored spectral caustics.
 */
export function createLightSlitTotemMedium(ctx: MediumContext): MediumInstance {
  const { scene, maps } = ctx;
  const root = new THREE.Group();
  scene.add(root);

  const sharedTextures = new Set<THREE.Texture>([
    maps.colorTexture,
    maps.luminanceTexture,
    maps.depthTexture,
    maps.edgeTexture,
  ]);

  const { w, h } = getGalleryPlaneSize(maps.aspect, 2.25);
  const SLICE_COUNT = 24;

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
  };

  // 1. 24 Suspended Translucent Frosted-Acrylic Panes
  const paneGeo = new THREE.PlaneGeometry(w, h);
  const panes: THREE.Mesh[] = [];
  const paneEdges: THREE.LineSegments[] = [];
  const edgeGeo = new THREE.EdgesGeometry(paneGeo);

  for (let i = 0; i < SLICE_COUNT; i++) {
    const sliceNorm = i / (SLICE_COUNT - 1); // 0 = back, 1 = front

    const paneMat = new THREE.ShaderMaterial({
      uniforms: {
        ...sharedUniforms,
        uSliceNorm: { value: sliceNorm },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        ${NOISE_GLSL}
        uniform sampler2D uColorMap;
        uniform sampler2D uLumMap;
        uniform sampler2D uDepthMap;
        uniform sampler2D uEdgeMap;
        uniform float uSliceNorm;
        uniform float uTime;
        uniform float uLucidity;
        uniform float uMist;
        uniform float uDrift;
        uniform vec2 uPointer;

        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vNormal;

        // Turrell / Eliasson atmospheric spectral palette shifting with angle & depth slice
        vec3 spectralPalette(float t) {
          vec3 a = vec3(0.55, 0.50, 0.56);
          vec3 b = vec3(0.45, 0.40, 0.44);
          vec3 c = vec3(1.0, 0.9, 0.8);
          vec3 d = vec3(0.05, 0.20, 0.42);
          return a + b * cos(6.28318 * (c * t + d));
        }

        void main() {
          vec3 V = normalize(cameraPosition - vWorldPos);
          float viewAngle = 1.0 - abs(dot(normalize(vNormal), V));

          float lum = texture2D(uLumMap, vUv).r;
          float dep = texture2D(uDepthMap, vUv).r;
          float edge = texture2D(uEdgeMap, vUv).r;
          vec3 srcCol = texture2D(uColorMap, vUv).rgb;

          // Blend luminance band slicing with subtle depth stratification
          float strataMetric = mix(lum, dep * 0.55 + lum * 0.45, 0.42);
          float bandWidth = mix(0.16, 0.068, uLucidity) + uMist * 0.04;
          float bandMask = exp(-pow((strataMetric - uSliceNorm) / bandWidth, 2.0));

          // Animated caustic interference ripples inside the frosted glass
          float t = uTime * (0.22 + uDrift * 0.75);
          float caustic1 = fbm2(vUv * 4.5 + vec2(t * 0.4, uSliceNorm * 2.1 + viewAngle));
          float caustic2 = sin((vUv.x * 8.0 + vUv.y * 5.0) + caustic1 * 4.5 - t * 1.4 + uSliceNorm * 6.0);
          float caustic = smoothstep(0.35, 0.98, caustic2 * 0.5 + 0.5) * (0.25 + viewAngle * 1.2 + uMist * 0.6);

          // Spectral dispersion color shifts smoothly as the viewer orbits around the stack
          float spectralPhase = uSliceNorm * 0.78 + viewAngle * 0.65 + uPointer.x * 0.18 + t * 0.06;
          vec3 causticCol = spectralPalette(spectralPhase);
          vec3 toneCol = mix(causticCol, srcCol * 1.15 + causticCol * 0.25, uLucidity * 0.68);

          // Frosted acrylic perimeter bevel catching light like an illuminated glass slab
          vec2 bDist = min(vUv, 1.0 - vUv);
          float border = smoothstep(0.014, 0.0, min(bDist.x, bDist.y));
          float innerFrosted = 0.012 + viewAngle * 0.025;

          vec3 col = toneCol * (bandMask * (0.14 + edge * 0.14) + caustic * bandMask * 0.09);
          col += mix(vec3(0.95, 0.97, 1.0), causticCol, 0.55) * border * (0.12 + viewAngle * 0.34);
          col += causticCol * innerFrosted * (0.28 + uMist * 0.45);

          // Soft internal light slit glow running horizontally
          float slit = exp(-pow((vUv.y - 0.5 - sin(t * 0.5 + uSliceNorm * 3.14) * 0.28) * 14.0, 2.0));
          col += causticCol * slit * (0.04 + uMist * 0.07) * (0.4 + viewAngle);

          float alpha = clamp(bandMask * 0.22 + border * 0.26 + innerFrosted + caustic * bandMask * 0.08, 0.0, 0.65);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const pane = new THREE.Mesh(paneGeo, paneMat);
    root.add(pane);
    panes.push(pane);

    // Delicate luminous acrylic edge outline on every 3rd pane + outer caps
    const edgeMat = new THREE.LineBasicMaterial({
      color: new THREE.Color().setHSL(0.08 + sliceNorm * 0.48, 0.32, 0.78),
      transparent: true,
      opacity: i === 0 || i === SLICE_COUNT - 1 ? 0.36 : 0.11,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const edgeLine = new THREE.LineSegments(edgeGeo, edgeMat);
    root.add(edgeLine);
    paneEdges.push(edgeLine);
  }

  // 2. Volumetric Light Shafts intersecting the 24-pane glass totem
  const shaftCount = 6;
  const shaftGeo = new THREE.PlaneGeometry(w * 1.45, h * 1.85);
  const shaftUniforms = {
    uTime: { value: 0 },
    uMist: { value: 0.48 },
    uDrift: { value: 0.45 },
  };
  const shafts: THREE.Mesh[] = [];
  for (let i = 0; i < shaftCount; i++) {
    const t = i / (shaftCount - 1);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: shaftUniforms.uTime,
        uMist: shaftUniforms.uMist,
        uDrift: shaftUniforms.uDrift,
        uPhase: { value: i * 1.37 },
        uColor: { value: new THREE.Color().setHSL(0.08 + t * 0.5, 0.52, 0.65) },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uMist;
        uniform float uDrift;
        uniform float uPhase;
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          float speed = 0.2 + uDrift * 0.7;
          float beamCenter = 0.5 + sin(uTime * speed + uPhase) * 0.28;
          float beam = exp(-pow((vUv.x - beamCenter) * 6.5, 2.0));
          float vFade = smoothstep(0.0, 0.42, vUv.y) * smoothstep(1.0, 0.12, vUv.y);
          float alpha = beam * vFade * (0.04 + uMist * 0.14);
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });
    const mesh = new THREE.Mesh(shaftGeo, mat);
    mesh.position.set((t - 0.5) * 0.85, 0.2, (t - 0.5) * 1.2);
    mesh.rotation.z = -0.22 + t * 0.12;
    mesh.rotation.y = (t - 0.5) * 0.55;
    root.add(mesh);
    shafts.push(mesh);
  }

  // 3. Minimalist gallery suspension wires holding the glass stack from above
  const wirePts: number[] = [];
  const wireX = w * 0.48;
  const topY = h * 0.5;
  wirePts.push(-wireX, topY, -0.7, -wireX, topY + 2.5, -0.7);
  wirePts.push(wireX, topY, -0.7, wireX, topY + 2.5, -0.7);
  wirePts.push(-wireX, topY, 0.7, -wireX, topY + 2.5, 0.7);
  wirePts.push(wireX, topY, 0.7, wireX, topY + 2.5, 0.7);
  const wireGeo = new THREE.BufferGeometry();
  wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wirePts, 3));
  const suspensionWires = new THREE.LineSegments(
    wireGeo,
    new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16 })
  );
  root.add(suspensionWires);

  return {
    update: (_dt, elapsed, params, pointer) => {
      sharedUniforms.uTime.value = elapsed;
      sharedUniforms.uLucidity.value = params.lucidity;
      sharedUniforms.uDepth.value = params.depth;
      sharedUniforms.uMist.value = params.mist;
      sharedUniforms.uDrift.value = params.drift;
      sharedUniforms.uPointer.value.copy(pointer);

      shaftUniforms.uTime.value = elapsed;
      shaftUniforms.uMist.value = params.mist;
      shaftUniforms.uDrift.value = params.drift;

      // Dynamic Z-spacing controlled by Depth slider
      const totalSpan = 0.28 + params.depth * 1.72;
      for (let i = 0; i < SLICE_COUNT; i++) {
        const t = i / (SLICE_COUNT - 1) - 0.5;
        const z = t * totalSpan;
        panes[i].position.z = z;
        paneEdges[i].position.z = z;
      }

      // Gentle hypnotic totem sway + subtle cursor parallax
      root.rotation.y = Math.sin(elapsed * (0.2 + params.drift * 0.45)) * 0.14 + pointer.x * 0.16;
      root.rotation.x = -pointer.y * 0.08;
    },
    dispose: () => {
      scene.remove(root);
      disposeObject3D(root, sharedTextures);
    },
  };
}

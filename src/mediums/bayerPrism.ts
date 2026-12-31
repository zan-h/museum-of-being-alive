import * as THREE from 'three';
import type { MediumContext, MediumInstance } from '../types';
import { getGalleryPlaneSize } from '../utils/imageProcessor';
import { createCornerBrackets, disposeObject3D } from '../utils/dispose';

/**
 * MEDIUM 09 // 1-BIT BAYER ORDERED DITHERING + REFRACTIVE GLASS LENS
 * Crisp 8x8 Bayer matrix ordered dithering in high-contrast monochrome silver,
 * overlaid with an interactive, cursor-following 3D refractive glass prism lens
 * producing optical magnification and subtle spectral chromatic dispersion at its edges.
 */
export function createBayerPrismMedium(ctx: MediumContext): MediumInstance {
  const { scene, maps } = ctx;
  const root = new THREE.Group();
  scene.add(root);

  const sharedTextures = new Set<THREE.Texture>([
    maps.colorTexture,
    maps.luminanceTexture,
    maps.depthTexture,
    maps.edgeTexture,
  ]);

  const { w, h } = getGalleryPlaneSize(maps.aspect, 2.38);

  const sharedUniforms = {
    uColorMap: { value: maps.colorTexture },
    uLumMap: { value: maps.luminanceTexture },
    uEdgeMap: { value: maps.edgeTexture },
    uDepthMap: { value: maps.depthTexture },
    uResolution: { value: new THREE.Vector2(maps.width, maps.height) },
    uTime: { value: 0 },
    uLucidity: { value: 0.65 },
    uDepth: { value: 0.62 },
    uMist: { value: 0.48 },
    uDrift: { value: 0.45 },
    uLensUv: { value: new THREE.Vector2(0.5, 0.5) },
    uLensRadius: { value: 0.21 },
  };

  // 1. Archival 1-Bit 8x8 Bayer Matrix Ordered Dither Plate
  const plateGeo = new THREE.PlaneGeometry(w, h);
  const plateMat = new THREE.ShaderMaterial({
    uniforms: sharedUniforms,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uColorMap;
      uniform sampler2D uLumMap;
      uniform sampler2D uEdgeMap;
      uniform float uTime;
      uniform float uLucidity;
      uniform float uDepth;
      uniform float uMist;
      uniform float uDrift;
      uniform vec2 uLensUv;
      uniform float uLensRadius;

      varying vec2 vUv;

      // Exact recursive 8x8 Bayer ordered dithering threshold in [0..1)
      float bayer2(vec2 a) {
        a = floor(a);
        return fract(a.x * 0.5 + a.y * a.y * 0.75);
      }
      float bayer4(vec2 a) {
        return bayer2(0.5 * a) * 0.25 + bayer2(a);
      }
      float bayer8(vec2 a) {
        return bayer4(0.5 * a) * 0.25 + bayer2(a);
      }

      float sampleDithered(vec2 uv, float cellCount) {
        vec2 gridUv = (floor(uv * cellCount) + 0.5) / cellCount;
        float lum = texture2D(uLumMap, clamp(gridUv, 0.001, 0.999)).r;
        float edge = texture2D(uEdgeMap, clamp(gridUv, 0.001, 0.999)).r;
        // High-contrast silver halftone curve with crisp silhouette edge lift
        float contrastLum = clamp((lum - 0.5) * (1.2 + uLucidity * 0.45) + 0.5 + edge * 0.08, 0.0, 1.0);
        float thresh = bayer8(floor(uv * cellCount));
        return step(thresh, contrastLum);
      }

      void main() {
        // Matrix pixel density responds to Lucidity (bold Y2K 1-bit <-> micro archival halftone)
        float cells = mix(96.0, 290.0, uLucidity);

        // Refractive lens optics projected onto the plate beneath the hovering glass prism
        vec2 delta = vUv - uLensUv;
        float dist = length(delta);
        float rNorm = dist / uLensRadius;

        vec3 col;
        if (rNorm < 1.0) {
          // Spherical + faceted prism refraction with Cauchy chromatic dispersion at edges
          float dome = sqrt(max(0.001, 1.0 - rNorm * rNorm));
          float refractPow = 0.12 + uDepth * 0.28;
          vec2 refractDir = delta * (1.0 - dome) * refractPow;
          float disp = (0.008 + uDepth * 0.026) * pow(rNorm, 1.5);
          vec2 radialDir = dist > 0.0001 ? delta / dist : vec2(0.0);

          vec2 uvR = vUv - refractDir - radialDir * disp * 1.15;
          vec2 uvG = vUv - refractDir;
          vec2 uvB = vUv - refractDir + radialDir * disp * 1.25;

          // Inside the lens: higher-resolution optical dither + subtle prism-refracted tonal clarity
          float fineCells = cells * 1.45;
          float dR = sampleDithered(uvR, fineCells);
          float dG = sampleDithered(uvG, fineCells);
          float dB = sampleDithered(uvB, fineCells);

          vec3 ditherPrism = vec3(dR, dG, dB);
          vec3 photoPrism = vec3(
            texture2D(uColorMap, clamp(uvR, 0.001, 0.999)).r,
            texture2D(uColorMap, clamp(uvG, 0.001, 0.999)).g,
            texture2D(uColorMap, clamp(uvB, 0.001, 0.999)).b
          );

          // Blend crisp refracted RGB-dispersed 1-bit dots with delicate lucid optical tint
          col = mix(ditherPrism * vec3(0.95, 0.97, 1.0), photoPrism * 1.15, 0.34 * (1.0 - rNorm * 0.5));

          // Prismatic spectral rim caustic dispersion ring
          float rimCaustic = smoothstep(0.68, 0.98, rNorm);
          vec3 spectrum = 0.5 + 0.5 * cos(6.28318 * (atan(delta.y, delta.x) / 6.28318 + vec3(0.0, 0.33, 0.67) + uTime * 0.15));
          col += spectrum * rimCaustic * (0.28 + uMist * 0.55);

          // Crisp glass internal specular arc
          vec2 lightOff = normalize(vec2(-0.55, 0.65));
          float specHighlight = pow(max(0.0, dot(normalize(delta + vec2(0.0001)), lightOff)), 10.0) * smoothstep(0.35, 0.95, rNorm);
          col += vec3(1.0) * specHighlight * 0.55;
        } else {
          // Pure razor-sharp 1-bit monochrome / silver 8x8 Bayer ordered dithering
          float bit = sampleDithered(vUv, cells);
          vec3 inkBlack = vec3(0.018, 0.02, 0.024);
          vec3 archivalSilver = vec3(0.91, 0.93, 0.95);
          col = mix(inkBlack, archivalSilver, bit);

          // Soft caustic silver halo cast just outside the prism rim
          float outerHalo = exp(-pow((rNorm - 1.0) * 6.5, 2.0)) * (0.16 + uMist * 0.42);
          vec3 haloSpectrum = 0.55 + 0.45 * cos(6.28318 * (atan(delta.y, delta.x) / 6.28318 + vec3(0.0, 0.33, 0.67)));
          col += mix(vec3(0.85, 0.92, 1.0), haloSpectrum, 0.5) * outerHalo;
        }

        // Hairline gallery border
        vec2 e = min(vUv, 1.0 - vUv);
        float border = smoothstep(0.004, 0.0, min(e.x, e.y));
        col = mix(col, vec3(0.75, 0.78, 0.84), border * 0.42);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const plateMesh = new THREE.Mesh(plateGeo, plateMat);
  root.add(plateMesh);

  // 2. Physical Floating 3D Optical Glass Prism Lens hovering above the Bayer plate
  // Gives real 3D parallax & tactile bevel speculars when orbiting!
  const lensGroup = new THREE.Group();
  const lensRadiusWorld = Math.min(w, h) * 0.21;

  // Beveled translucent optical dome lens
  const lensGeo = new THREE.CylinderGeometry(lensRadiusWorld * 0.92, lensRadiusWorld, 0.09, 48, 1, false);
  lensGeo.rotateX(Math.PI * 0.5);
  const lensUniforms = {
    uTime: { value: 0 },
    uMist: { value: 0.48 },
    uDepth: { value: 0.62 },
  };
  const lensMat = new THREE.ShaderMaterial({
    uniforms: lensUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying vec2 vLocalXY;
      void main() {
        vLocalXY = position.xy;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uMist;
      uniform float uDepth;
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying vec2 vLocalXY;
      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - abs(dot(N, V)), 2.5);
        float ang = atan(vLocalXY.y, vLocalXY.x);
        vec3 disp = 0.5 + 0.5 * cos(6.28318 * (ang / 6.28318 + vec3(0.0, 0.33, 0.67) + uTime * 0.18));
        vec3 col = mix(vec3(0.85, 0.92, 1.0), disp, 0.55 + uDepth * 0.3);
        float alpha = fresnel * (0.28 + uMist * 0.45);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const lensMesh = new THREE.Mesh(lensGeo, lensMat);
  lensGroup.add(lensMesh);

  // Precision optical reticle ring + crosshairs on the floating lens mount
  const ringPts: THREE.Vector3[] = [];
  const ringSegs = 72;
  for (let i = 0; i <= ringSegs; i++) {
    const a = (i / ringSegs) * Math.PI * 2;
    ringPts.push(new THREE.Vector3(Math.cos(a) * lensRadiusWorld * 1.01, Math.sin(a) * lensRadiusWorld * 1.01, 0.05));
  }
  const ringGeo = new THREE.BufferGeometry().setFromPoints(ringPts);
  const ringLine = new THREE.Line(
    ringGeo,
    new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.62 })
  );
  lensGroup.add(ringLine);

  // 4 cardinal optical ticks outside the glass prism rim
  const tickR0 = lensRadiusWorld * 1.02;
  const tickR1 = lensRadiusWorld * 1.14;
  const tickGeo = new THREE.BufferGeometry();
  tickGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [
        tickR0, 0, 0.05, tickR1, 0, 0.05,
        -tickR0, 0, 0.05, -tickR1, 0, 0.05,
        0, tickR0, 0.05, 0, tickR1, 0.05,
        0, -tickR0, 0.05, 0, -tickR1, 0.05,
      ],
      3
    )
  );
  lensGroup.add(
    new THREE.LineSegments(
      tickGeo,
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 })
    )
  );

  lensGroup.position.z = 0.14;
  root.add(lensGroup);

  const brackets = createCornerBrackets(w + 0.22, h + 0.22, 0.26, 0.13, 0xffffff, 0.36);
  root.add(brackets);

  const raycaster = new THREE.Raycaster();
  const hitPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const hitPoint = new THREE.Vector3();
  const smoothUv = new THREE.Vector2(0.5, 0.5);
  let lastPointerMove = -10;
  let lastPointerX = 0;
  let lastPointerY = 0;

  return {
    update: (dt, elapsed, params, pointer, _pointerVel, camera) => {
      sharedUniforms.uTime.value = elapsed;
      sharedUniforms.uLucidity.value = params.lucidity;
      sharedUniforms.uDepth.value = params.depth;
      sharedUniforms.uMist.value = params.mist;
      sharedUniforms.uDrift.value = params.drift;

      lensUniforms.uTime.value = elapsed;
      lensUniforms.uMist.value = params.mist;
      lensUniforms.uDepth.value = params.depth;

      // Detect active pointer movement vs graceful autonomous Lissajous inspection sweep
      if (Math.hypot(pointer.x - lastPointerX, pointer.y - lastPointerY) > 0.002) {
        lastPointerMove = elapsed;
        lastPointerX = pointer.x;
        lastPointerY = pointer.y;
      }

      let targetU = 0.5 + Math.sin(elapsed * (0.35 + params.drift * 0.7)) * 0.24;
      let targetV = 0.52 + Math.cos(elapsed * (0.28 + params.drift * 0.55)) * 0.18;

      if (elapsed - lastPointerMove < 4.5) {
        raycaster.setFromCamera(pointer, camera);
        if (raycaster.ray.intersectPlane(hitPlane, hitPoint)) {
          targetU = Math.max(0.08, Math.min(0.92, hitPoint.x / w + 0.5));
          targetV = Math.max(0.08, Math.min(0.92, hitPoint.y / h + 0.5));
        }
      }

      const lerp = 1 - Math.exp(-Math.min(0.1, dt) * 10);
      smoothUv.x += (targetU - smoothUv.x) * lerp;
      smoothUv.y += (targetV - smoothUv.y) * lerp;
      sharedUniforms.uLensUv.value.copy(smoothUv);

      // Position the physical 3D glass prism lens directly above the optical refraction zone
      lensGroup.position.x = (smoothUv.x - 0.5) * w;
      lensGroup.position.y = (smoothUv.y - 0.5) * h;
      lensGroup.position.z = 0.09 + params.depth * 0.12;
      lensGroup.rotation.y = (smoothUv.x - 0.5) * 0.25;
      lensGroup.rotation.x = -(smoothUv.y - 0.5) * 0.25;
    },
    dispose: () => {
      scene.remove(root);
      disposeObject3D(root, sharedTextures);
    },
  };
}

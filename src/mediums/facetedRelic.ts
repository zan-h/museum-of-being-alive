import * as THREE from 'three';
import type { MediumContext, MediumInstance } from '../types';
import { getGalleryPlaneSize, sampleFloatMapUV } from '../utils/imageProcessor';
import { createCornerBrackets, disposeObject3D } from '../utils/dispose';

/**
 * MEDIUM 01 // FACETED MONOCHROME LOW-POLY RELIC + SCANNER HUD
 * Chiseled non-indexed basalt/silver mineral relief mesh with flatShading,
 * framed inside a rotating 3D wireframe bounding box with corner crosshairs,
 * floating archival dust motes, laser telemetry sweep, and RGB glitch streaks.
 */
export function createFacetedRelicMedium(ctx: MediumContext): MediumInstance {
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

  // 1. Sculpted Low-Poly Non-Indexed Basalt/Silver Relief Mesh
  const segX = 48;
  const segY = Math.max(32, Math.round(48 / maps.aspect));
  const indexedPlane = new THREE.PlaneGeometry(w, h, segX, segY);
  const relicGeo = indexedPlane.toNonIndexed();
  indexedPlane.dispose();

  // Pre-bake base attributes + per-vertex depth/luminance/edge/barycentric for zero-allocation crisp flat shading
  const posAttr = relicGeo.getAttribute('position') as THREE.BufferAttribute;
  const uvAttr = relicGeo.getAttribute('uv') as THREE.BufferAttribute;
  const count = posAttr.count;

  const basePositions = new Float32Array(count * 3);
  const reliefWeights = new Float32Array(count); // precomputed sculpted height
  const barycentric = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const u = uvAttr.getX(i);
    const v = uvAttr.getY(i);

    const depth = sampleFloatMapUV(maps.raw.depth, maps.width, maps.height, u, v);
    const lum = sampleFloatMapUV(maps.raw.luminance, maps.width, maps.height, u, v);
    const edge = sampleFloatMapUV(maps.raw.edges, maps.width, maps.height, u, v);

    // Taper smoothly near outer border so relic looks like an extracted basalt slab
    const borderMask =
      Math.min(1, u * 9) *
      Math.min(1, (1 - u) * 9) *
      Math.min(1, v * 9) *
      Math.min(1, (1 - v) * 9);

    // Chiseled mineral step quantization blended with continuous depth
    const stepped = Math.round(depth * 14) / 14;
    const height = (depth * 0.65 + stepped * 0.35 + edge * 0.16 - lum * 0.08) * borderMask;

    basePositions[i * 3] = x;
    basePositions[i * 3 + 1] = y;
    basePositions[i * 3 + 2] = 0;
    reliefWeights[i] = height;

    // Initial vertex extrusion for flatShading normals
    posAttr.setZ(i, (height - 0.35) * 0.55);

    const corner = i % 3;
    barycentric[i * 3 + 0] = corner === 0 ? 1 : 0;
    barycentric[i * 3 + 1] = corner === 1 ? 1 : 0;
    barycentric[i * 3 + 2] = corner === 2 ? 1 : 0;
  }

  relicGeo.setAttribute('aRelief', new THREE.BufferAttribute(reliefWeights, 1));
  relicGeo.setAttribute('aBary', new THREE.BufferAttribute(barycentric, 3));
  relicGeo.computeVertexNormals();

  // Custom mineral basalt shader using true non-indexed flatShading via screen-space derivatives
  // paired with crisp standard-like metallic silver speculars, wireframe mineral seams, & scanner line
  const relicUniforms = {
    uLuminanceMap: { value: maps.luminanceTexture },
    uEdgeMap: { value: maps.edgeTexture },
    uDepthMap: { value: maps.depthTexture },
    uTime: { value: 0 },
    uLucidity: { value: 0.65 },
    uDepth: { value: 0.62 },
    uMist: { value: 0.48 },
    uDrift: { value: 0.45 },
    uPointer: { value: new THREE.Vector2(0, 0) },
    uScanY: { value: 0 },
  };

  // Also keep flatShading: true explicitly on the backing MeshStandardMaterial mineral plate
  const relicMat = new THREE.ShaderMaterial({
    uniforms: relicUniforms,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute float aRelief;
      attribute vec3 aBary;
      uniform float uTime;
      uniform float uDepth;
      uniform float uLucidity;
      uniform float uDrift;
      uniform vec2 uPointer;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vBary;
      varying float vRelief;

      void main() {
        vUv = uv;
        vBary = aBary;
        vRelief = aRelief;

        vec3 pos = position;
        float extrusion = (aRelief - 0.36) * (0.18 + uDepth * 0.88);
        // Subtle basalt crystalline fracture tremor when lucidity lowers
        float chaos = (1.0 - uLucidity) * 0.08;
        float facetHash = fract(sin(dot(floor(uv * 36.0), vec2(12.9898, 78.233))) * 43758.5453);
        float pulse = sin(uTime * (0.6 + uDrift * 2.0) + facetHash * 6.2831) * chaos;

        // Cursor magnetic relief push
        vec2 cursorPos = uPointer * vec2(1.2, 1.2);
        float cDist = length(pos.xy - cursorPos);
        float cBump = exp(-cDist * cDist * 4.5) * 0.14 * uDepth;

        pos.z = extrusion + pulse + cBump;

        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uLuminanceMap;
      uniform sampler2D uEdgeMap;
      uniform float uTime;
      uniform float uLucidity;
      uniform float uDepth;
      uniform float uMist;
      uniform float uScanY;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vBary;
      varying float vRelief;

      void main() {
        // Exact flat-shaded face normal per non-indexed triangle
        vec3 N = normalize(cross(dFdx(vWorldPos), dFdy(vWorldPos)));
        vec3 V = normalize(cameraPosition - vWorldPos);
        if (!gl_FrontFacing) N = -N;

        float lum = texture2D(uLuminanceMap, vUv).r;
        float edge = texture2D(uEdgeMap, vUv).r;

        // Three-point archival gallery studio lighting (cold key + silver rim + warm museum bounce)
        vec3 keyDir = normalize(vec3(0.55, 0.72, 0.85));
        vec3 rimDir = normalize(vec3(-0.78, 0.32, -0.45));
        vec3 fillDir = normalize(vec3(0.0, -0.65, 0.55));

        float diffKey = max(dot(N, keyDir), 0.0);
        float diffRim = max(dot(N, rimDir), 0.0);
        float diffFill = max(dot(N, fillDir), 0.0);

        vec3 H1 = normalize(keyDir + V);
        vec3 H2 = normalize(rimDir + V);
        float specKey = pow(max(dot(N, H1), 0.0), 26.0);
        float specRim = pow(max(dot(N, H2), 0.0), 18.0);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.8);

        // Chiseled dark basalt base + brushed silver mineral highlights
        vec3 basalt = vec3(0.055, 0.058, 0.068);
        vec3 silver = vec3(0.76, 0.79, 0.84);
        vec3 photoSilver = vec3(lum * 0.92 + 0.04);

        // Blend between pure volcanic basalt monolith and recognizable silver specimen relief
        vec3 albedo = mix(basalt, mix(basalt * 1.6, photoSilver, 0.82), uLucidity);

        vec3 col = albedo * (0.16 + diffKey * 0.95 + diffFill * 0.25);
        col += silver * specKey * (0.45 + 0.55 * (1.0 - uLucidity * 0.35));
        col += vec3(0.62, 0.72, 0.86) * (diffRim * 0.32 + specRim * 0.45 + fresnel * 0.38);

        // Subtle chiseled triangular facet wireframe crease
        vec3 dBary = fwidth(vBary);
        vec3 a3 = smoothstep(vec3(0.0), dBary * 1.15, vBary);
        float wire = 1.0 - min(min(a3.x, a3.y), a3.z);
        float wireStrength = mix(0.28, 0.09, uLucidity) + edge * 0.22;
        col = mix(col, vec3(0.84, 0.88, 0.95), wire * wireStrength);

        // Sweeping horizontal laser scanner bar + telemetry highlight
        float scanDist = abs(vWorldPos.y - uScanY);
        float scanLine = smoothstep(0.032, 0.0, scanDist);
        float scanHalo = smoothstep(0.24, 0.0, scanDist) * 0.25;
        col += vec3(0.85, 0.95, 1.0) * scanLine * 0.85;
        col += vec3(0.45, 0.65, 0.85) * (scanHalo * (wire * 1.4 + edge * 0.8));

        // Chromatic RGB scan-glitch burst near the laser line
        float glitchWave = sin(vWorldPos.y * 42.0 + uTime * 9.0) * sin(uTime * 3.7);
        float glitchMask = smoothstep(0.75, 0.98, abs(glitchWave)) * uMist * 0.35;
        col.r += glitchMask * (0.4 + edge);
        col.b += glitchMask * 0.5 * scanHalo * 4.0;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  // Back chiseled monolith slab using genuine Three.js flatShading: true
  const slabGroup = new THREE.Group();
  const relicMesh = new THREE.Mesh(relicGeo, relicMat);
  slabGroup.add(relicMesh);

  const backGeo = new THREE.BoxGeometry(w * 0.985, h * 0.985, 0.06, 6, 6, 1).toNonIndexed();
  const backMat = new THREE.MeshStandardMaterial({
    color: 0x101216,
    metalness: 0.82,
    roughness: 0.38,
    flatShading: true,
  });
  const backMesh = new THREE.Mesh(backGeo, backMat);
  backMesh.position.z = -0.18;
  slabGroup.add(backMesh);

  // Lights for the flatShading basalt slab backing
  const keyLight = new THREE.DirectionalLight(0xeef4ff, 2.2);
  keyLight.position.set(2.5, 3.0, 4.0);
  root.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0x88aadd, 1.4);
  rimLight.position.set(-3.0, 1.2, -2.5);
  root.add(rimLight);

  root.add(slabGroup);

  // 2. Rotating 3D Wireframe Scanner Bounding Box + Corner Crosshairs
  const cageGroup = new THREE.Group();
  const boxW = w + 0.38;
  const boxH = h + 0.38;
  const boxD = 1.08;

  const boxBase = new THREE.BoxGeometry(boxW, boxH, boxD);
  const boxEdges = new THREE.EdgesGeometry(boxBase);
  boxBase.dispose();
  const cageMat = new THREE.LineBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });
  const cageWire = new THREE.LineSegments(boxEdges, cageMat);
  cageGroup.add(cageWire);

  // Bright corner crosshairs
  const brackets = createCornerBrackets(boxW + 0.04, boxH + 0.04, boxD + 0.04, 0.16, 0xffffff, 0.65);
  cageGroup.add(brackets);

  // Horizontal sweeping scanner frame ring inside the bounding box
  const scanRingGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-boxW * 0.5, 0, -boxD * 0.5),
    new THREE.Vector3(boxW * 0.5, 0, -boxD * 0.5),
    new THREE.Vector3(boxW * 0.5, 0, boxD * 0.5),
    new THREE.Vector3(-boxW * 0.5, 0, boxD * 0.5),
    new THREE.Vector3(-boxW * 0.5, 0, -boxD * 0.5),
  ]);
  const scanRingMat = new THREE.LineBasicMaterial({
    color: 0xdcf0ff,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const scanRing = new THREE.Line(scanRingGeo, scanRingMat);
  cageGroup.add(scanRing);

  // Vertical index measurement ticks along right edge of scanner box
  const tickPts: number[] = [];
  const tickCount = 24;
  for (let i = 0; i <= tickCount; i++) {
    const ty = -boxH * 0.48 + (i / tickCount) * boxH * 0.96;
    const len = i % 4 === 0 ? 0.09 : 0.04;
    tickPts.push(boxW * 0.5 + 0.05, ty, boxD * 0.5, boxW * 0.5 + 0.05 + len, ty, boxD * 0.5);
  }
  const tickGeo = new THREE.BufferGeometry();
  tickGeo.setAttribute('position', new THREE.Float32BufferAttribute(tickPts, 3));
  const tickLines = new THREE.LineSegments(
    tickGeo,
    new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.32 })
  );
  cageGroup.add(tickLines);
  root.add(cageGroup);

  // 3. Floating Archival Dust Motes inside & around the specimen chamber
  const moteCount = 900;
  const motePositions = new Float32Array(moteCount * 3);
  const moteSeeds = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    motePositions[i * 3] = (Math.random() - 0.5) * (boxW + 1.4);
    motePositions[i * 3 + 1] = (Math.random() - 0.5) * (boxH + 1.4);
    motePositions[i * 3 + 2] = (Math.random() - 0.5) * (boxD + 1.4);
    moteSeeds[i] = Math.random();
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(moteSeeds, 1));

  const moteUniforms = {
    uTime: { value: 0 },
    uDrift: { value: 0.45 },
    uMist: { value: 0.48 },
  };
  const moteMat = new THREE.ShaderMaterial({
    uniforms: moteUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aSeed;
      uniform float uTime;
      uniform float uDrift;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        float t = uTime * (0.15 + uDrift * 0.65);
        p.x += sin(t + aSeed * 21.0) * 0.09;
        p.y += mod(t * (0.08 + aSeed * 0.14) + aSeed * 4.0, 3.6) - 1.8;
        p.z += cos(t * 0.8 + aSeed * 15.0) * 0.09;
        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((1.5 + aSeed * 2.8) * (3.2 / -mvPos.z), 1.0, 6.0);
        vAlpha = 0.25 + 0.55 * sin(uTime * 1.4 + aSeed * 31.4) * 0.5 + 0.25;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uMist;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float mask = smoothstep(0.5, 0.05, d);
        gl_FragColor = vec4(0.88, 0.92, 0.98, mask * vAlpha * (0.25 + uMist * 0.75));
      }
    `,
  });
  const dustMotes = new THREE.Points(moteGeo, moteMat);
  root.add(dustMotes);

  // 4. Horizontal RGB Chromatic Glitch Streaks across the scanner volume
  const streakCount = 14;
  const streakGroup = new THREE.Group();
  const streakItems: {
    r: THREE.Mesh;
    g: THREE.Mesh;
    b: THREE.Mesh;
    baseY: number;
    speed: number;
    phase: number;
    z: number;
  }[] = [];

  const streakGeo = new THREE.PlaneGeometry(boxW * 1.15, 0.008);
  const makeStreakMat = (hex: number) =>
    new THREE.MeshBasicMaterial({
      color: hex,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

  for (let i = 0; i < streakCount; i++) {
    const baseY = ((i / (streakCount - 1)) - 0.5) * boxH * 0.95;
    const z = (Math.random() - 0.5) * 0.7 + 0.22;
    const r = new THREE.Mesh(streakGeo, makeStreakMat(0xff3355));
    const g = new THREE.Mesh(streakGeo, makeStreakMat(0x55ffaa));
    const b = new THREE.Mesh(streakGeo, makeStreakMat(0x3388ff));
    r.position.set(0, baseY, z);
    g.position.set(0, baseY, z + 0.002);
    b.position.set(0, baseY, z + 0.004);
    streakGroup.add(r, g, b);
    streakItems.push({
      r,
      g,
      b,
      baseY,
      speed: 0.5 + Math.random() * 1.8,
      phase: Math.random() * Math.PI * 2,
      z,
    });
  }
  root.add(streakGroup);

  return {
    update: (_dt, elapsed, params, pointer, pointerVel) => {
      const scanY = Math.sin(elapsed * (0.4 + params.drift * 1.4)) * (boxH * 0.46);
      relicUniforms.uTime.value = elapsed;
      relicUniforms.uLucidity.value = params.lucidity;
      relicUniforms.uDepth.value = params.depth;
      relicUniforms.uMist.value = params.mist;
      relicUniforms.uDrift.value = params.drift;
      relicUniforms.uPointer.value.copy(pointer);
      relicUniforms.uScanY.value = scanY;

      moteUniforms.uTime.value = elapsed;
      moteUniforms.uDrift.value = params.drift;
      moteUniforms.uMist.value = params.mist;

      scanRing.position.y = scanY;

      // Subtle museum pedestal oscillation
      const rotAmp = 0.08 + params.drift * 0.16;
      cageGroup.rotation.y = Math.sin(elapsed * 0.35 * (0.4 + params.drift)) * rotAmp;
      slabGroup.rotation.y = cageGroup.rotation.y * 0.45 + pointer.x * 0.12;
      slabGroup.rotation.x = -pointer.y * 0.08;

      // Animate RGB horizontal chromatic glitch streaks
      const velBoost = Math.min(1.5, pointerVel.length() * 6.0);
      for (const s of streakItems) {
        const pulse = Math.sin(elapsed * s.speed * (0.6 + params.drift * 2.0) + s.phase);
        const burst = Math.pow(Math.max(0, pulse), 10);
        const alpha = (burst * (0.18 + params.mist * 0.6) + velBoost * 0.14) * (0.3 + params.mist * 0.7);
        const shift = (0.025 + params.mist * 0.06 + velBoost * 0.08) * Math.sign(Math.cos(elapsed * 3.1 + s.phase));
        const scaleX = 0.3 + 0.85 * Math.abs(Math.sin(elapsed * 0.7 + s.phase));

        s.r.scale.x = scaleX;
        s.g.scale.x = scaleX;
        s.b.scale.x = scaleX;
        s.r.position.x = -shift;
        s.g.position.x = 0;
        s.b.position.x = shift;

        (s.r.material as THREE.MeshBasicMaterial).opacity = alpha;
        (s.g.material as THREE.MeshBasicMaterial).opacity = alpha * 0.7;
        (s.b.material as THREE.MeshBasicMaterial).opacity = alpha;
      }
    },
    dispose: () => {
      scene.remove(root);
      disposeObject3D(root, sharedTextures);
    },
  };
}

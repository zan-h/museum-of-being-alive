import * as THREE from 'three';
import type { MediumParams, SpecimenMaps } from '../types';
import { isClip, type DisplaySettings, type TreatmentId } from '../exhibits/types';
import { createFilmFeed, createFilmFrames } from './filmFrames';
import { addParallax } from './parallax';
import { addVideoField } from './videoFields';
import { addLucidVideo } from './lucidVideo';
import { addCinema } from './cinema';
import { addRelief } from './reliefs';
import { addKinetic } from './kinetic';
import { addOptics } from './optics';
import { NOISE_GLSL } from '../shaders/common';
import { createCornerBrackets, disposeObject3D } from '../utils/dispose';
import { getGalleryPlaneSize, sampleFloatMapUV } from '../utils/imageProcessor';

export interface HallwayArtifactRig {
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  setTexture?: (texture: THREE.Texture | null, seconds?: number, reset?: boolean) => void;
  update: (elapsed: number, dt: number, focusFactor: number) => void;
  dispose: () => void;
}

/** Build one physical installation in the hallway coordinate system. */
export function createHallwayArtifactRig(
  mediumId: TreatmentId,
  maps: SpecimenMaps,
  params: MediumParams,
  accentHex = '#f3d5a5',
  display: DisplaySettings = {}
): HallwayArtifactRig {
  const group = new THREE.Group();
  const artworkGroup = new THREE.Group();
  group.add(artworkGroup);

  const sharedTextures = new Set<THREE.Texture>([
    maps.colorTexture,
    maps.luminanceTexture,
    maps.depthTexture,
    maps.edgeTexture,
  ]);

  const { w, h } = getGalleryPlaneSize(maps.aspect, 1.56);
  const accentColor = new THREE.Color(accentHex);

  // Invisible raycast hit volume for clicking directly on any sculpture in the corridor
  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(w * 1.18, h * 1.18, 0.9),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  group.add(hitMesh);

  let updateInner: (elapsed: number, dt: number, focusFactor: number) => void = () => {};

  const video = isClip(mediumId);
  let setTexture: HallwayArtifactRig['setTexture'];
  if (video) {
    const id = display.installation ?? 'cinema';
    const cinema = addCinema(artworkGroup, maps, params, w, h, id !== 'cinema');
    const { film, project } = createFilmFeed(maps.colorTexture, id !== 'cinema' && id !== 'depth-parallax');
    const sculpture = new THREE.Group();
    artworkGroup.add(sculpture);
    const animate = id === 'cinema' ? undefined
      : id === 'depth-parallax' ? addParallax(display.parallax ?? 'classic', sculpture, maps, params, w, h, film)
      : id === 'lucid-memory' ? addLucidVideo(sculpture, maps, params, w, h, film)
      : id === 'tunnel-book' || id === 'lenticular' ? addOptics(id, sculpture, maps, params, w, h, film)
      : addVideoField(id, sculpture, maps, params, w, h, film);
    setTexture = (texture, seconds, reset) => {
      cinema.setTexture(texture);
      project(texture, seconds, reset);
    };
    updateInner = (elapsed, dt, focus) => {
      cinema.update(elapsed,dt,focus);
      animate?.(elapsed,dt,focus);
    };
  } else if (mediumId === 'depth-parallax' && display.parallax && display.parallax !== 'classic') {
    updateInner = addParallax(display.parallax, artworkGroup, maps, params, w, h);
  } else if (mediumId === 'slit-scan-ascii' || mediumId === 'light-slit-totem') {
    const still = createFilmFrames(maps.colorTexture);
    const update = addVideoField(mediumId, artworkGroup, maps, params, w, h, still);
    updateInner = (elapsed, dt, focus) => {
      still.time.value = elapsed;
      artworkGroup.rotation.y = Math.sin(elapsed*.24)*.10;
      update(elapsed, dt, focus);
    };
  } else if (mediumId === 'pin-relief' || mediumId === 'contour-cuts') {
    updateInner = addRelief(mediumId, artworkGroup, maps, params, w, h);
  } else if (mediumId === 'folded-silk' || mediumId === 'suspended-shards') {
    updateInner = addKinetic(mediumId, artworkGroup, maps, params, w, h);
  } else if (mediumId === 'tunnel-book' || mediumId === 'lenticular' || mediumId === 'light-loom') {
    updateInner = addOptics(mediumId, artworkGroup, maps, params, w, h);
  } else if (mediumId === 'faceted-relic') {
    // 01 // Chiseled non-indexed dark basalt/silver relief + wireframe scanner cage + laser sweep
    const seg = 34;
    const basePlane = new THREE.PlaneGeometry(w, h, seg, Math.max(24, Math.round(seg / maps.aspect)));
    const geo = basePlane.toNonIndexed();
    basePlane.dispose();

    const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
    const uvAttr = geo.getAttribute('uv') as THREE.BufferAttribute;
    const count = posAttr.count;
    const relief = new Float32Array(count);
    const bary = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const u = uvAttr.getX(i);
      const v = uvAttr.getY(i);
      const d = sampleFloatMapUV(maps.raw.depth, maps.width, maps.height, u, v);
      const l = sampleFloatMapUV(maps.raw.luminance, maps.width, maps.height, u, v);
      const e = sampleFloatMapUV(maps.raw.edges, maps.width, maps.height, u, v);
      const mask = Math.min(1, u * 8) * Math.min(1, (1 - u) * 8) * Math.min(1, v * 8) * Math.min(1, (1 - v) * 8);
      const stepped = Math.round(d * 12) / 12;
      const zH = (d * 0.65 + stepped * 0.35 + e * 0.16 - l * 0.06) * mask;
      relief[i] = zH;
      posAttr.setZ(i, (zH - 0.35) * (0.16 + params.depth * 0.44));
      const cIdx = i % 3;
      bary[i * 3 + 0] = cIdx === 0 ? 1 : 0;
      bary[i * 3 + 1] = cIdx === 1 ? 1 : 0;
      bary[i * 3 + 2] = cIdx === 2 ? 1 : 0;
    }
    geo.setAttribute('aRelief', new THREE.BufferAttribute(relief, 1));
    geo.setAttribute('aBary', new THREE.BufferAttribute(bary, 3));

    const uniforms = {
      uLumMap: { value: maps.luminanceTexture },
      uEdgeMap: { value: maps.edgeTexture },
      uTime: { value: 0 },
      uLucidity: { value: params.lucidity },
      uDepth: { value: params.depth },
      uMist: { value: params.mist },
      uDrift: { value: params.drift },
      uAccent: { value: accentColor },
      uFocus: { value: 0 },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute float aRelief;
        attribute vec3 aBary;
        uniform float uTime;
        uniform float uDepth;
        uniform float uDrift;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vBary;
        varying float vRelief;
        void main() {
          vUv = uv;
          vBary = aBary;
          vRelief = aRelief;
          vec3 p = position;
          p.z = (aRelief - 0.36) * (0.14 + uDepth * 0.56);
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uLumMap;
        uniform sampler2D uEdgeMap;
        uniform float uTime;
        uniform float uLucidity;
        uniform float uMist;
        uniform float uDrift;
        uniform vec3 uAccent;
        uniform float uFocus;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vBary;
        varying float vRelief;
        void main() {
          vec3 N = normalize(cross(dFdx(vWorldPos), dFdy(vWorldPos)));
          if (!gl_FrontFacing) N = -N;
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 L1 = normalize(vec3(0.55, 0.85, 0.75));
          vec3 L2 = normalize(vec3(-0.7, 0.25, 0.55));
          float diff1 = max(dot(N, L1), 0.0);
          float diff2 = max(dot(N, L2), 0.0) * 0.45;
          vec3 H1 = normalize(L1 + V);
          float spec = pow(max(dot(N, H1), 0.0), 28.0);
          float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);

          float lum = texture2D(uLumMap, vUv).r;
          float edge = texture2D(uEdgeMap, vUv).r;

          vec3 basalt = vec3(0.08, 0.085, 0.095);
          vec3 silver = vec3(0.84, 0.86, 0.90);
          vec3 col = mix(basalt, silver, clamp(lum * (0.55 + uLucidity * 0.5) + diff1 * 0.42 + diff2 * 0.25, 0.0, 1.0));
          col += vec3(0.95, 0.97, 1.0) * spec * (0.42 + uFocus * 0.3);
          col += uAccent * fres * (0.28 + uFocus * 0.28);

          // Crisp barycentric facet seam wireframe
          float minBary = min(min(vBary.x, vBary.y), vBary.z);
          float wire = 1.0 - smoothstep(0.0, 0.045, minBary);
          col += vec3(0.75, 0.8, 0.88) * wire * (0.18 + edge * 0.28);

          // Laser telemetry scan line
          float scanV = fract(uTime * (0.14 + uDrift * 0.22));
          float scanBand = exp(-pow((vUv.y - scanV) * 28.0, 2.0));
          col += mix(vec3(0.95), uAccent, 0.4) * scanBand * (0.55 + uMist * 0.4);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const mesh = new THREE.Mesh(geo, mat);
    artworkGroup.add(mesh);

    // Wireframe scanner bounding cage + registration brackets
    const cageGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(w * 1.12, h * 1.12, 0.62));
    const cageMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.24,
    });
    const cage = new THREE.LineSegments(cageGeo, cageMat);
    artworkGroup.add(cage);

    const brackets = createCornerBrackets(w * 1.16, h * 1.16, 0.66, 0.12, 0xffffff, 0.65);
    artworkGroup.add(brackets);

    updateInner = (elapsed, _dt, focus) => {
      uniforms.uTime.value = elapsed;
      uniforms.uFocus.value = focus;
      artworkGroup.rotation.y = Math.sin(elapsed * (0.35 + params.drift * 0.45)) * 0.34;
      cage.rotation.y = -Math.sin(elapsed * 0.22) * 0.08;
      cageMat.opacity = 0.2 + focus * 0.28;
    };
  } else if (mediumId === 'lidar-cloud') {
    // 04 // 10,000 glowing silver-white LiDAR points suspended in pitch black
    const cols = 100;
    const rows = 100;
    const count = cols * rows;
    const positions = new Float32Array(count * 3);
    const uvs = new Float32Array(count * 2);
    const tones = new Float32Array(count * 4);

    let idx = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const u = Math.max(0, Math.min(1, (c + 0.5 + (Math.random() - 0.5) * 0.7) / cols));
        const v = Math.max(0, Math.min(1, (r + 0.5 + (Math.random() - 0.5) * 0.7) / rows));
        const lum = sampleFloatMapUV(maps.raw.luminance, maps.width, maps.height, u, v);
        const dep = sampleFloatMapUV(maps.raw.depth, maps.width, maps.height, u, v);
        const edge = sampleFloatMapUV(maps.raw.edges, maps.width, maps.height, u, v);

        positions[idx * 3 + 0] = (u - 0.5) * w;
        positions[idx * 3 + 1] = (v - 0.5) * h;
        positions[idx * 3 + 2] = 0;
        uvs[idx * 2 + 0] = u;
        uvs[idx * 2 + 1] = v;
        tones[idx * 4 + 0] = lum;
        tones[idx * 4 + 1] = dep;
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
      uLucidity: { value: params.lucidity },
      uDepth: { value: params.depth },
      uMist: { value: params.mist },
      uDrift: { value: params.drift },
      uFocus: { value: 0 },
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
        attribute vec4 aTone;
        uniform float uTime;
        uniform float uLucidity;
        uniform float uDepth;
        uniform float uDrift;
        uniform float uFocus;
        uniform float uPixelRatio;
        varying vec2 vUv;
        varying float vLum;
        varying float vEdge;
        varying float vScan;
        void main() {
          vUv = aUv;
          vLum = aTone.x;
          vEdge = aTone.z;
          float dep = aTone.y;
          float seed = aTone.w;

          vec3 p = position;
          p.z = (dep - 0.45) * (0.16 + uDepth * 0.65) + vEdge * 0.08 * uDepth;

          float t = uTime * (0.25 + uDrift * 0.75);
          float disperse = pow(1.0 - uLucidity, 1.7) * 0.24;
          p += vec3(
            snoise(vec3(p.xy * 1.8, t * 0.4 + seed * 2.0)),
            snoise(vec3(p.xy * 1.8 + 9.1, t * 0.4 + seed * 2.0)),
            snoise(vec3(p.xy * 1.6 + 21.3, t * 0.4))
          ) * (0.008 + disperse);

          float wave = sin(p.y * 3.8 - t * 2.0);
          vScan = smoothstep(0.84, 1.0, wave);
          p.z += vScan * 0.035;

          vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPos;
          float dist = max(1.2, -mvPos.z);
          float sz = (2.1 + vLum * 2.4 + vEdge * 2.2 + vScan * 1.5 + uFocus * 0.6) * uPixelRatio;
          gl_PointSize = clamp(sz * (4.2 / dist), 1.0, 11.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uColorMap;
        uniform float uLucidity;
        uniform float uMist;
        uniform float uFocus;
        varying vec2 vUv;
        varying float vLum;
        varying float vEdge;
        varying float vScan;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float d = length(c);
          if (d > 0.5) discard;
          float core = smoothstep(0.5, 0.06, d);
          vec3 src = texture2D(uColorMap, vUv).rgb;
          vec3 silver = vec3(0.92, 0.96, 1.0);
          vec3 col = mix(silver, src * 1.25 + 0.15, 0.42 * uLucidity);
          col += vec3(0.7, 0.88, 1.0) * vScan * 0.35;
          float alpha = core * (0.16 + vLum * 0.62 + vEdge * 0.35) * (0.72 + uMist * 0.35 + uFocus * 0.25);
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
        }
      `,
    });

    artworkGroup.add(new THREE.Points(geo, mat));
    artworkGroup.add(createCornerBrackets(w * 1.12, h * 1.12, 0.68, 0.11, 0xffffff, 0.42));

    updateInner = (elapsed, _dt, focus) => {
      uniforms.uTime.value = elapsed;
      uniforms.uFocus.value = focus;
      artworkGroup.rotation.y = Math.sin(elapsed * 0.3) * 0.22;
    };
  } else if (mediumId === 'rutt-etra') {
    // 06 // 96 horizontal 3D Rutt-Etra scanline strips displaced in Z with RGB phosphor split
    const lineCount = 96;
    const cols = 104;
    const segCount = lineCount * (cols - 1);
    const positions = new Float32Array(segCount * 2 * 3);
    const aUvs = new Float32Array(segCount * 2 * 2);

    let ptr = 0;
    let uvPtr = 0;
    for (let r = 0; r < lineCount; r++) {
      const v = r / (lineCount - 1);
      const y = (v - 0.5) * h;
      for (let c = 0; c < cols - 1; c++) {
        const u0 = c / (cols - 1);
        const u1 = (c + 1) / (cols - 1);
        const x0 = (u0 - 0.5) * w;
        const x1 = (u1 - 0.5) * w;

        positions[ptr++] = x0;
        positions[ptr++] = y;
        positions[ptr++] = 0;
        positions[ptr++] = x1;
        positions[ptr++] = y;
        positions[ptr++] = 0;

        aUvs[uvPtr++] = u0;
        aUvs[uvPtr++] = v;
        aUvs[uvPtr++] = u1;
        aUvs[uvPtr++] = v;
      }
    }

    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    lineGeo.setAttribute('aUv', new THREE.BufferAttribute(aUvs, 2));

    const sharedU = {
      uColorMap: { value: maps.colorTexture },
      uLumMap: { value: maps.luminanceTexture },
      uEdgeMap: { value: maps.edgeTexture },
      uTime: { value: 0 },
      uLucidity: { value: params.lucidity },
      uDepth: { value: params.depth },
      uMist: { value: params.mist },
      uDrift: { value: params.drift },
      uFocus: { value: 0 },
    };

    const makeChannel = (tint: THREE.Vector3, shift: number) =>
      new THREE.ShaderMaterial({
        uniforms: {
          ...sharedU,
          uTint: { value: tint },
          uShift: { value: shift },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          attribute vec2 aUv;
          uniform sampler2D uLumMap;
          uniform sampler2D uEdgeMap;
          uniform float uTime;
          uniform float uDepth;
          uniform float uDrift;
          uniform float uShift;
          varying vec2 vUv;
          varying float vLum;
          void main() {
            vUv = aUv;
            float lum = texture2D(uLumMap, aUv).r;
            float edge = texture2D(uEdgeMap, aUv).r;
            vLum = lum;
            vec3 p = position;
            float wave = sin(aUv.y * 16.0 - uTime * (1.2 + uDrift * 2.2)) * 0.018;
            p.x += uShift * 0.022 + wave;
            p.z = (lum - 0.22) * (0.18 + uDepth * 0.62) + edge * 0.06 + uShift * 0.025;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform sampler2D uColorMap;
          uniform vec3 uTint;
          uniform float uLucidity;
          uniform float uMist;
          uniform float uFocus;
          varying vec2 vUv;
          varying float vLum;
          void main() {
            vec3 src = texture2D(uColorMap, vUv).rgb;
            vec3 col = mix(uTint, src * uTint * 1.65, uLucidity * 0.65);
            float alpha = (0.14 + vLum * 0.68) * (0.52 + uMist * 0.35 + uFocus * 0.25);
            gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
          }
        `,
      });

    artworkGroup.add(new THREE.LineSegments(lineGeo, makeChannel(new THREE.Vector3(1.0, 0.32, 0.28), -1)));
    artworkGroup.add(new THREE.LineSegments(lineGeo, makeChannel(new THREE.Vector3(0.45, 0.96, 0.82), 0)));
    artworkGroup.add(new THREE.LineSegments(lineGeo, makeChannel(new THREE.Vector3(0.32, 0.58, 1.0), 1)));
    artworkGroup.add(createCornerBrackets(w * 1.1, h * 1.1, 0.56, 0.1, 0x9cd8ff, 0.4));

    updateInner = (elapsed, _dt, focus) => {
      sharedU.uTime.value = elapsed;
      sharedU.uFocus.value = focus;
      artworkGroup.rotation.y = Math.sin(elapsed * 0.28) * 0.26;
    };
  } else if (mediumId === 'lucid-memory') {
    // 02 // Backlit Fresnel frosted visor relief + drifting golden bokeh orbs
    const geo = new THREE.PlaneGeometry(w, h, 52, Math.max(36, Math.round(52 / maps.aspect)));
    const uniforms = {
      uColorMap: { value: maps.colorTexture },
      uDepthMap: { value: maps.depthTexture },
      uLumMap: { value: maps.luminanceTexture },
      uTime: { value: 0 },
      uLucidity: { value: params.lucidity },
      uDepth: { value: params.depth },
      uMist: { value: params.mist },
      uDrift: { value: params.drift },
      uFocus: { value: 0 },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        uniform sampler2D uDepthMap;
        uniform float uDepth;
        uniform float uTime;
        uniform float uDrift;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        varying float vDepth;
        void main() {
          vUv = uv;
          float d = texture2D(uDepthMap, uv).r;
          vDepth = d;
          vec3 p = position;
          float edgePin = smoothstep(0.0, 0.12, uv.x) * smoothstep(0.0, 0.12, 1.0 - uv.x) *
                          smoothstep(0.0, 0.12, uv.y) * smoothstep(0.0, 0.12, 1.0 - uv.y);
          p.z = (d - 0.35) * (0.14 + uDepth * 0.42) * edgePin + sin(uTime * (0.7 + uDrift) + uv.y * 4.0) * 0.015;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          vNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        ${NOISE_GLSL}
        uniform sampler2D uColorMap;
        uniform sampler2D uLumMap;
        uniform float uTime;
        uniform float uLucidity;
        uniform float uMist;
        uniform float uDrift;
        uniform float uFocus;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        varying float vDepth;
        void main() {
          vec2 margins = min(vUv,1.0-vUv);
          float mistEdge = 1.0 - smoothstep(.0,.17,min(margins.x,margins.y));
          float frost = .001 + mistEdge*(.005+.008*uMist);
          vec3 c0 = texture2D(uColorMap, vUv).rgb;
          vec3 c1 = texture2D(uColorMap, clamp(vUv + vec2(frost, 0.0), 0.002, 0.998)).rgb;
          vec3 c2 = texture2D(uColorMap, clamp(vUv - vec2(frost, 0.0), 0.002, 0.998)).rgb;
          vec3 c3 = texture2D(uColorMap, clamp(vUv + vec2(0.0, frost), 0.002, 0.998)).rgb;
          vec3 c4 = texture2D(uColorMap, clamp(vUv - vec2(0.0, frost), 0.002, 0.998)).rgb;
          vec3 soft = (c0 * 2.0 + c1 + c2 + c3 + c4) / 6.0;
          vec3 col = sqrt(mix(c0,soft,mistEdge*(.6-.3*uLucidity)));

          vec3 V = normalize(cameraPosition - vWorldPos);
          float fres = pow(max(0., 1.0 - abs(dot(normalize(cross(dFdx(vWorldPos),dFdy(vWorldPos))), V))), 2.2);
          float mistNoise = fbm2(vUv * 4.0 + vec2(uTime * 0.12 * (0.4 + uDrift), -uTime * 0.07));

          vec3 warmGlow = vec3(1.0, 0.88, 0.68);
          col = mix(col, col * 0.65 + warmGlow * 0.45, mistEdge*(.10+.26*mistNoise*uMist));
          col += warmGlow * fres * (.045+mistEdge*.48);

          float vig = smoothstep(0.0, 0.028, vUv.x) * smoothstep(0.0, 0.028, 1.0 - vUv.x) *
                      smoothstep(0.0, 0.028, vUv.y) * smoothstep(0.0, 0.028, 1.0 - vUv.y);
          gl_FragColor = vec4(col, clamp(vig * (0.95 + uFocus * 0.05), 0.0, 0.98));
        }
      `,
    });

    artworkGroup.add(new THREE.Mesh(geo, mat));

    // Orbiting sunlit bokeh motes
    const moteCount = 36;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3 + 0] = (Math.random() - 0.5) * w * 1.45;
      motePos[i * 3 + 1] = (Math.random() - 0.5) * h * 1.35;
      motePos[i * 3 + 2] = (Math.random() - 0.5) * 0.75;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    const moteMat = new THREE.PointsMaterial({
      color: 0xffe4b8,
      size: 0.022,
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const motes = new THREE.Points(moteGeo, moteMat);
    artworkGroup.add(motes);

    updateInner = (elapsed, _dt, focus) => {
      uniforms.uTime.value = elapsed;
      uniforms.uFocus.value = focus;
      artworkGroup.rotation.y = Math.sin(elapsed * 0.25) * 0.22;
      motes.rotation.y = elapsed * 0.12;
      moteMat.opacity = .18 + focus * .18;
    };
  } else if (mediumId === 'depth-parallax') {
    // 03 // High-subdivision 2.5D depth-map parallax diorama inside a glowing floating gallery plate
    const geo = new THREE.PlaneGeometry(w, h, 88, Math.max(56, Math.round(88 / maps.aspect)));
    const uniforms = {
      uColorMap: { value: maps.colorTexture },
      uDepthMap: { value: maps.depthTexture },
      uEdgeMap: { value: maps.edgeTexture },
      uDepth: { value: params.depth },
      uMist: { value: params.mist },
      uFocus: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        uniform sampler2D uDepthMap;
        uniform float uDepth;
        varying vec2 vUv;
        varying float vDepth;
        void main() {
          vUv = uv;
          float d = texture2D(uDepthMap, uv).r;
          vDepth = d;
          float pin = smoothstep(0.0, 0.06, uv.x) * smoothstep(0.0, 0.06, 1.0 - uv.x) *
                      smoothstep(0.0, 0.06, uv.y) * smoothstep(0.0, 0.06, 1.0 - uv.y);
          vec3 p = position;
          p.z = (d - 0.32) * (0.18 + uDepth * 0.52) * pin;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uColorMap;
        uniform sampler2D uEdgeMap;
        uniform float uMist;
        uniform float uFocus;
        varying vec2 vUv;
        varying float vDepth;
        void main() {
          vec3 col = texture2D(uColorMap, vUv).rgb;
          float edge = texture2D(uEdgeMap, vUv).r;
          col *= 0.72 + vDepth * 0.42;
          col += vec3(0.95, 0.92, 0.85) * edge * 0.14;
          col = mix(vec3(0.02), col, 0.78 + (1.0 - uMist) * 0.22);
          col *= 0.92 + uFocus * 0.18;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    artworkGroup.add(new THREE.Mesh(geo, mat));

    // Floating gallery glass bezel frame
    const bezelGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 0.08, h + 0.08, 0.06));
    const bezel = new THREE.LineSegments(
      bezelGeo,
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 })
    );
    bezel.position.z = -0.04;
    artworkGroup.add(bezel);
    artworkGroup.add(createCornerBrackets(w + 0.16, h + 0.16, 0.14, 0.1, 0xffffff, 0.65));

    updateInner = (elapsed, _dt, focus) => {
      uniforms.uFocus.value = focus;
      artworkGroup.rotation.y = Math.sin(elapsed * 0.34) * 0.24;
      artworkGroup.rotation.x = Math.cos(elapsed * 0.25) * 0.06;
    };
  } else if (mediumId === 'curl-ribbons') {
    // 08 // Flowing 3D kinetic curl-noise calligraphy strokes anchored along image edges
    const strokeCount = 1600;
    const segsPerStroke = 4;
    const totalVerts = strokeCount * segsPerStroke * 2;
    const positions = new Float32Array(totalVerts * 3);
    const aUv = new Float32Array(totalVerts * 2);
    const aMeta = new Float32Array(totalVerts * 4); // x: t along ribbon, y: seed, z: edge, w: depth

    let pIdx = 0;
    let uIdx = 0;
    let mIdx = 0;
    for (let i = 0; i < strokeCount; i++) {
      // Bias placement slightly toward high-edge contour points for sculptural clarity
      let u = Math.random();
      let v = Math.random();
      let edge = sampleFloatMapUV(maps.raw.edges, maps.width, maps.height, u, v);
      if (edge < 0.16 && Math.random() < 0.68) {
        u = 0.12 + Math.random() * 0.76;
        v = 0.12 + Math.random() * 0.76;
        edge = sampleFloatMapUV(maps.raw.edges, maps.width, maps.height, u, v);
      }
      const dep = sampleFloatMapUV(maps.raw.depth, maps.width, maps.height, u, v);
      const seed = Math.random();
      const bx = (u - 0.5) * w;
      const by = (v - 0.5) * h;

      for (let s = 0; s < segsPerStroke; s++) {
        const t0 = s / segsPerStroke;
        const t1 = (s + 1) / segsPerStroke;
        positions[pIdx++] = bx;
        positions[pIdx++] = by;
        positions[pIdx++] = 0;
        positions[pIdx++] = bx;
        positions[pIdx++] = by;
        positions[pIdx++] = 0;

        aUv[uIdx++] = u;
        aUv[uIdx++] = v;
        aUv[uIdx++] = u;
        aUv[uIdx++] = v;

        aMeta[mIdx++] = t0;
        aMeta[mIdx++] = seed;
        aMeta[mIdx++] = edge;
        aMeta[mIdx++] = dep;

        aMeta[mIdx++] = t1;
        aMeta[mIdx++] = seed;
        aMeta[mIdx++] = edge;
        aMeta[mIdx++] = dep;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aUv', new THREE.BufferAttribute(aUv, 2));
    geo.setAttribute('aMeta', new THREE.BufferAttribute(aMeta, 4));

    const uniforms = {
      uColorMap: { value: maps.colorTexture },
      uTime: { value: 0 },
      uLucidity: { value: params.lucidity },
      uDepth: { value: params.depth },
      uMist: { value: params.mist },
      uDrift: { value: params.drift },
      uFocus: { value: 0 },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        ${NOISE_GLSL}
        attribute vec2 aUv;
        attribute vec4 aMeta;
        uniform float uTime;
        uniform float uLucidity;
        uniform float uDepth;
        uniform float uDrift;
        varying vec2 vUv;
        varying float vT;
        varying float vEdge;
        void main() {
          vUv = aUv;
          float tSeg = aMeta.x;
          float seed = aMeta.y;
          float edge = aMeta.z;
          float dep = aMeta.w;
          vT = tSeg;
          vEdge = edge;

          vec3 p = position;
          p.z = (dep - 0.45) * (0.14 + uDepth * 0.48);

          float flowT = uTime * (0.35 + uDrift * 0.85) + seed * 6.2831;
          float reach = mix(0.24, 0.09, edge * uLucidity) * tSeg;
          vec3 curl = vec3(
            snoise(vec3(p.xy * 1.9, flowT * 0.32 + tSeg * 0.7)),
            snoise(vec3(p.xy * 1.9 + 11.4, flowT * 0.32 + tSeg * 0.7)),
            snoise(vec3(p.xy * 1.9 + 27.2, flowT * 0.32 + tSeg * 0.7))
          );
          p += curl * reach * (0.65 + uDepth * 0.8);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uColorMap;
        uniform float uLucidity;
        uniform float uMist;
        uniform float uFocus;
        varying vec2 vUv;
        varying float vT;
        varying float vEdge;
        void main() {
          vec3 src = texture2D(uColorMap, vUv).rgb;
          vec3 ink = mix(vec3(0.86, 0.76, 0.58), vec3(0.98, 0.99, 1.0), clamp(vEdge * 1.5 + 0.35, 0.0, 1.0));
          vec3 col = mix(ink, src * 1.45 + 0.18, uLucidity * 0.55);
          float taper = sin(vT * 3.14159);
          float alpha = taper * (0.28 + vEdge * 0.62) * (0.65 + uMist * 0.45 + uFocus * 0.25);
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.94));
        }
      `,
    });

    artworkGroup.add(new THREE.LineSegments(geo, mat));
    artworkGroup.add(createCornerBrackets(w * 1.1, h * 1.1, 0.56, 0.1, 0xffffff, 0.38));

    updateInner = (elapsed, _dt, focus) => {
      uniforms.uTime.value = elapsed;
      uniforms.uFocus.value = focus;
      artworkGroup.rotation.y = Math.sin(elapsed * 0.26) * 0.24;
    };
  } else if (mediumId === 'gray-scott') {
    // 07 // Living morphogenetic Turing/Gray-Scott coral labyrinth shader over sculpted 3D relief
    const geo = new THREE.PlaneGeometry(w, h, 64, Math.max(44, Math.round(64 / maps.aspect)));
    const uniforms = {
      uColorMap: { value: maps.colorTexture },
      uLumMap: { value: maps.luminanceTexture },
      uDepthMap: { value: maps.depthTexture },
      uEdgeMap: { value: maps.edgeTexture },
      uTime: { value: 0 },
      uLucidity: { value: params.lucidity },
      uDepth: { value: params.depth },
      uMist: { value: params.mist },
      uDrift: { value: params.drift },
      uFocus: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        uniform sampler2D uDepthMap;
        uniform float uDepth;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          float d = texture2D(uDepthMap, uv).r;
          vec3 p = position;
          p.z = (d - 0.35) * (0.12 + uDepth * 0.38);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        ${NOISE_GLSL}
        uniform sampler2D uColorMap;
        uniform sampler2D uLumMap;
        uniform sampler2D uEdgeMap;
        uniform float uTime;
        uniform float uLucidity;
        uniform float uMist;
        uniform float uDrift;
        uniform float uFocus;
        varying vec2 vUv;
        void main() {
          vec3 src = texture2D(uColorMap, vUv).rgb;
          float lum = texture2D(uLumMap, vUv).r;
          float edge = texture2D(uEdgeMap, vUv).r;
          float t = uTime * (0.28 + uDrift * 0.7);

          // Domain-warped organic Turing cellular ridges modulated by specimen luminance & edges
          vec2 q = vUv * 18.0;
          vec2 warp = vec2(fbm2(q * 0.45 + t * 0.25), fbm2(q * 0.45 + vec2(5.2, 1.3) - t * 0.2));
          float cell = sin((q.x + warp.x * 4.5) * 2.3) * cos((q.y + warp.y * 4.5) * 2.3);
          float ridge = smoothstep(-0.15, 0.32, cell + (lum - 0.42) * 1.15 + edge * 0.85);
          float rim = smoothstep(0.12, 0.0, abs(cell + (lum - 0.42) * 1.15));

          vec3 baseDark = vec3(0.03, 0.04, 0.05);
          vec3 coral = mix(vec3(0.82, 0.91, 0.88), src * 1.35 + 0.12, uLucidity * 0.65);
          vec3 col = mix(baseDark, coral, ridge);
          col += vec3(0.75, 1.0, 0.92) * rim * (0.45 + uMist * 0.55 + uFocus * 0.3);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    artworkGroup.add(new THREE.Mesh(geo, mat));
    artworkGroup.add(createCornerBrackets(w * 1.08, h * 1.08, 0.4, 0.1, 0xb8f2e6, 0.45));

    updateInner = (elapsed, _dt, focus) => {
      uniforms.uTime.value = elapsed;
      uniforms.uFocus.value = focus;
      artworkGroup.rotation.y = Math.sin(elapsed * 0.24) * 0.2;
    };
  } else if (mediumId === 'bayer-prism') {
    // 09 // 8x8 Bayer 1-Bit Ordered Dither Plate + Floating 3D Refractive Glass Prism Lens
    const plateGeo = new THREE.PlaneGeometry(w, h);
    const uniforms = {
      uColorMap: { value: maps.colorTexture },
      uLumMap: { value: maps.luminanceTexture },
      uTime: { value: 0 },
      uLucidity: { value: params.lucidity },
      uDepth: { value: params.depth },
      uMist: { value: params.mist },
      uLensUv: { value: new THREE.Vector2(0.5, 0.5) },
      uFocus: { value: 0 },
    };
    const plateMat = new THREE.ShaderMaterial({
      uniforms,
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
        uniform float uLucidity;
        uniform float uDepth;
        uniform float uMist;
        uniform vec2 uLensUv;
        uniform float uFocus;
        varying vec2 vUv;

        float bayer4(vec2 p) {
          vec2 c = mod(floor(p), 4.0);
          int x = int(c.x);
          int y = int(c.y);
          float m = 0.0;
          if (y == 0) m = x == 0 ? 0.0 : x == 1 ? 8.0 : x == 2 ? 2.0 : 10.0;
          else if (y == 1) m = x == 0 ? 12.0 : x == 1 ? 4.0 : x == 2 ? 14.0 : 6.0;
          else if (y == 2) m = x == 0 ? 3.0 : x == 1 ? 11.0 : x == 2 ? 1.0 : 9.0;
          else m = x == 0 ? 15.0 : x == 1 ? 7.0 : x == 2 ? 13.0 : 5.0;
          return (m + 0.5) / 16.0;
        }

        void main() {
          vec2 dVec = vUv - uLensUv;
          float dist = length(dVec);
          float radius = 0.24;
          float inLens = 1.0 - smoothstep(radius - 0.02, radius, dist);

          // Chromatic dispersion inside glass lens footprint
          vec2 dir = dist > 0.001 ? dVec / dist : vec2(0.0);
          float bend = inLens * (0.045 + uDepth * 0.045) * (1.0 - dist / radius);
          vec2 uvR = clamp(vUv - dir * bend * 1.25, 0.002, 0.998);
          vec2 uvG = clamp(vUv - dir * bend * 1.0, 0.002, 0.998);
          vec2 uvB = clamp(vUv - dir * bend * 0.78, 0.002, 0.998);

          float res = mix(96.0, 210.0, uLucidity);
          vec2 px = floor(vUv * res);
          float thresh = bayer4(px);
          float lum = texture2D(uLumMap, uvG).r;
          float bit = step(thresh, clamp(lum * 1.12 - 0.04, 0.0, 1.0));
          vec3 ditherCol = vec3(bit * 0.95);

          vec3 prismCol = vec3(
            texture2D(uColorMap, uvR).r,
            texture2D(uColorMap, uvG).g,
            texture2D(uColorMap, uvB).b
          );
          float ring = exp(-pow((dist - radius) * 34.0, 2.0));
          vec3 col = mix(ditherCol, mix(ditherCol, prismCol * 1.18, 0.72), inLens);
          col += vec3(0.75, 0.92, 1.0) * ring * (0.65 + uMist * 0.4 + uFocus * 0.25);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    artworkGroup.add(new THREE.Mesh(plateGeo, plateMat));

    // Floating 3D crystalline prism hovering in front of the dither plate
    const prismGeo = new THREE.OctahedronGeometry(0.24, 0);
    const prismEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(prismGeo),
      new THREE.LineBasicMaterial({ color: 0xd8f0ff, transparent: true, opacity: 0.78 })
    );
    const prismCore = new THREE.Mesh(
      prismGeo,
      new THREE.MeshBasicMaterial({
        color: 0xaad8ff,
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
      })
    );
    const prismRig = new THREE.Group();
    prismRig.add(prismCore, prismEdges);
    prismRig.position.z = 0.26;
    artworkGroup.add(prismRig);
    artworkGroup.add(createCornerBrackets(w * 1.08, h * 1.08, 0.45, 0.1, 0xffffff, 0.5));

    updateInner = (elapsed, _dt, focus) => {
      uniforms.uTime.value = elapsed;
      uniforms.uFocus.value = focus;
      const t = elapsed * (0.45 + params.drift * 0.7);
      const lx = 0.5 + Math.cos(t) * 0.24;
      const ly = 0.5 + Math.sin(t * 1.3) * 0.2;
      uniforms.uLensUv.value.set(lx, ly);
      prismRig.position.x = (lx - 0.5) * w;
      prismRig.position.y = (ly - 0.5) * h;
      prismRig.rotation.x = elapsed * 0.7;
      prismRig.rotation.y = elapsed * 0.95;
      artworkGroup.rotation.y = Math.sin(elapsed * 0.22) * 0.18;
    };
  }

  return {
    group,
    hitMesh,
    setTexture,
    update: (elapsed, dt, focusFactor) => {
      // Gentle gallery levitation above the monolithic plinth
      if (!video) artworkGroup.position.y = Math.sin(elapsed * 1.15) * 0.032;
      updateInner(elapsed, dt, focusFactor);
    },
    dispose: () => {
      setTexture?.(null);
      disposeObject3D(group, sharedTextures);
    },
  };
}

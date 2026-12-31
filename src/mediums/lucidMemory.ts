import * as THREE from 'three';
import type { MediumContext, MediumInstance } from '../types';
import { getGalleryPlaneSize } from '../utils/imageProcessor';
import { disposeObject3D } from '../utils/dispose';
import { NOISE_GLSL } from '../shaders/common';

/**
 * MEDIUM 02 // LUCID MEMORY RECONSTRUCTION
 * Soft backlit Fresnel frosted-glass subject glow eliminating harsh detail,
 * surrounded by drifting volumetric mist planes, dappled sunlight bokeh orbs,
 * and faint wireframe grass/path echoes dissolving into fog.
 */
export function createLucidMemoryMedium(ctx: MediumContext): MediumInstance {
  const { scene, maps } = ctx;
  const root = new THREE.Group();
  scene.add(root);

  const sharedTextures = new Set<THREE.Texture>([
    maps.colorTexture,
    maps.luminanceTexture,
    maps.depthTexture,
    maps.edgeTexture,
  ]);

  const { w, h } = getGalleryPlaneSize(maps.aspect, 2.35);

  // 1. Frosted Visor Backlit Subject Relief
  const visorGeo = new THREE.PlaneGeometry(w, h, 110, Math.max(72, Math.round(110 / maps.aspect)));
  const visorUniforms = {
    uColorMap: { value: maps.colorTexture },
    uDepthMap: { value: maps.depthTexture },
    uLumMap: { value: maps.luminanceTexture },
    uTime: { value: 0 },
    uLucidity: { value: 0.65 },
    uDepth: { value: 0.62 },
    uMist: { value: 0.48 },
    uDrift: { value: 0.45 },
    uPointer: { value: new THREE.Vector2(0, 0) },
  };

  const visorMat = new THREE.ShaderMaterial({
    uniforms: visorUniforms,
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform sampler2D uDepthMap;
      uniform float uTime;
      uniform float uDepth;
      uniform float uDrift;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vDepth;

      void main() {
        vUv = uv;
        float d = texture2D(uDepthMap, uv).r;
        vDepth = d;

        // Soft edge pinning for dreamy floating medallion shape
        vec2 centered = (uv - 0.5) * 2.0;
        float radialFade = smoothstep(1.18, 0.35, length(centered));

        // Compute smooth surface normal from depth finite differences
        float eps = 0.01;
        float dL = texture2D(uDepthMap, uv - vec2(eps, 0.0)).r;
        float dR = texture2D(uDepthMap, uv + vec2(eps, 0.0)).r;
        float dD = texture2D(uDepthMap, uv - vec2(0.0, eps)).r;
        float dU = texture2D(uDepthMap, uv + vec2(0.0, eps)).r;
        float amp = (0.12 + uDepth * 0.55) * radialFade;
        vec3 n = normalize(vec3((dL - dR) * amp * 12.0, (dD - dU) * amp * 12.0, 1.0));
        vNormal = normalize(normalMatrix * n);

        vec3 pos = position;
        float breathe = sin(uTime * (0.45 + uDrift * 0.9) + uv.y * 3.14) * 0.025;
        pos.z += (d - 0.35) * amp + breathe * radialFade;

        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${NOISE_GLSL}
      uniform sampler2D uColorMap;
      uniform sampler2D uDepthMap;
      uniform sampler2D uLumMap;
      uniform float uTime;
      uniform float uLucidity;
      uniform float uMist;
      uniform float uDrift;
      uniform vec2 uPointer;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vDepth;

      void main() {
        vec3 N = normalize(vNormal);
        if (!gl_FrontFacing) N = -N;
        vec3 V = normalize(cameraPosition - vWorldPos);

        // Fresnel frosted-glass visor factor: increases softly on curves and grazing angles
        float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 2.0);

        // Cursor locally warms and clarifies the frosted visor
        vec2 pUv = uPointer * 0.5 + 0.5;
        float cursorFocus = exp(-dot(vUv - pUv, vUv - pUv) * 14.0);

        // Frosted-glass multi-tap Gaussian bokeh blur eliminating harsh facial detail
        float baseBlur = mix(0.036, 0.0045, uLucidity) * (1.0 - cursorFocus * 0.55);
        float blurR = baseBlur + fresnel * 0.018 + uMist * 0.01;

        // Micro-frosted crystal scatter offset
        float frostNoise = (hash12(vUv * 420.0 + fract(uTime * 0.03)) - 0.5) * blurR * 0.45;
        vec3 acc = vec3(0.0);
        float wSum = 0.0;
        for (int i = 0; i < 12; i++) {
          float angle = float(i) * 2.399963 + frostNoise * 14.0;
          float rad = sqrt(float(i + 1) / 12.0) * blurR;
          vec2 off = vec2(cos(angle), sin(angle)) * rad;
          float wt = 1.0 - float(i) / 16.0;
          acc += texture2D(uColorMap, clamp(vUv + off, 0.002, 0.998)).rgb * wt;
          wSum += wt;
        }
        vec3 blurredCol = acc / wSum;

        // Warm nostalgic backlit halation (champagne gold + milky pearl veil)
        float lum = dot(blurredCol, vec3(0.2126, 0.7152, 0.0722));
        vec3 warmGlow = vec3(1.0, 0.87, 0.66);
        vec3 coolVeil = vec3(0.84, 0.89, 0.96);

        // Dreamy frosted milk-glass lift in midtones & backlit rim
        vec3 frosted = mix(blurredCol, blurredCol * 0.65 + warmGlow * (0.28 + lum * 0.35), (1.0 - uLucidity) * 0.52 + uMist * 0.25);
        frosted += warmGlow * pow(lum, 2.1) * (0.25 + uMist * 0.45);
        frosted += mix(warmGlow, coolVeil, 0.38) * fresnel * (0.55 + uMist * 0.75);

        // Soft drifting memory cloud overlay across the visor surface
        float mistPattern = fbm2(vUv * 3.2 + vec2(uTime * (0.04 + uDrift * 0.12), -uTime * 0.02));
        frosted += vec3(0.98, 0.93, 0.84) * mistPattern * uMist * 0.18;

        // Organic soft-edged oval vignette so the memory dissolves into the pitch-black void
        vec2 c = (vUv - 0.5) * vec2(1.92, 1.92);
        float edgeDist = length(c) + (mistPattern - 0.5) * (0.22 + uMist * 0.25);
        float alpha = smoothstep(1.12, 0.52, edgeDist);

        // Faint backlit rim along silhouette fade
        frosted += warmGlow * smoothstep(0.65, 1.05, edgeDist) * alpha * 0.35;

        if (alpha < 0.01) discard;
        gl_FragColor = vec4(frosted, alpha * 0.96);
      }
    `,
  });

  const visorMesh = new THREE.Mesh(visorGeo, visorMat);
  root.add(visorMesh);

  // 2. Drifting Volumetric Mist Planes staggered in Z
  const mistUniforms = {
    uTime: { value: 0 },
    uMist: { value: 0.48 },
    uDrift: { value: 0.45 },
  };
  const mistPlaneGeo = new THREE.PlaneGeometry(4.4, 3.2);
  const mistLayers: THREE.Mesh[] = [];
  const layerCount = 7;

  for (let i = 0; i < layerCount; i++) {
    const t = i / (layerCount - 1);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: mistUniforms.uTime,
        uMist: mistUniforms.uMist,
        uDrift: mistUniforms.uDrift,
        uSeed: { value: i * 3.71 + 1.2 },
        uTint: {
          value: new THREE.Color().setHSL(0.09 + t * 0.06, 0.36, 0.76),
        },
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
        ${NOISE_GLSL}
        uniform float uTime;
        uniform float uMist;
        uniform float uDrift;
        uniform float uSeed;
        uniform vec3 uTint;
        varying vec2 vUv;
        void main() {
          float speed = 0.03 + uDrift * 0.14;
          vec2 p = vUv * vec2(2.6, 2.0) + vec2(uTime * speed * (mod(uSeed, 2.0) > 1.0 ? 1.0 : -0.7), uSeed);
          float n = fbm2(p);
          float n2 = fbm2(p * 1.8 - vec2(uTime * speed * 0.5, 0.0));
          float cloud = smoothstep(0.35, 0.85, n * 0.65 + n2 * 0.45);
          float vignette = smoothstep(0.95, 0.15, length((vUv - 0.5) * 1.9));
          float alpha = cloud * vignette * (0.025 + uMist * 0.11);
          gl_FragColor = vec4(uTint, alpha);
        }
      `,
    });
    const m = new THREE.Mesh(mistPlaneGeo, mat);
    m.position.z = -0.85 + t * 1.65;
    m.position.y = (t - 0.5) * 0.25;
    root.add(m);
    mistLayers.push(m);
  }

  // 3. Dappled Sunlight Bokeh Orbs floating in 3D space
  const bokehCount = 96;
  const bokehPos = new Float32Array(bokehCount * 3);
  const bokehMeta = new Float32Array(bokehCount * 3); // size, phase, warmth
  for (let i = 0; i < bokehCount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const rad = 0.45 + Math.random() * 1.85;
    bokehPos[i * 3] = Math.cos(angle) * rad * 1.15;
    bokehPos[i * 3 + 1] = (Math.random() - 0.42) * 2.4;
    bokehPos[i * 3 + 2] = (Math.random() - 0.45) * 2.0;
    bokehMeta[i * 3] = 0.4 + Math.random() * 1.4;
    bokehMeta[i * 3 + 1] = Math.random() * Math.PI * 2;
    bokehMeta[i * 3 + 2] = Math.random();
  }
  const bokehGeo = new THREE.BufferGeometry();
  bokehGeo.setAttribute('position', new THREE.BufferAttribute(bokehPos, 3));
  bokehGeo.setAttribute('aMeta', new THREE.BufferAttribute(bokehMeta, 3));

  const bokehUniforms = {
    uTime: { value: 0 },
    uMist: { value: 0.48 },
    uDrift: { value: 0.45 },
    uPointer: { value: new THREE.Vector2(0, 0) },
  };
  const bokehMat = new THREE.ShaderMaterial({
    uniforms: bokehUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aMeta;
      uniform float uTime;
      uniform float uDrift;
      uniform vec2 uPointer;
      varying float vWarmth;
      varying float vPulse;

      void main() {
        vec3 p = position;
        float t = uTime * (0.2 + uDrift * 0.7);
        p.x += sin(t * 0.6 + aMeta.y) * 0.14 + uPointer.x * 0.18 * (p.z * 0.5);
        p.y += cos(t * 0.45 + aMeta.y * 1.3) * 0.12 + uPointer.y * 0.14 * (p.z * 0.5);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((16.0 + aMeta.x * 34.0) * (3.2 / max(0.8, -mv.z)), 4.0, 96.0);
        vWarmth = aMeta.z;
        vPulse = 0.55 + 0.45 * sin(t * 1.2 + aMeta.y * 2.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uMist;
      varying float vWarmth;
      varying float vPulse;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0) discard;
        // Authentic lens bokeh disc with soft bright outer rim
        float disc = smoothstep(1.0, 0.72, d) * 0.42;
        float ring = smoothstep(0.98, 0.84, d) * smoothstep(0.62, 0.84, d) * 0.52;
        float core = exp(-d * d * 4.5) * 0.35;
        vec3 col = mix(vec3(1.0, 0.88, 0.64), vec3(0.96, 0.94, 0.90), vWarmth);
        float alpha = (disc + ring + core) * vPulse * (0.14 + uMist * 0.42);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const bokehPoints = new THREE.Points(bokehGeo, bokehMat);
  root.add(bokehPoints);

  // 4. Coded Environment Echoes: Wireframe Park Path Grid & Grass Tufts dissolving into fog
  const echoPts: number[] = [];
  const floorY = -h * 0.52;

  // Perspective park pathway ribbons receding into depth
  for (let i = -8; i <= 8; i++) {
    const x0 = i * 0.28;
    const curve = Math.sin(i * 0.25) * 0.14;
    echoPts.push(x0, floorY, -1.8, x0 * 1.35 + curve, floorY, 1.5);
  }
  for (let j = 0; j < 14; j++) {
    const z = -1.7 + (j / 13) * 3.1;
    const span = 2.4 + (z + 1.7) * 0.22;
    echoPts.push(-span, floorY, z, span, floorY, z);
  }

  // Faint wireframe grass blades sprouting along the path edges
  for (let i = 0; i < 110; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const gx = side * (0.55 + Math.random() * 1.75);
    const gz = -1.2 + Math.random() * 2.3;
    const gh = 0.08 + Math.random() * 0.26;
    const leanX = (Math.random() - 0.5) * 0.14;
    const leanZ = (Math.random() - 0.5) * 0.12;
    const midY = floorY + gh * 0.55;
    echoPts.push(gx, floorY, gz, gx + leanX * 0.45, midY, gz + leanZ * 0.45);
    echoPts.push(gx + leanX * 0.45, midY, gz + leanZ * 0.45, gx + leanX, floorY + gh, gz + leanZ);
  }

  const echoGeo = new THREE.BufferGeometry();
  echoGeo.setAttribute('position', new THREE.Float32BufferAttribute(echoPts, 3));

  const echoUniforms = {
    uTime: { value: 0 },
    uDrift: { value: 0.45 },
    uDepth: { value: 0.62 },
    uMist: { value: 0.48 },
  };
  const echoMat = new THREE.ShaderMaterial({
    uniforms: echoUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uDrift;
      varying float vDist;
      varying float vHeight;
      void main() {
        vec3 p = position;
        float h = max(0.0, p.y - (${floorY.toFixed(3)}));
        p.x += sin(uTime * (0.8 + uDrift * 2.0) + p.z * 2.4 + p.x) * h * 0.22;
        vHeight = h;
        vDist = length(p.xz);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uDepth;
      uniform float uMist;
      varying float vDist;
      varying float vHeight;
      void main() {
        float fogFade = smoothstep(2.6, 0.35, vDist);
        vec3 col = mix(vec3(0.72, 0.68, 0.60), vec3(1.0, 0.90, 0.72), clamp(vHeight * 4.0, 0.0, 1.0));
        float alpha = fogFade * (0.14 + uDepth * 0.22) * (1.0 - uMist * 0.35);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const echoWireframe = new THREE.LineSegments(echoGeo, echoMat);
  root.add(echoWireframe);

  return {
    update: (_dt, elapsed, params, pointer) => {
      visorUniforms.uTime.value = elapsed;
      visorUniforms.uLucidity.value = params.lucidity;
      visorUniforms.uDepth.value = params.depth;
      visorUniforms.uMist.value = params.mist;
      visorUniforms.uDrift.value = params.drift;
      visorUniforms.uPointer.value.copy(pointer);

      mistUniforms.uTime.value = elapsed;
      mistUniforms.uMist.value = params.mist;
      mistUniforms.uDrift.value = params.drift;

      bokehUniforms.uTime.value = elapsed;
      bokehUniforms.uMist.value = params.mist;
      bokehUniforms.uDrift.value = params.drift;
      bokehUniforms.uPointer.value.copy(pointer);

      echoUniforms.uTime.value = elapsed;
      echoUniforms.uDrift.value = params.drift;
      echoUniforms.uDepth.value = params.depth;
      echoUniforms.uMist.value = params.mist;

      root.rotation.y = pointer.x * 0.1;
      root.rotation.x = -pointer.y * 0.06;
    },
    dispose: () => {
      scene.remove(root);
      disposeObject3D(root, sharedTextures);
    },
  };
}
